from datetime import date, timedelta
from difflib import get_close_matches
import logging
import re
from typing import Any
import psycopg
from supabase import create_client, Client
from app.config import settings


def get_supabase_admin() -> Client:
    key = settings.supabase_service_role_key or settings.supabase_anon_key
    return create_client(settings.supabase_url, key)


def get_supabase_user(access_token: str) -> Client:
    if not access_token:
        raise ValueError("A user access token is required.")

    sb = create_client(
        settings.supabase_url,
        settings.supabase_anon_key,
    )

    if callable(getattr(sb, "with_token", None)):
        return sb.with_token(access_token)

    if callable(getattr(sb.postgrest, "set_auth", None)):
        sb.postgrest.set_auth(access_token)
    else:
        sb.postgrest.auth(access_token)

    return sb



def _has_close_word(text: str, targets: tuple[str, ...], cutoff: float = 0.78) -> bool:
    tokens = re.findall(r"[a-z]+", text.lower())
    if not tokens:
        return False
    target_set = set(targets)
    for tok in tokens:
        if tok in target_set:
            return True
        if len(tok) >= 4 and get_close_matches(tok, targets, n=1, cutoff=cutoff):
            return True
    return False


def classify_intent(message: str) -> str:
    text = message.lower().strip()
    if re.search(
        r"(?:add|contribute|put|deposit)\s+\$?[\d,]+(?:\.\d{1,2})?\s+(?:to|toward|towards|into)\s+",
        text,
    ):
        return "action_tool"

    if re.search(
        r"\b(?:i\s+spent|spent|paid|bought|log\s+(?:an?\s+)?(?:expense|income|transaction)|earned|received|got\s+paid)\b",
        text,
    ) and re.search(r"\$?\d+(?:,\d{3})*(?:\.\d{1,2})?", text):
        return "action_tool"

    if any(
        k in text
        for k in (
            "budget status",
            "how are my budgets",
            "my budgets",
            "over budget",
            "check budgets",
        )
    ) or (
        _has_close_word(text, ("budget", "budgets"))
        and _has_close_word(text, ("status", "check", "over", "how", "are", "my"))
    ):
        return "action_tool"

    if any(
        k in text
        for k in [
            "create goal",
            "new goal",
            "save for",
            "save $",
            "remember that",
            "my rule",
            "set budget",
            "set my",
            "budget to",
            "budget for",
        ]
    ):
        if any(w in text for w in ["set budget", "set my", "budget to", "budget for"]) and "budget" in text:
            return "action_tool"
        if any(w in text for w in ["create goal", "new goal", "save for", "save $", "remember that", "my rule"]):
            return "action_tool"
    if any(
        k in text
        for k in [
            "how much",
            "total spend",
            "total spent",
            "spend on",
            "spending",
            "spend",
            "income",
            "transactions",
            "category",
            "categories",
            "top merchant",
            "average",
            "balance",
            "accounts",
            "budget",
            "budgets",
        ]
    ) or _has_close_word(
        text,
        ("spending", "spend", "spent", "income", "transactions", "category", "categories", "budget", "budgets"),
    ):
        return "sql_analytics"
    if any(
        k in text
        for k in [
            "rule",
            "memory",
            "budget tip",
            "guideline",
            "goal",
            "goals",
            "subscription",
            "subscriptions",
            "what did i say",
        ]
    ):
        return "rag_memory"
    return "general_finance"


def is_safe_select_sql(sql: str) -> bool:
    cleaned = sql.strip().rstrip(";").strip()
    if not cleaned.lower().startswith("select "):
        return False
    forbidden = r"\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|pg_sleep|information_schema|pg_catalog)\b"
    if re.search(forbidden, cleaned.lower()):
        return False
    if ";" in cleaned:
        return False
    return True


