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


def classify_intent(message: str) -> str:
    text = message.lower().strip()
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


def handle_action(message: str, user_id: str, sb: Client) -> tuple[str, dict[str, Any] | None]:
    lower = message.lower()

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
                "Analytics failed: %s", type(exc).__name__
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
            "- **Actions (Function Calling):** *\"Save $3,000 for Emergency Fund\"* or *\"Remember that I review subscriptions monthly\"*\n"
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
