create table if not exists public.doctors (
    id uuid primary key default gen_random_uuid(),

    user_id uuid
        references public.profiles(id) on delete set null,

    department_id uuid
        references public.departments(id) on delete set null,

    specialty text not null,
    license_number text not null unique,

    bio text,
    qualifications text,
    experience_years int,
    consultation_fee numeric(10,2) not null,
    is_accepting_patients boolean not null default true,

    created_at timestamptz not null default now(),
    updated_at timestamptz,

    constraint chk_doctors_experience_years_non_negative
        check (experience_years is null or experience_years >= 0),

    constraint chk_doctors_consultation_fee_non_negative
        check (consultation_fee is null or consultation_fee >= 0)
);

create trigger trg_doctors_updated_at
    before update on public.doctors
    for each row execute function public.fn_set_updated_at();

create index idx_doctors_user_id on public.doctors(user_id);
create index idx_doctors_department_id on public.doctors(department_id);

alter table public.doctors
alter column user_id set not null;

alter table public.doctors
add constraint uq_doctors_user_id unique (user_id);
