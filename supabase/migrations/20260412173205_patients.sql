create table if not exists public.patients (
    id uuid primary key default gen_random_uuid(),

    patient_code varchar not null unique,
    mrn varchar unique not null,

    user_id uuid
        references public.profiles(id) on delete set null,

    national_id varchar(14) unique not null,
    date_of_birth date not null,

    gender public.gender not null,
    blood_type public.blood_type,
    status public.patient_status not null default 'active',

    created_at timestamptz not null default now(),

    constraint chk_national_id_14_digits
        check (national_id ~ '^[0-9]{14}$')
);

create index idx_patients_user_id on public.patients(user_id);