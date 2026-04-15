create table if not exists public.departments(
    id uuid primary key default gen_random_uuid(),

    name text not null unique,

    description text,

    created_at timestamptz
);