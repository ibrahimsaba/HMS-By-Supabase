create table if not exists public.medical_records(
    id uuid primary key default gen_random_uuid(),

    appointment_id uuid
        references public.appointments(id) on delete cascade,
    
    record_date timestamptz not null default now(),

    record_type public.medical_record_type not null,

    symptoms text,

    diagnosis text not null,

    treatment_plan text not null,

    notes text,

    bp_systolic int,

    bp_diastolic int,

    temperature numeric(4,1),

    heart_rate int,

    weight numeric(5,1),

    created_at timestamptz not null default now(),

    constraint chk_bp_systolic_range
        check (bp_systolic is null or bp_systolic between 40 and 300),
    
    constraint chk_bp_diastolic_range
        check (bp_diastolic is null or bp_diastolic between 20 and 200),

    constraint chk_temperature_range
        check (temperature is null or temperature between 30 and 45),

    constraint chk_heart_rate_range
        check (heart_rate is null or heart_rate between 20 and 250),
    constraint chk_weight_range
        check (weight is null or weight between 1 and 500)
);

create index idx_medical_records_appointment_id
on public.medical_records(appointment_id);

create index idx_medical_records_record_date
on public.medical_records(record_date desc);