def build_scoped_sql(message: str, user_id: str) -> str:
    text = message.lower()
    safe_uid = user_id.replace("'", "")

    if "budget" in text:
        return (
            f"SELECT b.category, ROUND(b.monthly_limit::numeric, 2) AS monthly_limit, "
            f"COALESCE(ROUND(SUM(ABS(t.amount))::numeric, 2), 0) AS spent_this_month "
            f"FROM public.category_budgets b "
            f"LEFT JOIN public.transactions t "
            f"  ON t.user_id = b.user_id "
            f" AND LOWER(TRIM(t.category)) = LOWER(TRIM(b.category)) "
            f" AND t.kind = 'expense' "
            f" AND DATE_TRUNC('month', t.tx_date) = DATE_TRUNC('month', CURRENT_DATE) "
            f"WHERE b.user_id = '{safe_uid}'::uuid "
            f"GROUP BY b.category, b.monthly_limit "
            f"ORDER BY b.category ASC"
        )

    if "category" in text or "breakdown" in text:
        return (
            f"SELECT category, ROUND(SUM(ABS(amount))::numeric, 2) AS total_spent, COUNT(*) AS tx_count "
            f"FROM public.transactions "
            f"WHERE user_id = '{safe_uid}'::uuid AND kind = 'expense' "
            f"GROUP BY category ORDER BY total_spent DESC LIMIT 10"
        )

    if "merchant" in text:
        return (
            f"SELECT merchant, ROUND(SUM(ABS(amount))::numeric, 2) AS total_spent, COUNT(*) AS visits "
            f"FROM public.transactions "
            f"WHERE user_id = '{safe_uid}'::uuid AND kind = 'expense' "
            f"GROUP BY merchant ORDER BY total_spent DESC LIMIT 10"
        )

    if "income" in text:
        return (
            f"SELECT COALESCE(ROUND(SUM(ABS(amount))::numeric, 2), 0) AS total_income, COUNT(*) AS tx_count "
            f"FROM public.transactions "
            f"WHERE user_id = '{safe_uid}'::uuid AND kind = 'income'"
        )

    return (
        f"SELECT COALESCE(ROUND(SUM(ABS(amount))::numeric, 2), 0) AS total_spend, COUNT(*) AS tx_count "
        f"FROM public.transactions "
        f"WHERE user_id = '{safe_uid}'::uuid AND kind = 'expense'"
    )


def run_readonly_sql(sql: str) -> list[dict[str, Any]]:
    if not is_safe_select_sql(sql):
        raise ValueError("Generated SQL failed read-only safety validation.")
    if not settings.supabase_db_url:
        return []

    with psycopg.connect(settings.supabase_db_url) as conn:
        with conn.cursor() as cur:
            cur.execute("SET TRANSACTION READ ONLY;")
            cur.execute(sql)
            columns = [desc[0] for desc in cur.description or []]
            rows = cur.fetchall()
            return [dict(zip(columns, row)) for row in rows]


def format_analytics_response(rows: list[dict[str, Any]]) -> str:
    if not rows:
        return "No matching transactions were found."

    def money(value):
        return f"${value:,.2f}"

    first = rows[0]

    if "total_spend" in first:
        count = first["tx_count"]

        if count == 0:
            return "You haven't recorded any expenses yet."

        noun = "transaction" if count == 1 else "transactions"

        return (
            f"You've spent a total of {money(first['total_spend'])} "
            f"across {count} recorded {noun}."
        )

    if "monthly_limit" in first:
        lines = ["Here's your monthly category budget status:", ""]
        for row in rows:
            cat = row.get("category") or "General"
            limit_val = float(row["monthly_limit"])
            spent_val = float(row["spent_this_month"])
            remaining = limit_val - spent_val
            pct = (spent_val / limit_val * 100) if limit_val > 0 else 0
            status = (
                f"${remaining:,.2f} left"
                if remaining >= 0
                else f"${abs(remaining):,.2f} over budget"
            )
            lines.append(
                f"- **{cat}:** {money(spent_val)} / {money(limit_val)} ({pct:.0f}% — {status})"
            )
        return "\n".join(lines)

    if "total_income" in first:
        if first["tx_count"] == 0:
            return "You haven't recorded any income yet."

        return f"Your total recorded income is {money(first['total_income'])}."

    if "category" in first or "merchant" in first:
        group = "category" if "category" in first else "merchant"

        lines = [f"Here's your spending by {group} (up to 10 results):", ""]

        for row in rows:
            name = row.get(group) or "Other"
            lines.append(f"- {name}: {money(row['total_spent'])}")

        total = sum(row["total_spent"] for row in rows)
        lines.extend(["", f"Total shown: {money(total)}"])

        return "\n".join(lines)

    return "I couldn't prepare a summary for these results."


