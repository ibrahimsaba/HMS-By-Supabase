create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, role, phone, language)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'New User'),
    'patient', -- ← hard-coded دايماً patient مش بياخده من الـ metadata
    new.raw_user_meta_data->>'phone',
    coalesce((new.raw_user_meta_data->>'language')::public.user_language, 'Arabic')
  );
  return new;
end;
$$ language plpgsql security definer;