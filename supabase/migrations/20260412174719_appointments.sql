create table if not exists public.appointments(
    id uuid primary key default gen_random_uuid(),

    patient_id uuid
        references public.patients(id) on delete restrict,
    
    doctor_id uuid
        references public.doctors(id) on delete restrict,
    
    starts_at timestamptz not null,

    ends_at timestamptz not null,

    status public.appointment_status not null default 'pending',

    reason text,

    requested_by uuid 
        references public.profiles(id) on delete set null,
    
    approved_by uuid 
        references public.profiles(id) on delete set null,

    approved_at timestamptz,

    rejected_by uuid 
        references public.profiles(id) on delete set null,
    rejected_at timestamptz,
    rejection_reason text,

    cancelled_by uuid 
        references public.profiles(id) on delete set null,
    cancelled_at timestamptz,
    cancellation_reason text,

    completed_by uuid 
        references public.profiles(id) on delete set null,
    completed_at timestamptz,
    no_show_marked_by uuid 
        references public.profiles(id) on delete set null,
    no_show_marked_at timestamptz,
    is_no_show boolean not null default false,

    rescheduled_by uuid 
        references public.profiles(id) on delete set null,
    rescheduled_at timestamptz,

    created_at timestamptz not null default now(),

    constraint chk_appointment_valid_time
        check(ends_at > starts_at),

    constraint uq_no_doctor_appointment_overlap
        exclude using gist(
            doctor_id with =,
            tstzrange(starts_at, ends_at, '[)') with &&
        )
    where (status in ('pending', 'approved', 'completed'))
    
);

create index idx_appointments_doctor_starts_at
on public.appointments(doctor_id, starts_at);

create index idx_appointments_patient_starts_at
on public.appointments(patient_id, starts_at);

create index idx_appointments_status
on public.appointments(status);