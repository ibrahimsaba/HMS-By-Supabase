-- ============================================================
-- HMS Seed Data
-- ============================================================


-- ============================================================
-- 1. AUTH USERS
-- ============================================================

insert into auth.users (
    id,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    raw_app_meta_data,
    raw_user_meta_data
)
values
    (
        'a0000000-0000-0000-0000-000000000001',
        'admin@hms.com',
        crypt('Admin@1234', gen_salt('bf')),
        now(), now(), now(),
        '{"provider":"email","providers":["email"]}',
        '{}'
    ),
    (
        'a0000000-0000-0000-0000-000000000002',
        'doctor1@hms.com',
        crypt('Doctor@1234', gen_salt('bf')),
        now(), now(), now(),
        '{"provider":"email","providers":["email"]}',
        '{}'
    ),
    (
        'a0000000-0000-0000-0000-000000000003',
        'doctor2@hms.com',
        crypt('Doctor@1234', gen_salt('bf')),
        now(), now(), now(),
        '{"provider":"email","providers":["email"]}',
        '{}'
    ),
    (
        'a0000000-0000-0000-0000-000000000004',
        'nurse@hms.com',
        crypt('Nurse@1234', gen_salt('bf')),
        now(), now(), now(),
        '{"provider":"email","providers":["email"]}',
        '{}'
    ),
    (
        'a0000000-0000-0000-0000-000000000005',
        'receptionist@hms.com',
        crypt('Receptionist@1234', gen_salt('bf')),
        now(), now(), now(),
        '{"provider":"email","providers":["email"]}',
        '{}'
    ),
    (
        'a0000000-0000-0000-0000-000000000006',
        'patient1@hms.com',
        crypt('Patient@1234', gen_salt('bf')),
        now(), now(), now(),
        '{"provider":"email","providers":["email"]}',
        '{}'
    ),
    (
        'a0000000-0000-0000-0000-000000000007',
        'patient2@hms.com',
        crypt('Patient@1234', gen_salt('bf')),
        now(), now(), now(),
        '{"provider":"email","providers":["email"]}',
        '{}'
    );


-- ============================================================
-- 2. PROFILES
-- ============================================================

insert into public.profiles (
    id,
    full_name,
    phone,
    role,
    language,
    is_active
)
values
    (
        'a0000000-0000-0000-0000-000000000001',
        'Ahmed Admin',
        '01000000001',
        'admin',
        'Arabic',
        true
    ),
    (
        'a0000000-0000-0000-0000-000000000002',
        'Dr. Mohamed Ali',
        '01000000002',
        'doctor',
        'Arabic',
        true
    ),
    (
        'a0000000-0000-0000-0000-000000000003',
        'Dr. Sara Hassan',
        '01000000003',
        'doctor',
        'English',
        true
    ),
    (
        'a0000000-0000-0000-0000-000000000004',
        'Nurse Fatma',
        '01000000004',
        'nurse',
        'Arabic',
        true
    ),
    (
        'a0000000-0000-0000-0000-000000000005',
        'Receptionist Omar',
        '01000000005',
        'receptionist',
        'Arabic',
        true
    ),
    (
        'a0000000-0000-0000-0000-000000000006',
        'Karim Patient',
        '01000000006',
        'patient',
        'Arabic',
        true
    ),
    (
        'a0000000-0000-0000-0000-000000000007',
        'Nour Patient',
        '01000000007',
        'patient',
        'English',
        true
    );


-- ============================================================
-- 3. DEPARTMENTS
-- ============================================================

insert into public.departments (id, name, description)
values
    (
        'b0000000-0000-0000-0000-000000000001',
        'Cardiology',
        'Heart and cardiovascular system'
    ),
    (
        'b0000000-0000-0000-0000-000000000002',
        'Orthopedics',
        'Bones, joints, and muscles'
    );


-- ============================================================
-- 4. DOCTORS
-- ============================================================

