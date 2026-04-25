-- ============================================================
-- RLS Policies
-- ============================================================

-- staff roles function
create or replace function public.is_staff()
returns boolean
language sql
security definer
stable
as $$
    select exists (
        select 1 from public.profiles
        where id = auth.uid()
        and role in ('admin', 'doctor', 'nurse', 'receptionist')
    );
$$;

-- ------------------------------------------------------------
-- profiles
-- ------------------------------------------------------------
create policy "Profiles: owner can read"
on public.profiles for select
using (auth.uid() = id);

create policy "Profiles: staff can read all"
on public.profiles for select
using (public.is_staff());

create policy "Profiles: owner can update"
on public.profiles for update
using (auth.uid() = id);

-- ------------------------------------------------------------
-- patients
-- ------------------------------------------------------------
create policy "Patients: patient can read own"
on public.patients for select
using (auth.uid() = user_id);

create policy "Patients: staff can read all"
on public.patients for select
using (public.is_staff());

-- ------------------------------------------------------------
-- appointments
-- ------------------------------------------------------------
create policy "Appointments: patient can read own"
on public.appointments for select
using (
    exists (
        select 1 from public.patients
        where id = patient_id
        and user_id = auth.uid()
    )
);

create policy "Appointments: staff can read all"
on public.appointments for select
using (public.is_staff());

-- ------------------------------------------------------------
-- medical_records
-- ------------------------------------------------------------
create policy "Medical Records: patient can read own"
on public.medical_records for select
using (
    exists (
        select 1 from public.appointments a
        join public.patients p on p.id = a.patient_id
        where a.id = appointment_id
        and p.user_id = auth.uid()
    )
);

create policy "Medical Records: staff can read all"
on public.medical_records for select
using (public.is_staff());

-- ------------------------------------------------------------
-- prescriptions
-- ------------------------------------------------------------
create policy "Prescriptions: patient can read own"
on public.prescriptions for select
using (
    exists (
        select 1 from public.patients
        where id = patient_id
        and user_id = auth.uid()
    )
);

create policy "Prescriptions: staff can read all"
on public.prescriptions for select
using (public.is_staff());

-- ------------------------------------------------------------
-- prescription_items
-- ------------------------------------------------------------
create policy "Prescription Items: patient can read own"
on public.prescriptions_items for select
using (
    exists (
        select 1 from public.prescriptions pr
        join public.patients p on p.id = pr.patient_id
        where pr.id = prescription_id
        and p.user_id = auth.uid()
    )
);

create policy "Prescription Items: staff can read all"
on public.prescriptions_items for select
using (public.is_staff());

-- ------------------------------------------------------------
-- medical_record_attachments
-- ------------------------------------------------------------
create policy "Medical Record Attachments: patient can read own"
on public.medical_records_attachments for select
using (
    exists (
        select 1 from public.medical_records mr
        join public.appointments a on a.id = mr.appointment_id
        join public.patients p on p.id = a.patient_id
        where mr.id = medical_record_id
        and p.user_id = auth.uid()
    )
);

create policy "Medical Record Attachments: staff can read all"
on public.medical_records_attachments for select
using (public.is_staff());

-- ------------------------------------------------------------
-- bills
-- ------------------------------------------------------------
create policy "Bills: patient can read own"
on public.bills for select
using (
    exists (
        select 1 from public.patients
        where id = patient_id
        and user_id = auth.uid()
    )
);

create policy "Bills: staff can read all"
on public.bills for select
using (public.is_staff());

-- ------------------------------------------------------------
-- bill_items
-- ------------------------------------------------------------
create policy "Bill Items: patient can read own"
on public.bill_items for select
using (
    exists (
        select 1 from public.bills b
        join public.patients p on p.id = b.patient_id
        where b.id = bill_id
        and p.user_id = auth.uid()
    )
);

create policy "Bill Items: staff can read all"
on public.bill_items for select
using (public.is_staff());

-- ------------------------------------------------------------
-- payments
-- ------------------------------------------------------------
create policy "Payments: patient can read own"
on public.payments for select
using (
    exists (
        select 1 from public.bills b
        join public.patients p on p.id = b.patient_id
        where b.id = bill_id
        and p.user_id = auth.uid()
    )
);

create policy "Payments: staff can read all"
on public.payments for select
using (public.is_staff());

-- ------------------------------------------------------------
-- notifications
-- ------------------------------------------------------------
create policy "Notifications: patient can read own"
on public.notifications for select
using (auth.uid() = recipient_id);

create policy "Notifications: patient can update own"
on public.notifications for update
using (auth.uid() = recipient_id);

create policy "Notifications: staff can read all"
on public.notifications for select
using (public.is_staff());

-- ------------------------------------------------------------
-- audit_logs
-- ------------------------------------------------------------
create policy "Audit Logs: admin can read all"
on public.audit_logs for select
using (
    exists (
        select 1 from public.profiles
        where id = auth.uid()
        and role = 'admin'
    )
);

-- ------------------------------------------------------------
-- departments, doctors, doctor_availability (public read)
-- ------------------------------------------------------------
create policy "Departments: public read"
on public.departments for select
using (true);

create policy "Doctors: public read"
on public.doctors for select
using (true);

create policy "Doctor Availability: public read"
on public.doctor_availability for select
using (true);



-- -----------------------------------------------------------
-- doctor profiles --anyone can see doctor profiles
-- -----------------------------------------------------------
CREATE POLICY "public can view doctor profile basics"
ON public.profiles
FOR SELECT
USING (
  id IN (SELECT user_id FROM public.doctors)
);
-- -----------------------------------------------------------
-- 
-- -----------------------------------------------------------
-- 1. ارجع الصلاحيات زي ما كانت
GRANT SELECT ON public.profiles TO anon;
GRANT SELECT ON public.profiles TO authenticated;

-- 2. عمل view بتظهر بس الأعمدة المسموح بيها للدكاترة
CREATE OR REPLACE VIEW public.doctor_profiles AS
SELECT 
  p.id,
  p.full_name,
  p.avatar_url
FROM public.profiles p
WHERE p.id IN (SELECT user_id FROM public.doctors);

-- 3. ادي صلاحية للـ view بس
GRANT SELECT ON public.doctor_profiles TO anon;
GRANT SELECT ON public.doctor_profiles TO authenticated;