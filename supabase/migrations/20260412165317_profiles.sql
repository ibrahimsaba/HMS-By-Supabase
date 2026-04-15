create table if not exists public.profiles(
    id uuid primary key
        references auth.users(id) on delete cascade,

    full_name text not null,

    phone varchar(20),

    role public.user_role not null default 'patient',

    language public.user_language not null default 'Arabic',

    is_active boolean not null default true,

    avatar_url text,

    created_at timestamptz not null default now(),

    updated_at timestamptz

);

create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.fn_set_updated_at();