insert into public.doctors (
    id,
    user_id,
    department_id,
    specialty,
    license_number,
    bio,
    experience_years,
    consultation_fee,
    is_accepting_patients
)
values
    (
        'c0000000-0000-0000-0000-000000000001',
        'a0000000-0000-0000-0000-000000000002',
        'b0000000-0000-0000-0000-000000000001',
        'Cardiologist',
        'LIC-001',
        'Experienced cardiologist with 10 years of practice.',
        10,
        500.00,
        true
    ),
    (
        'c0000000-0000-0000-0000-000000000002',
        'a0000000-0000-0000-0000-000000000003',
        'b0000000-0000-0000-0000-000000000002',
        'Orthopedic Surgeon',
        'LIC-002',
        'Specialized in joint replacement and sports injuries.',
        8,
        600.00,
        true
    );


-- ============================================================
-- 5. PATIENTS
-- ============================================================

insert into public.patients (
    id,
    patient_code,
    mrn,
    user_id,
    national_id,
    date_of_birth,
    gender,
    blood_type,
    status
)
values
    (
        'd0000000-0000-0000-0000-000000000001',
        'PAT-001',
        'MRN-001',
        'a0000000-0000-0000-0000-000000000006',
        '30001011234567',
        '2000-01-01',
        'M',
        'O+',
        'active'
    ),
    (
        'd0000000-0000-0000-0000-000000000002',
        'PAT-002',
        'MRN-002',
        'a0000000-0000-0000-0000-000000000007',
        '30001021234567',
        '1995-05-15',
        'F',
        'A+',
        'active'
    );


-- ============================================================
-- 6. DOCTOR AVAILABILITY
-- ============================================================

insert into public.doctor_availability (
    id,
    doctor_id,
    day_of_week,
    starts_time,
    ends_time,
    slot_duration_minutes,
    buffer_minutes,
    is_active
)
values
    (
        'e0000000-0000-0000-0000-000000000001',
        'c0000000-0000-0000-0000-000000000001',
        'sunday',
        '09:00',
        '17:00',
        30,
        0,
        true
    ),
    (
        'e0000000-0000-0000-0000-000000000002',
        'c0000000-0000-0000-0000-000000000001',
        'monday',
        '09:00',
        '17:00',
        30,
        0,
        true
    ),
    (
        'e0000000-0000-0000-0000-000000000003',
        'c0000000-0000-0000-0000-000000000001',
        'tuesday',
        '09:00',
        '17:00',
        30,
        0,
        true
    ),
    (
        'e0000000-0000-0000-0000-000000000004',
        'c0000000-0000-0000-0000-000000000002',
        'wednesday',
        '10:00',
        '16:00',
        30,
        0,
        true
    ),
    (
        'e0000000-0000-0000-0000-000000000005',
        'c0000000-0000-0000-0000-000000000002',
        'thursday',
        '10:00',
        '16:00',
        30,
        0,
        true
    );


-- ============================================================
-- 7. APPOINTMENTS
-- ============================================================

insert into public.appointments (
    id,
    patient_id,
    doctor_id,
    starts_at,
    ends_at,
    status,
    reason,
    requested_by
)
values
    (
        'f0000000-0000-0000-0000-000000000001',
        'd0000000-0000-0000-0000-000000000001',
        'c0000000-0000-0000-0000-000000000001',
        now() + interval '2 days' + interval '9 hours',
        now() + interval '2 days' + interval '9 hours 30 minutes',
        'pending',
        'Chest pain and shortness of breath',
        'a0000000-0000-0000-0000-000000000006'
    ),
    (
        'f0000000-0000-0000-0000-000000000002',
        'd0000000-0000-0000-0000-000000000002',
        'c0000000-0000-0000-0000-000000000002',
        now() + interval '3 days' + interval '10 hours',
        now() + interval '3 days' + interval '10 hours 30 minutes',
        'approved',
        'Knee pain after sports injury',
        'a0000000-0000-0000-0000-000000000007'
    ),
    (
        'f0000000-0000-0000-0000-000000000003',
        'd0000000-0000-0000-0000-000000000001',
        'c0000000-0000-0000-0000-000000000001',
        now() - interval '5 days' + interval '9 hours',
        now() - interval '5 days' + interval '9 hours 30 minutes',
        'completed',
        'Regular checkup',
        'a0000000-0000-0000-0000-000000000006'
    );


