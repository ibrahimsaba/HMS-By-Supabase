# 🏥 Hospital Management System — Supabase Backend

A fully-featured **hospital management backend** built with [Supabase](https://supabase.com/), powered by **Deno Edge Functions**, **PostgreSQL**, **Row Level Security (RLS)**, and **real-time notifications**. Designed to support multi-role clinical workflows including doctors, patients, receptionists, nurses, and admins.

---

## 📋 Table of Contents

- [Features](#-features)
- [Architecture Overview](#-architecture-overview)
- [Roles & Permissions](#-roles--permissions)
- [Database Schema](#-database-schema)
- [Edge Functions (API)](#-edge-functions-api)
- [Notifications](#-notifications)
- [Payments](#-payments)
- [Environment Variables](#-environment-variables)
- [Getting Started](#-getting-started)
- [Project Structure](#-project-structure)

---

## ✨ Features

- **Multi-role authentication** — Admin, Doctor, Nurse, Receptionist, Patient
- **Appointment lifecycle management** — book, approve, reject, cancel, complete
- **Doctor availability scheduling** — per-day time slots with conflict detection
- **Medical records & attachments** — diagnoses, lab results, imaging, procedures
- **Prescriptions** — with individual medication line items
- **Billing system** — automatic bill generation on appointment approval
- **Payment gateway** — Paymob integration (card + wallet), with webhook support
- **Real-time in-app notifications** + email delivery via **Resend**
- **Full audit logging** on critical operations
- **Row Level Security (RLS)** enforced at the database level across all tables
- **CORS-safe** edge functions with structured error handling

---

## 🏗 Architecture Overview

```
Client App
    │
    ▼
Supabase Auth  ──────────────────────────────────────────┐
    │                                                     │
    ▼                                                     │
Edge Functions (Deno)                                     │
  ├── /appointments      ← Book, approve, reject, cancel  │
  ├── /doctors           ← Doctor profiles & management   │
  ├── /patients          ← Patient records                │
  ├── /medical_record    ← Clinical records               │
  ├── /prescriptions     ← Medication prescriptions       │
  ├── /bills             ← Billing & invoicing            │
  ├── /payments          ← Paymob payment gateway         │
  ├── /notifications     ← In-app + email notifications   │
  ├── /departments       ← Hospital departments           │
  ├── /profiles          ← User profiles                  │
  └── /doctor_availablity ← Availability scheduling       │
    │                                                     │
    ▼                                                     │
PostgreSQL (Supabase) ◄───────────────────────────────────┘
  ├── RLS Policies
  ├── Migrations (ordered)
  └── Audit Logs
```

---

## 👥 Roles & Permissions

| Role           | Description |
|----------------|-------------|
| `admin`        | Full system access — manages users, departments, everything |
| `doctor`       | Views own appointments, manages medical records & prescriptions |
| `nurse`        | Can complete appointments and assist with patient care |
| `receptionist` | Books and manages appointments on behalf of patients |
| `patient`      | Books own appointments, views own records and bills |

> Roles are enforced both at the **Edge Function** level via `requireRole()` and at the **database** level via RLS policies.

---

## 🗄 Database Schema

### Core Tables

| Table | Description |
|-------|-------------|
| `profiles` | Extends `auth.users` with role, name, phone, language |
| `departments` | Hospital departments (e.g. Cardiology, Neurology) |
| `doctors` | Doctor profile: specialty, license, fee, department |
| `patients` | Patient info: blood type, gender, status, date of birth |
| `doctor_availability` | Per-doctor time slots by weekday |
| `appointments` | Full lifecycle: pending → approved → completed/canceled |
| `medical_records` | Clinical records tied to appointments |
| `medical_records_attachments` | Files attached to medical records |
| `prescriptions` | Prescriptions with status tracking |
| `prescriptions_items` | Individual medications within a prescription |
| `bills` | One bill per appointment, tracks subtotal/discount/tax |
| `bill_items` | Line items on a bill (e.g. consultation fee) |
| `payments` | Payment transactions via Paymob |
| `notifications` | In-app notification store with Realtime support |
| `audit_logs` | Tracks sensitive operations across the system |

### Key Enums

| Enum | Values |
|------|--------|
| `user_role` | `admin`, `doctor`, `nurse`, `receptionist`, `patient` |
| `appointment_status` | `pending`, `approved`, `rejected`, `canceled`, `completed`, `no_show` |
| `bill_status` | `pending`, `paid`, `partially_paid`, `refunded`, `canceled` |
| `payment_status` | `initiated`, `pending_escrow`, `captured`, `failed`, `refunded`, `voided` |
| `payment_provider` | `stripe`, `paypal`, `cash`, `bank_transfer`, `paymob` |
| `medical_record_type` | `Diagnosis`, `Lab Result`, `Imaging`, `Follow-up`, `Procedure` |
| `prescription_status` | `active`, `stopped`, `completed` |
| `blood_type` | `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-` |

---

## 🔌 Edge Functions (API)

All endpoints require a valid `Authorization: Bearer <token>` header from Supabase Auth.

### Appointments — `/appointments`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/appointments` | all | List appointments (filtered by role automatically) |
| `GET` | `/appointments/:id` | all | Get single appointment |
| `POST` | `/appointments` | patient, receptionist, admin | Book a new appointment |
| `PATCH` | `/appointments/:id/approve` | doctor, receptionist | Approve a pending appointment |
| `PATCH` | `/appointments/:id/reject` | doctor, receptionist | Reject a pending appointment |
| `PATCH` | `/appointments/:id/cancel` | all roles | Cancel an appointment |
| `PATCH` | `/appointments/:id/complete` | doctor, nurse | Mark appointment as completed |

> When a **patient** books, the appointment starts as `pending` and the doctor is notified. When a **receptionist or admin** books, it's auto-approved.

### Doctors — `/doctors`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/doctors` | all | List all doctors |
| `GET` | `/doctors/:id` | all | Get doctor profile |
| `POST` | `/doctors` | admin | Create doctor |
| `PATCH` | `/doctors/:id` | admin, doctor | Update doctor profile |
| `DELETE` | `/doctors/:id` | admin | Delete doctor |

### Patients — `/patients`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/patients` | admin, doctor, nurse, receptionist | List patients |
| `GET` | `/patients/:id` | admin, doctor, nurse, receptionist, patient | Get patient |
| `POST` | `/patients` | admin, receptionist | Register new patient |
| `PATCH` | `/patients/:id` | admin, receptionist, patient | Update patient info |

### Doctor Availability — `/doctor_availablity`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/doctor_availablity` | all | List availability slots |
| `POST` | `/doctor_availablity` | admin, doctor | Add availability slot |
| `PATCH` | `/doctor_availablity/:id` | admin, doctor | Update slot |
| `DELETE` | `/doctor_availablity/:id` | admin, doctor | Remove slot |

### Medical Records — `/medical_record`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/medical_record` | doctor, nurse, patient | List records |
| `GET` | `/medical_record/:id` | doctor, nurse, patient | Get record |
| `POST` | `/medical_record` | doctor, nurse | Create record |
| `PATCH` | `/medical_record/:id` | doctor, nurse | Update record |

### Prescriptions — `/prescriptions`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/prescriptions` | doctor, patient | List prescriptions |
| `GET` | `/prescriptions/:id` | doctor, patient | Get prescription |
| `POST` | `/prescriptions` | doctor | Create prescription |
| `PATCH` | `/prescriptions/:id` | doctor | Update prescription |

### Bills — `/bills`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/bills` | admin, receptionist, patient | List bills |
| `GET` | `/bills/:id` | admin, receptionist, patient | Get bill details |

> Bills are **auto-generated** when an appointment is approved, using the doctor's `consultation_fee`.

### Payments — `/payments`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/payments/:id` | admin, receptionist, patient | Get payment details |
| `POST` | `/payments` | patient, receptionist, admin | Initiate Paymob payment |
| `POST` | `/payments/webhook` | — (public, HMAC-verified) | Paymob webhook callback |

### Notifications — `/notifcations`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/notifcations` | all | List own notifications |
| `PATCH` | `/notifcations/:id/read` | all | Mark notification as read |

### Departments — `/departments`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/departments` | all | List departments |
| `POST` | `/departments` | admin | Create department |
| `PATCH` | `/departments/:id` | admin | Update department |
| `DELETE` | `/departments/:id` | admin | Delete department |

### Profiles — `/profiles`

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/profiles/me` | all | Get own profile |
| `PATCH` | `/profiles/me` | all | Update own profile |

---

## 🔔 Notifications

Notifications are delivered in two ways simultaneously:

1. **In-app** — inserted into the `notifications` table, picked up via **Supabase Realtime**
2. **Email** — sent via **[Resend](https://resend.com/)** with a styled HTML template

### Notification Types

| Type | Trigger |
|------|---------|
| `appointment_requested` | Patient books an appointment |
| `appointment_approved` | Doctor/receptionist approves |
| `appointment_rejected` | Doctor/receptionist rejects |
| `appointment_canceled` | Any authorized user cancels |
| `appointment_reminder` | (Scheduled) upcoming appointment |
| `medical_record_created` | New medical record added |
| `prescription_created` | New prescription issued |
| `bill_created` | Bill generated for appointment |
| `payment_status_changed` | Payment webhook received |
| `general` | System or manual notifications |

---

## 💳 Payments

Payments are processed via **[Paymob](https://paymob.com/)** and support:

- **Card payments** (via iframe)
- **Mobile wallet** payments
- Webhook-based status updates with **HMAC signature verification**
- Idempotency key support to prevent duplicate charges

Payment status flow: `initiated` → `pending_escrow` → `captured` / `failed` / `refunded`

---

## 🔐 Environment Variables

Create a `.env.local` file in the `supabase/` directory:

```env
# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Paymob (Payment Gateway)
PAYMOB_API_KEY=your-paymob-api-key
PAYMOB_INTEGRATION_ID=your-card-integration-id
PAYMOB_WALLET_INTEGRATION_ID=your-wallet-integration-id
PAYMOB_IFRAME_ID=your-iframe-id
PAYMOB_HMAC_SECRET=your-hmac-secret

# Resend (Email Notifications)
RESEND_API_KEY=your-resend-api-key
NOTIFICATION_FROM_EMAIL=noreply@yourdomain.com
APP_NAME=Hospital System

# Optional: redirect all emails to one address during development
TEST_EMAIL_OVERRIDE=dev@yourdomain.com
```

---

## 🚀 Getting Started

### Prerequisites

- [Supabase CLI](https://supabase.com/docs/guides/cli) installed
- [Deno](https://deno.land/) installed (for local function development)
- A Supabase project created at [supabase.com](https://supabase.com)

### 1. Clone & Initialize

```bash
git clone https://github.com/your-org/hospital-system
cd hospital-system
supabase login
supabase link --project-ref your-project-ref
```

### 2. Configure Environment

```bash
cp supabase/.env.local.example supabase/.env.local
# Fill in your credentials
```

### 3. Run Migrations

```bash
supabase db push
```

### 4. Deploy Edge Functions

```bash
supabase functions deploy
```

### 5. Set Secrets

```bash
supabase secrets set --env-file supabase/.env.local
```

### Local Development

```bash
supabase start           # Start local Supabase stack
supabase functions serve # Serve all edge functions locally
```

---

## 📁 Project Structure

```
supabase/
├── config.toml                    # Supabase project config
├── .env.local                     # Environment secrets (gitignored)
│
├── migrations/                    # Ordered PostgreSQL migrations
│   ├── ..._extentions.sql         # pg extensions (uuid-ossp, etc.)
│   ├── ..._enums.sql              # All custom enum types
│   ├── ..._utility_functions.sql  # Shared DB functions (e.g. updated_at trigger)
│   ├── ..._profiles.sql
│   ├── ..._departments.sql
│   ├── ..._doctors.sql
│   ├── ..._patients.sql
│   ├── ..._doctor-availablilty.sql
│   ├── ..._appointments.sql
│   ├── ..._medical-record.sql
│   ├── ..._medical-records-attachments.sql
│   ├── ..._prescriptions.sql
│   ├── ..._prescription-items.sql
│   ├── ..._bills.sql
│   ├── ..._bills-items.sql
│   ├── ..._payments.sql
│   ├── ..._notifications.sql
│   ├── ..._audit-logs.sql
│   ├── ..._rls.sql                # Enables RLS on all tables
│   ├── ..._policy.sql             # Defines all RLS policies
│   └── ..._seedingdata.sql        # Sample data for development
│
└── functions/
    ├── _shared/                   # Shared utilities
    │   ├── auth.ts                # requireAuth(), requireRole()
    │   ├── supabase.ts            # Admin & user Supabase clients
    │   ├── errors.ts              # AppError, ValidationError, NotFoundError, etc.
    │   ├── response.ts            # ok(), created() helpers
    │   ├── cors.ts                # CORS headers
    │   ├── notifications.ts       # sendNotification() + Resend email
    │   └── createBill.ts          # Auto-bill generation logic
    │
    ├── appointments/index.ts
    ├── doctors/index.ts
    ├── patients/index.ts
    ├── doctor_availablity/index.ts
    ├── medical_record/index.ts
    ├── prescriptions/index.ts
    ├── bills/index.ts
    ├── payments/index.ts
    ├── notifcations/index.ts
    ├── departments/index.ts
    └── profiles/index.ts
```

---

## 🛡 Security

- All tables have **Row Level Security (RLS)** enabled
- Patients can only access **their own** data
- Doctors can only manage **their own** appointments and records
- Admin client is used **only inside edge functions** — never exposed to the client
- Payment webhooks are verified using **HMAC-SHA512** signature from Paymob
- Sensitive operations are logged to `audit_logs`

---

## 📄 License

MIT License — feel free to fork and adapt for your own hospital or clinic system.
