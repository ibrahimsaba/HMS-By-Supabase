create table if not exists public.prescriptions_items(
    id uuid primary key default gen_random_uuid(),

    prescription_id uuid
        references public.prescriptions(id) on delete cascade,

    medication_name text not null,

    dosage text,

    frequency text,

    duration text,

    route text,

    instructions text,

    create_at timestamptz not null default now(),

    constraint uq_prescriptions_items_no_duplicates
        unique nulls not distinct (prescription_id, medication_name, dosage, frequency, duration, route)
);

create index idx_prescriptions_items_prescription_id
on public.prescriptions_items(prescription_id);