def _infer_tx_date(message: str) -> tuple[str, str]:
    cleaned = message
    iso_match = re.search(r"\b(?:on\s+)?(\d{4}-\d{2}-\d{2})\b", cleaned, re.I)
    if iso_match:
        cleaned = (cleaned[: iso_match.start()] + cleaned[iso_match.end() :]).strip()
        return iso_match.group(1), cleaned
    if re.search(r"\byesterday\b", cleaned, re.I):
        cleaned = re.sub(r"\byesterday\b", "", cleaned, flags=re.I).strip()
        return (date.today() - timedelta(days=1)).isoformat(), cleaned
    if re.search(r"\btoday\b", cleaned, re.I):
        cleaned = re.sub(r"\btoday\b", "", cleaned, flags=re.I).strip()
        return date.today().isoformat(), cleaned
    return date.today().isoformat(), cleaned


def _infer_tx_category(merchant: str, kind: str) -> str:
    if kind == "income":
        return "Salary"
    m = merchant.lower()
    if any(k in m for k in ["netflix", "spotify", "anghami", "hulu", "youtube", "icloud", "subscription", "gym"]):
        return "Subscriptions"
    if any(k in m for k in ["uber", "lyft", "metro", "bus", "train", "fuel", "gas", "shell", "parking", "taxi"]):
        return "Transport"
    if any(k in m for k in ["whole foods", "trader joe", "carrefour", "grocery", "market", "supermarket", "costco"]):
        return "Groceries"
    if any(k in m for k in ["starbucks", "coffee", "cafe", "restaurant", "dining", "burger", "pizza", "lunch", "dinner", "food"]):
        return "Food & Dining"
    if any(k in m for k in ["amazon", "target", "mall", "shop", "store", "ikea"]):
        return "Shopping"
    return "General"


