create table if not exists public.payments(
    id uuid primary key default gen_random_uuid(),

    bill_id uuid
        references public.bills(id) on delete cascade,

    provider public.payment_provider,

    status public.payment_status not null default 'initiated',

    amount numeric(10,2) not null,  

    currency text not null default 'EGP',

    provider_transaction_id text,

    provider_order_id text,

    payment_url text,

    payment_method_type text,

    idempotency_key text,

    raw_payload jsonb,

    created_at timestamptz not null default now(),

    updated_at timestamptz,

    constraint chk_payment_amount_positive
        check(amount > 0)

    
);


create trigger trg_payments_update_at
before update on public.payments
for each row execute function public.fn_set_updated_at();

create index idx_payments_bill_id
on public.payments(bill_id);

create index idx_payments_status
on public.payments(status);

create index idx_payments_provider_transaction_id
on public.payments(provider_transaction_id);