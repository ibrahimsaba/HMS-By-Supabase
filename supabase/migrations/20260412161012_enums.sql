--user rols
do 
$$
begin
  create type public.user_role as enum (
        'admin',
        'doctor',
        'nurse',
        'receptionist',
        'patient'
  );
  exception
    when duplicate_object then null;
end
$$;

--appointment status
do
$$
begin
    create type public.appointment_status as enum(
        'pending',
        'approved',
        'rejected',
        'canceled',
        'completed',
        'no_show'
    );
    exception
        when duplicate_object then null;
end
$$;

-- payment status

do
$$
begin
    create type public.payment_status as enum(
        'initiated',
        'pending_escrow',
        'captured',
        'failed',
        'refunded',
        'voided'
    );
    exception
        when duplicate_object then null;
end
$$;

-- language
do
$$
begin
    create type public.user_language as enum(
        'Arabic',
        'English'
    );
    exception
        when duplicate_object then null;
end
$$;

-- gender
do
$$
begin
    create type public.gender as enum(
        'M',
        'F'
    );
    exception
        when duplicate_object then null;
end
$$;

-- blood type
do
$$
begin
    create type public.blood_type as enum(
        'A+',
        'A-',
        'B+',
        'B-',
        'AB+',
        'AB-',
        'O+',
        'O-'
    );
    exception
        when duplicate_object then null;
end
$$;

-- patient status

do
$$
begin
    create type public.patient_status as enum(
        'active',
        'discharged',
        'readmitted'
    );
    exception
        when duplicate_object then null;  
end
$$;

-- weekday

do
$$
begin
    create type public.weekday as enum(
        'monday',
        'tuesday',
        'wednesday',
        'thursday', 
        'friday', 
        'saturday',
        'sunday'
    );
    exception
        when duplicate_object then null;  
end
$$;

--medical record type

do
$$
begin
    create type public.medical_record_type as enum(
        'Diagnosis',
        'Lab Result',
        'Imaging',
        'Follow-up',
        'Procedure'
    );
    exception
        when duplicate_object then null;
end
$$;

--prescription status

do
$$
begin
    create type public.prescription_status as enum(
        'active',
        'stopped',
        'completed'
    );
    exception
        when duplicate_object then null;   
end
$$;

--attachment type
do
$$
begin
    create type public.attachment_type as enum(
        'lab_result',
        'imaging',
        'report',
        'other'
    );
    exception
        when duplicate_object then null;
end
$$;

--bill status

do
$$
begin
    create type public.bill_status as enum(
        'pending',
        'paid',
        'partially_paid',
        'refunded',
        'canceled'
    );
    exception
        when duplicate_object then null;
end
$$;

--payment provider
do
$$
begin
    create type public.payment_provider as enum(
        'stripe',
        'paypal',
        'cash',
        'bank_transfer',
        'paymob'
    );
    exception
        when duplicate_object then null;
end
$$;

--notification type
do
$$
begin
    create type public.notification_type as enum(
        'appointment_requested',
        'appointment_approved',
        'appointment_rejected',
        'appointment_canceled',
        'appointment_reminder',
        'medical_record_created',
        'prescription_created',
        'bill_created',
        'payment_status_changed',
        'general'
    );
    exception
        when duplicate_object then null;
end
$$;