create table if not exists public.audit_logs(
    id uuid primary key default gen_random_uuid(),

    actor_id uuid
        references public.profiles(id) on delete set null,

    action text not null,

    entity_type text,

    entity_id uuid,

    old_data jsonb,

    new_data jsonb,

    ip_address inet,

    user_agent text,

    created_at timestamptz not null default now()
);

create index idx_audit_logs_acotr_created_at
on public.audit_logs(actor_id, created_at desc);

create index idx_audit_logs_entity
on public.audit_logs(entity_type, entity_id);