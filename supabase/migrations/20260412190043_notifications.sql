create table if not exists public.notifications(
    id uuid primary key default gen_random_uuid(),

    recipient_id uuid
        references public.profiles(id) on delete cascade,
    
    type public.notification_type not null default 'general',

    title text not null,

    body text not null,

    entity_type text,

    entity_id uuid,

    is_read boolean not null default false,

    read_at timestamptz,

    created_at timestamptz not null default now(),

    constraint chk_notifications_read_at_null_if_unread
        check((is_read = false and read_at is null) or (is_read = true and read_at is not null))
);

create index idx_notifications_recipient_unread
on public.notifications(recipient_id, is_read, created_at desc);

create index idx_notifications_entity
on public.notifications(entity_type, entity_id);
