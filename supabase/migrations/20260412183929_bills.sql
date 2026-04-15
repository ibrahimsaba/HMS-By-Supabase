create table if not exists public.bills(
    id uuid primary key default gen_random_uuid(),

    appointment_id uuid
        references public.appointments(id) on delete restrict,

    patient_id uuid
        references public.patients(id) on delete restrict,
    
    subtotal numeric(10,2) not null default 0,

    discount numeric(10,2) not null default 0,

    tax_amount numeric(10,2) not null default 0,

    total_amount numeric(10,2),

    paid_amount numeric(10,2) not null default 0,

    status public.bill_status not null default 'pending',

    created_at timestamptz not null default now(),

    updated_at timestamptz,

    constraint chk_bill_amount_non_negative
        check(
            subtotal >= 0 and
            discount >= 0 and
            tax_amount >= 0 and
            total_amount >= 0 and
            paid_amount >= 0
        ),
    constraint chk_paid_amount_not_exceed_total
        check(paid_amount <= total_amount),

    constraint uq_bills_one_per_appointment
        unique (appointment_id)
);

create trigger trg_bills_update_at
before update on public.bills
for each row execute function public.fn_set_updated_at();

create index idx_bills_patient_created_at
on public.bills(patient_id, created_at desc);

create index idx_bills_status
on public.bills(status);