set search_path to public;

create or replace function public.fn_set_updated_at()
returns trigger
language plpgsql
as
$$
begin
    new.updated_at = now();
    return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, role, phone, language)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'New User'),
    'patient', 
    new.raw_user_meta_data->>'phone',
    coalesce((new.raw_user_meta_data->>'language')::public.user_language, 'Arabic')
  );
  return new;
end;
$$ language plpgsql security definer;