def handle_action(message: str, user_id: str, sb: Client) -> tuple[str, dict[str, Any] | None]:
    lower = message.lower()

    # 1. Contribute toward an existing savings goal (e.g. "Add $200 to my Emergency Fund")
    contrib_match = re.search(
        r"(?:add|contribute|put|deposit)\s+\$?([\d,]+(?:\.\d{1,2})?)\s+(?:to|toward|towards|into)\s+(?:my\s+)?(.+)",
        message,
        re.I,
    )
    if contrib_match:
        add_amt = float(contrib_match.group(1).replace(",", ""))
        goal_query = contrib_match.group(2).strip().rstrip(".")
        goal_query = re.sub(r"\s+goal$", "", goal_query, flags=re.I).strip()
        if add_amt <= 0:
            return "Please specify an amount greater than $0 to add to your goal.", None

        goals_res = (
            sb.table("savings_goals")
            .select("id, title, current_amount, target_amount")
            .eq("user_id", user_id)
            .execute()
        )
        goals = goals_res.data or []
        matched = next(
            (g for g in goals if goal_query.lower() in str(g.get("title", "")).lower()),
            None,
        )
        if not matched:
            return (
                f"I couldn't find a savings goal matching **{goal_query}**. "
                f"Create it first with *'Save $2,000 for {goal_query.title()}'*.",
                None,
            )

        new_current = float(matched.get("current_amount") or 0) + add_amt
        target_amt = float(matched.get("target_amount") or 0)
        upd_res = (
            sb.table("savings_goals")
            .update({"current_amount": new_current})
            .eq("id", matched["id"])
            .eq("user_id", user_id)
            .execute()
        )
        updated = upd_res.data[0] if upd_res.data else {**matched, "current_amount": new_current}
        pct = (new_current / target_amt * 100) if target_amt > 0 else 0
        return (
            f"Added **${add_amt:,.2f}** to **{matched['title']}** "
            f"(now **${new_current:,.2f}** of **${target_amt:,.2f}** — {pct:.0f}%).",
            updated,
        )

    # 2. Natural-language expense or income logging
    tx_date, text_no_date = _infer_tx_date(message)
    income_match = re.search(
        r"(?:earned|received|got\s+paid|log\s+(?:an?\s+)?income\s+(?:of\s+)?)\s*\$?([\d,]+(?:\.\d{1,2})?)(?:\s+(?:from|for|at)\s+(.+))?",
        text_no_date,
        re.I,
    )
    if income_match:
        amt = float(income_match.group(1).replace(",", ""))
        if amt <= 0:
            return "Please enter an income amount greater than $0.", None
        merchant = (income_match.group(2) or "Income").strip().rstrip(".")
        category = _infer_tx_category(merchant, "income")
        res = (
            sb.table("transactions")
            .insert(
                {
                    "user_id": user_id,
                    "merchant": merchant.title() if merchant.islower() else merchant,
                    "category": category,
                    "amount": abs(amt),
                    "kind": "income",
                    "tx_date": tx_date,
                }
            )
            .execute()
        )
        created = res.data[0] if res.data else {"merchant": merchant, "amount": amt, "kind": "income"}
        return (
            f"Logged **+${amt:,.2f}** income from **{created['merchant']}** "
            f"under **{category}** on **{tx_date}**.",
            created,
        )

    expense_match = re.search(
        r"(?:i\s+spent|spent|paid|bought|log\s+(?:an?\s+)?(?:expense|transaction)\s+(?:of\s+)?)\s*\$?([\d,]+(?:\.\d{1,2})?)(?:\s+(?:at|on|for|from)\s+(.+))?",
        text_no_date,
        re.I,
    )
    if expense_match:
        amt = float(expense_match.group(1).replace(",", ""))
        if amt <= 0:
            return "Please enter an expense amount greater than $0.", None
        merchant = (expense_match.group(2) or "General Expense").strip().rstrip(".")
        category = _infer_tx_category(merchant, "expense")
        display_merchant = merchant.title() if merchant.islower() else merchant
        res = (
            sb.table("transactions")
            .insert(
                {
                    "user_id": user_id,
                    "merchant": display_merchant,
                    "category": category,
                    "amount": -abs(amt),
                    "kind": "expense",
                    "tx_date": tx_date,
                }
            )
            .execute()
        )
        created = res.data[0] if res.data else {"merchant": display_merchant, "amount": -amt, "kind": "expense"}
        return (
            f"Logged **-${amt:,.2f}** expense at **{display_merchant}** "
            f"under **{category}** on **{tx_date}**.",
            created,
        )

    goal_match = re.search(
        r"(?:create goal|save)\s+\$?([\d,]+(?:\.\d{1,2})?)\s+(?:for|toward)\s+(.+)",
        message,
        re.I,
    )
    if goal_match:
        target = float(goal_match.group(1).replace(",", ""))
        title = goal_match.group(2).strip().rstrip(".")
        res = (
            sb.table("savings_goals")
            .insert(
                {
                    "user_id": user_id,
                    "title": title.title(),
                    "target_amount": target,
                    "current_amount": 0,
                    "accent_color": "#10B981",
                }
            )
            .execute()
        )
        created = res.data[0] if res.data else {"title": title.title(), "target_amount": target}
        return f"Created savings goal **{title.title()}** with a target of **${target:,.2f}**.", created

    # Create savings goal without explicit amount (e.g. "create a summer trip to japan")
    simple_goal_match = re.search(
        r"(?:create|start|add|make)\s+(?:a\s+)?(?:new\s+)?(?:savings\s+goal\s+(?:for|called|named)\s+|goal\s+(?:for|called|named)\s+)?(.+)",
        message,
        re.I,
    )
    if simple_goal_match and not re.search(r"\$\d|\bset\b|\bbudget\b", lower):
        raw_title = simple_goal_match.group(1).strip().rstrip(".")
        title = re.sub(r"\s+goal$", "", raw_title, flags=re.I).strip().title()
        if title:
            res = (
                sb.table("savings_goals")
                .insert(
                    {
                        "user_id": user_id,
                        "title": title,
                        "target_amount": 0,
                        "current_amount": 0,
                        "accent_color": "#10B981",
                    }
                )
                .execute()
            )
            created = res.data[0] if res.data else {"title": title, "target_amount": 0}
            return (
                f"Created savings goal **{title}**. You can set a target amount anytime on the **Goals** page or say *'Add $200 to {title}'*.",
                created,
            )

    budget_match = re.search(
        r"set\s+(?:my\s+)?(.+?)\s+budget\s+(?:to|at|for)\s+\$?([\d,]+(?:\.\d{1,2})?)",
        message,
        re.I,
    )
    if budget_match:
        raw_cat = budget_match.group(1).strip().rstrip(".")
        limit_val = float(budget_match.group(2).replace(",", ""))
        if limit_val <= 0:
            return "Please provide a monthly budget limit greater than $0.", None
        canonical_map = {
            "food": "Food & Dining",
            "dining": "Food & Dining",
            "food & dining": "Food & Dining",
            "groceries": "Groceries",
            "grocery": "Groceries",
            "transport": "Transport",
            "transportation": "Transport",
            "subscriptions": "Subscriptions",
            "subscription": "Subscriptions",
            "shopping": "Shopping",
            "general": "General",
        }
        category = canonical_map.get(raw_cat.lower(), raw_cat.title())
        res = (
            sb.table("category_budgets")
            .upsert(
                {
                    "user_id": user_id,
                    "category": category,
                    "monthly_limit": limit_val,
                },
                on_conflict="user_id,category",
            )
            .execute()
        )
        saved = res.data[0] if res.data else {"category": category, "monthly_limit": limit_val}
        return (
            f"Set monthly budget for **{category}** to **${limit_val:,.2f}/month**.",
            saved,
        )

    if any(k in lower for k in ("budget status", "how are my budgets", "my budgets", "over budget", "check budgets")) or (_has_close_word(lower, ("budget", "budgets")) and _has_close_word(lower, ("status", "check", "over", "how", "are", "my"))):
        from datetime import datetime, timezone
        b_res = (
            sb.table("category_budgets")
            .select("category, monthly_limit")
            .eq("user_id", user_id)
            .order("category")
            .execute()
        )
        b_rows = b_res.data or []
        if not b_rows:
            return (
                "You haven't set any monthly category budgets yet. Try *\"Set my Food & Dining budget to $400\"*.",
                None,
            )
        ym = datetime.now(timezone.utc).strftime("%Y-%m")
        tx_res = (
            sb.table("transactions")
            .select("category, amount, kind, tx_date")
            .eq("user_id", user_id)
            .eq("kind", "expense")
            .gte("tx_date", f"{ym}-01")
            .lte("tx_date", f"{ym}-31")
            .execute()
        )
        spent_map: dict[str, float] = {}
        for t in (tx_res.data or []):
            cat_key = str(t.get("category") or "General").strip().lower()
            spent_map[cat_key] = spent_map.get(cat_key, 0.0) + abs(float(t.get("amount") or 0.0))

        lines = [f"**Budget Status ({ym}):**"]
        for b in b_rows:
            cat_name = str(b.get("category") or "General")
            lim = float(b.get("monthly_limit") or 0.0)
            sp = spent_map.get(cat_name.strip().lower(), 0.0)
            pct = (sp / lim * 100.0) if lim > 0 else 0.0
            status = "Over" if sp > lim else ("Near" if pct >= 80 else "On track")
            lines.append(f"- **{cat_name}**: ${sp:,.2f} / ${lim:,.2f} ({pct:.0f}% — {status})")
        return "\n".join(lines), None

    if "remember that" in lower or "my rule" in lower:
        content = re.sub(r"^(?:please\s+)?(?:remember that|my rule[:\s]*)", "", message, flags=re.I).strip()
        source_type = "rule" if "rule" in lower else "memory"
        res = (
            sb.table("financial_memories")
            .insert({"user_id": user_id, "source_type": source_type, "content": content})
            .execute()
        )
        saved = res.data[0] if res.data else {"content": content}
        return f"Saved to your financial memory ({source_type}): *\"{content}\"*", saved

    return (
        "I can create savings goals (e.g., *\"Save $2,500 for Japan Trip\"*) or save financial rules "
        "(e.g., *\"Remember that I cap dining at $300/month\"*).",
        None,
    )