-- ============================================================
-- 8. BILLS
-- ============================================================

insert into public.bills (
    id,
    appointment_id,
    patient_id,
    subtotal,
    total_amount,
    paid_amount,
    status
)
values
    (
        'a1000000-0000-0000-0000-000000000001',
        'f0000000-0000-0000-0000-000000000001',
        'd0000000-0000-0000-0000-000000000001',
        500.00,
        500.00,
        0.00,
        'pending'
    ),
    (
        'a1000000-0000-0000-0000-000000000002',
        'f0000000-0000-0000-0000-000000000002',
        'd0000000-0000-0000-0000-000000000002',
        600.00,
        600.00,
        600.00,
        'paid'
    ),
    (
        'a1000000-0000-0000-0000-000000000003',
        'f0000000-0000-0000-0000-000000000003',
        'd0000000-0000-0000-0000-000000000001',
        500.00,
        500.00,
        500.00,
        'paid'
    );


-- ============================================================
-- 9. MEDICAL RECORDS
-- ============================================================

insert into public.medical_records (
    id,
    appointment_id,
    symptoms,
    diagnosis,
    treatment_plan,
    notes,
    bp_systolic,
    bp_diastolic,
    heart_rate,
    temperature,
    weight,
    record_type
)
values
    (
        'a2000000-0000-0000-0000-000000000001',
        'f0000000-0000-0000-0000-000000000003',
        'Fatigue, mild chest discomfort',
        'Mild hypertension',
        'Lifestyle changes, low sodium diet, follow-up in 1 month',
        'Patient advised to monitor blood pressure daily',
        135,
        85,
        78,
        37.2,
        80.5,
        'Diagnosis'
    );


-- ============================================================
-- 10. PRESCRIPTIONS
-- ============================================================

insert into public.prescriptions (
    id,
    medical_record_id,
    patient_id,
    doctor_id,
    status,
    notes
)
values
    (
        'a3000000-0000-0000-0000-000000000001',
        'a2000000-0000-0000-0000-000000000001',
        'd0000000-0000-0000-0000-000000000001',
        'c0000000-0000-0000-0000-000000000001',
        'active',
        'Take medications as prescribed. Avoid salty food.'
    );


-- ============================================================
-- 11. PRESCRIPTION ITEMS
-- ============================================================

insert into public.prescriptions_items (
    prescription_id,
    medication_name,
    dosage,
    frequency,
    duration,
    route,
    instructions
)
values
    (
        'a3000000-0000-0000-0000-000000000001',
        'Amlodipine',
        '5mg',
        'Once daily',
        '30 days',
        'oral',
        'Take in the morning with water'
    ),
    (
        'a3000000-0000-0000-0000-000000000001',
        'Aspirin',
        '81mg',
        'Once daily',
        '30 days',
        'oral',
        'Take after meals'
    );


-- ============================================================
-- 12. NOTIFICATIONS
-- ============================================================

insert into public.notifications (
    recipient_id,
    type,
    title,
    body,
    entity_type,
    entity_id,
    is_read,
    read_at
)
values
    (
        'a0000000-0000-0000-0000-000000000006',
        'appointment_requested',
        'Appointment Requested',
        'Your appointment request has been submitted successfully.',
        'appointment',
        'f0000000-0000-0000-0000-000000000001',
        false,
        null
    ),
    (
        'a0000000-0000-0000-0000-000000000007',
        'appointment_approved',
        'Appointment Approved',
        'Your appointment has been approved.',
        'appointment',
        'f0000000-0000-0000-0000-000000000002',
        true,
        now()
    );