create table if not exists public.medical_records_attachments(
    id uuid primary key default gen_random_uuid(),

    medical_record_id uuid
        references public.medical_records(id) on delete cascade,

    uploaded_by uuid
        references public.profiles(id) on delete set null,

    file_path text not null,

    file_name text,

    content_type text,

    size_bytes bigint,

    attachment_type public.attachment_type not null default 'other',

    created_at timestamptz not null default now()
);

create index idx_medical_records_attachments_medical_record_id
on public.medical_records_attachments(medical_record_id, created_at desc);