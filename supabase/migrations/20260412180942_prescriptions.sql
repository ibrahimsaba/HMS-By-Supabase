create table if not exists public.prescriptions(
    id uuid primary key default gen_random_uuid(),

    medical_record_id uuid
        references public.medical_records(id) on delete cascade,

    patient_id uuid
        references public.patients(id) on delete restrict,

    doctor_id uuid
        references public.doctors(id) on delete restrict,
    
    status public.prescription_status not null default 'active',

    notes text,

    created_at timestamptz not null default now(),

    constraint uq_prescriptions_one_per_medical_record
        unique (medical_record_id)
);

create index idx_prescriptions_medical_record_id
on public.prescriptions(medical_record_id);

create index idx_prescriptions_patient_created_at
on public.prescriptions(patient_id, created_at desc);

create index idx_prescriptions_doctor_created_at
on public.prescriptions(doctor_id, created_at desc);