def handle_memory_lookup(user_id: str, sb: Client) -> tuple[str, list[dict[str, Any]]]:
    res = (
        sb.table("financial_memories")
        .select("id, source_type, content, created_at")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .limit(8)
        .execute()
    )
    items = res.data or []
    if not items:
        return "You haven't saved any financial memories or budget rules yet.", []
    lines = [f"- [{item.get('source_type', 'memory')}] {item.get('content', '')}" for item in items]
    return "Here are your saved financial memories & rules:\n" + "\n".join(lines), items


def process_chat_message(
    user_id: str,
    message: str,
    access_token: str,
) -> dict[str, Any]:
    intent = classify_intent(message)
    sb = get_supabase_user(access_token)

    try:
        sb.table("chat_messages").insert({"user_id": user_id, "role": "user", "content": message}).execute()
    except Exception:
        pass

    sql_query: str | None = None
    data: Any = None

    if intent == "sql_analytics":
        try:
            sql_query = build_scoped_sql(message, user_id)
            rows = run_readonly_sql(sql_query)
            data = rows
            reply = format_analytics_response(rows)

        except Exception as exc:
            logging.getLogger(__name__).warning(
                "Analytics failed (%s): %s", type(exc).__name__, exc
            )
            try:
                resp = (
                    sb.table("transactions")
                    .select("amount,category,kind")
                    .eq("user_id", user_id)
                    .execute()
                )
                tx_rows = resp.data or []
                msg_l = message.lower()
                want_income = "income" in msg_l and "spend" not in msg_l
                filtered = [
                    r for r in tx_rows
                    if ((r.get("kind") == "income") if want_income else (r.get("kind") == "expense"))
                ]
                if "category" in msg_l or "categories" in msg_l or "breakdown" in msg_l:
                    totals: dict[str, float] = {}
                    for r in filtered:
                        cat = str(r.get("category") or "General")
                        totals[cat] = totals.get(cat, 0.0) + abs(float(r.get("amount") or 0.0))
                    ranked = sorted(totals.items(), key=lambda kv: kv[1], reverse=True)
                    data = [{"category": k, "total_spent": round(v, 2)} for k, v in ranked]
                    reply = (
                        "No matching transactions were found."
                        if not ranked
                        else "\n".join(f"- {k}: ${v:,.2f}" for k, v in ranked)
                    )
                else:
                    total = sum(abs(float(r.get("amount") or 0.0)) for r in filtered)
                    label = "Total income" if want_income else "Total spending"
                    data = [{"total": round(total, 2)}]
                    reply = f"{label}: ${total:,.2f}"
            except Exception as fallback_exc:
                logging.getLogger(__name__).warning(
                    "Analytics REST fallback failed (%s): %s",
                    type(fallback_exc).__name__,
                    fallback_exc,
                )
                reply = "I couldn't retrieve your spending information. Please try again."

    elif intent == "action_tool":
        reply, data = handle_action(message, user_id, sb)

    elif intent == "rag_memory":
        reply, data = handle_memory_lookup(user_id, sb)

    else:
        reply = (
            "I'm your **Finance360 Multi-Agent Co-Pilot**. Ask me:\n"
            "- **Analytics (Text-to-SQL):** *\"Show spending by category\"* or *\"What is my total spend?\"*\n"
            "- **Actions (Function Calling):** *\"I spent $24 at Starbucks today\"*, *\"Add $200 to Emergency Fund\"*, or *\"Set Food budget to $450\"*\n"
            "- **Memory & Rules:** *\"What are my saved rules?\"*"
        )

    try:
        sb.table("chat_messages").insert(
            {
                "user_id": user_id,
                "role": "assistant",
                "agent_used": intent,
                "content": reply,
                "metadata": {},
            }
        ).execute()
    except Exception:
        pass

    return {
        "agent_used": intent,
        "reply": reply,
        "data": data,
    }
