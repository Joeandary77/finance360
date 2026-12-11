begin;

alter table public.transactions
  add column if not exists subscription_id uuid,
  add column if not exists subscription_due_date date;

create unique index if not exists
  idx_unique_subscription_payment
on public.transactions (
  user_id,
  subscription_id,
  subscription_due_date
)
where subscription_id is not null
  and subscription_due_date is not null;

create or replace function public.record_subscription_payment(
  p_subscription_id uuid,
  p_expected_due_date date,
  p_expected_amount numeric,
  p_expected_cycle text,
  p_paid_on date
)
returns date
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_service public.subscriptions%rowtype;
  v_next_date date;

begin

  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if p_paid_on is null then
    raise exception 'Payment date is required.';
  end if;

  if p_paid_on > current_date + 1 then
    raise exception 'Payment date cannot be in the future.';
  end if;

  select *
  into v_service
  from public.subscriptions
  where id = p_subscription_id
    and user_id = v_user_id
  for update;

  if not found then
    raise exception 'Subscription not found.';
  end if;

  if not v_service.is_active then
    raise exception 'Resume this subscription before recording a payment.';
  end if;

  if v_service.next_billing_date is null then
    raise exception 'Set a billing date before recording a payment.';
  end if;

  if v_service.next_billing_date
       is distinct from p_expected_due_date
     or v_service.amount
       is distinct from p_expected_amount
     or v_service.billing_cycle
       is distinct from p_expected_cycle then

    raise exception 'Subscription details changed. Refresh before retrying.';

  end if;

  if v_service.amount <= 0 then
    raise exception 'Invalid subscription amount.';
  end if;

  if exists (
    select 1
    from public.transactions
    where user_id = v_user_id
      and subscription_id = v_service.id
      and subscription_due_date = p_expected_due_date
  ) then

    raise exception 'This billing period has already been recorded.';

  end if;

  if exists (
    select 1
    from public.transactions
    where user_id = v_user_id
      and subscription_id is null
      and kind = 'expense'
      and lower(trim(category)) = 'subscriptions'
      and lower(trim(merchant)) = lower(trim(v_service.name))
      and abs(amount) = v_service.amount
      and tx_date = p_paid_on
  ) then

    raise exception 'A matching manual payment already exists. Review Activity first.';

  end if;

  v_next_date :=
    case v_service.billing_cycle
      when 'weekly' then
        v_service.next_billing_date + 7

      when 'monthly' then
        (v_service.next_billing_date
          + interval '1 month')::date

      when 'yearly' then
        (v_service.next_billing_date
          + interval '1 year')::date

      else null
    end;

  if v_next_date is null then
    raise exception 'Invalid billing frequency.';
  end if;

  insert into public.transactions (
    user_id,
    merchant,
    category,
    amount,
    kind,
    tx_date,
    notes,
    subscription_id,
    subscription_due_date
  )
  values (
    v_user_id,
    v_service.name,
    'Subscriptions',
    -abs(v_service.amount),
    'expense',
    p_paid_on,
    'Recorded subscription payment',
    v_service.id,
    v_service.next_billing_date
  );

  update public.subscriptions
  set next_billing_date = v_next_date
  where id = v_service.id
    and user_id = v_user_id;

  return v_next_date;

end;
$$;

revoke all on function
  public.record_subscription_payment(
    uuid, date, numeric, text, date
  )
from public, anon;

grant execute on function
  public.record_subscription_payment(
    uuid, date, numeric, text, date
  )
to authenticated;

commit;
