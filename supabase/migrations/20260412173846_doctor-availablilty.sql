create table if not exists public.doctor_availability(
    id uuid primary key default gen_random_uuid(),

    doctor_id uuid
        references public.doctors(id) on delete cascade,

    day_of_week public.weekday not null,

    starts_time time not null,

    ends_time time not null,

    slot_duration_minutes int not null default 30,

    buffer_minutes int not null default 0,

    is_active boolean not null default true,

    effective_from date,

    effective_to date,

    created_at timestamptz not null default now(),

    updated_at timestamptz,

    constraint chk_availablity_vlaid_time_range
        check(ends_time > starts_time),
    
    constraint chk_slot_duration_positive
        check(slot_duration_minutes > 0),

    constraint chk_buffer_minutes_non_negative
        check(buffer_minutes >= 0),
    

    constraint chk_effective_dates
        check (
            effective_to is null
            or effective_from is null
            or effective_to >= effective_from
        ),
    constraint uq_doctor_availability_slot
        unique (doctor_id, day_of_week, starts_time, ends_time)

);

create trigger trg_doctor_availability_updated_at
    before update on public.doctor_availability
    for each row execute function public.fn_set_updated_at();

create index idx_doctor_availability_doctor_id on public.doctor_availability(doctor_id);