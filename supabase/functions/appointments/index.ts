import { handleCors } from "../_shared/cors.ts"
import { handleError, ValidationError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth, requireRole } from "../_shared/auth.ts"
import { ok, created } from "../_shared/response.ts"
import { createAdminClient } from "../_shared/supabase.ts"
import { createBillForAppointment } from "../_shared/createBill.ts"
import { sendNotification } from "../_shared/notifications.ts"

async function getProfile(supabase: any, user_id: string) {
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("id", user_id)
    .maybeSingle()

  if (!profile) return null

  const { data: authUser } = await supabase.auth.admin.getUserById(user_id)

  return {
    id: profile.id,
    full_name: profile.full_name,
    email: authUser?.user?.email ?? null,
  }
}

async function getPatientProfile(supabase: any, patient_id: string) {
  const { data: patient } = await supabase
    .from("patients")
    .select("user_id")
    .eq("id", patient_id)
    .maybeSingle()

  if (!patient?.user_id) return null
  return await getProfile(supabase, patient.user_id)
}

async function getDoctorProfile(supabase: any, doctor_id: string) {
  const { data: doctor } = await supabase
    .from("doctors")
    .select("user_id")
    .eq("id", doctor_id)
    .maybeSingle()

  if (!doctor?.user_id) return null
  return await getProfile(supabase, doctor.user_id)
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return handleCors()
  }

  try {
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const id = parts[1] || null
    const action = parts[2] || null

    // GET /appointments
    if (req.method === "GET" && !id) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist", "doctor", "patient"])

      const supabase = createAdminClient()
      let doctorId: string | null = null
      let patientId: string | null = null

      if (user.role === "doctor") {
        const { data: doctor, error: doctorError } = await supabase
          .from("doctors")
          .select("id")
          .eq("user_id", user.id)
          .single()

        if (doctorError) throw doctorError
        if (!doctor) throw new NotFoundError("Doctor not found")
        doctorId = doctor.id
      }

      if (user.role === "patient") {
        const { data: patient, error: patientError } = await supabase
          .from("patients")
          .select("id")
          .eq("user_id", user.id)
          .single()

        if (patientError) throw patientError
        if (!patient) throw new NotFoundError("Patient not found")
        patientId = patient.id
      }

      let query = supabase
        .from("appointments")
        .select(`
          *,
          doctors (*),
          patients (*)
        `)
        .order("created_at", { ascending: false })

      const status = url.searchParams.get("status")
      const doctor_id = url.searchParams.get("doctor_id")
      const patient_id = url.searchParams.get("patient_id")

      if (status) query = query.eq("status", status)

      if (user.role === "doctor") {
        query = query.eq("doctor_id", doctorId!)
      } else if (user.role === "patient") {
        query = query.eq("patient_id", patientId!)
      } else {
        if (doctor_id) query = query.eq("doctor_id", doctor_id)
        if (patient_id) query = query.eq("patient_id", patient_id)
      }

      const { data, error } = await query
      if (error) throw error

      return ok(data)
    }

    // GET /appointments/:id
    if (req.method === "GET" && id) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist", "doctor", "patient"])

      const supabase = createAdminClient()

      const { data, error } = await supabase
        .from("appointments")
        .select(`
          *,
          doctors (*),
          patients (*)
        `)
        .eq("id", id)
        .single()

      if (error) throw error
      if (!data) throw new NotFoundError("Appointment Not Found")

      if (user.role === "doctor") {
        const { data: doctor, error: doctorError } = await supabase
          .from("doctors")
          .select("id")
          .eq("user_id", user.id)
          .single()

        if (doctorError) throw doctorError
        if (!doctor || data.doctor_id !== doctor.id) {
          throw new ValidationError("You can only view your own appointments")
        }
      }

      if (user.role === "patient") {
        const patientUserId = (data.patients as { user_id: string } | null)?.user_id
        if (patientUserId !== user.id) {
          throw new ValidationError("You can only view your own appointments")
        }
      }

      return ok(data)
    }

    // POST /appointments
    if (req.method === "POST" && !id) {
      const user = await requireAuth(req)
      requireRole(user, ["patient", "receptionist", "admin"])

      let body
      try {
        body = await req.json()
      } catch {
        throw new ValidationError("Invalid or missing JSON body")
      }

      const { patient_id, doctor_id, starts_at, ends_at, reason } = body

      if (!patient_id || !doctor_id || !starts_at || !ends_at) {
        throw new ValidationError("patient_id, doctor_id, starts_at, and ends_at are required")
      }

      const startsAtDate = new Date(starts_at)
      const endsAtDate = new Date(ends_at)

      if (isNaN(startsAtDate.getTime()) || isNaN(endsAtDate.getTime())) {
        throw new ValidationError("Invalid date format")
      }

      if (endsAtDate <= startsAtDate) {
        throw new ValidationError("ends_at must be greater than starts_at")
      }

      const supabase = createAdminClient()

      const { data: patient, error: patientError } = await supabase
        .from("patients")
        .select("id, user_id")
        .eq("id", patient_id)
        .single()

      if (patientError) throw patientError
      if (!patient) throw new NotFoundError("Patient not found")

      const { data: doctor, error: doctorError } = await supabase
        .from("doctors")
        .select("id")
        .eq("id", doctor_id)
        .single()

      if (doctorError) throw doctorError
      if (!doctor) throw new NotFoundError("Doctor not found")

      const dateStr = starts_at.split("T")[0]
      const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      const dayOfWeek = weekdays[startsAtDate.getDay()]

      const { data: availability, error: availabilityError } = await supabase
        .from("doctor_availability")
        .select("*")
        .eq("doctor_id", doctor_id)
        .eq("day_of_week", dayOfWeek)
        .eq("is_active", true)

      if (availabilityError) throw availabilityError
      if (!availability || availability.length === 0) {
        throw new ValidationError("Doctor is not available on this day")
      }

      let validSlot = false
      for (const slot of availability) {
        const slotStart = new Date(`${dateStr}T${slot.starts_time}`)
        const slotEnd = new Date(`${dateStr}T${slot.ends_time}`)
        if (startsAtDate >= slotStart && endsAtDate <= slotEnd) {
          validSlot = true
          break
        }
      }

      if (!validSlot) {
        throw new ValidationError("Requested time is not within doctor's available slots")
      }

      let status = "pending"
      let approved_by = null
      let approved_at = null

      if (user.role === "patient") {
        if (patient.user_id !== user.id) {
          throw new ValidationError("You can only book appointments for yourself")
        }

        const { data: existingPending, error: pendingError } = await supabase
          .from("appointments")
          .select("id")
          .eq("patient_id", patient_id)
          .eq("status", "pending")
          .maybeSingle()

        if (pendingError) throw pendingError
        if (existingPending) {
          throw new ValidationError("You already have a pending appointment. Complete payment first.")
        }
      } else {
        status = "approved"
        approved_by = user.id
        approved_at = new Date().toISOString()
      }

      const { data, error } = await supabase
        .from("appointments")
        .insert({
          patient_id,
          doctor_id,
          starts_at,
          ends_at,
          status,
          reason: reason || null,
          requested_by: user.id,
          approved_by,
          approved_at,
        })
        .select()
        .single()

      if (error) throw error

      await createBillForAppointment(supabase, data.id)

      const [patientProfile, doctorProfile] = await Promise.all([
        getPatientProfile(supabase, patient_id),
        getDoctorProfile(supabase, doctor_id),
      ])

      if (status === "pending") {
        if (doctorProfile) {
          await sendNotification({
            recipient_id: doctorProfile.id,
            type: "appointment_requested",
            title: "New Appointment Request 📅",
            body: `A new appointment has been requested by ${patientProfile?.full_name ?? "a patient"} on ${new Date(starts_at).toLocaleString()}.`,
            entity_type: "appointment",
            entity_id: data.id,
            send_email: true,
            email_address: doctorProfile.email,
          })
        }

        if (patientProfile) {
          await sendNotification({
            recipient_id: patientProfile.id,
            type: "appointment_requested",
            title: "Appointment Request Sent ✅",
            body: `Your appointment request for ${new Date(starts_at).toLocaleString()} has been submitted and is awaiting approval.`,
            entity_type: "appointment",
            entity_id: data.id,
            send_email: true,
            email_address: patientProfile.email,
          })
        }
      } else {
        if (patientProfile) {
          await sendNotification({
            recipient_id: patientProfile.id,
            type: "appointment_approved",
            title: "Appointment Confirmed ✅",
            body: `Your appointment has been scheduled for ${new Date(starts_at).toLocaleString()}.`,
            entity_type: "appointment",
            entity_id: data.id,
            send_email: true,
            email_address: patientProfile.email,
          })
        }
      }

      return created(data)
    }

    // PATCH /appointments/:id/approve
    if (req.method === "PATCH" && id && action === "approve") {
      const user = await requireAuth(req)
      requireRole(user, ["doctor", "receptionist"])

      const supabase = createAdminClient()

      const { data: appointment, error: appointmentError } = await supabase
        .from("appointments")
        .select("*")
        .eq("id", id)
        .maybeSingle()

      if (appointmentError) throw appointmentError
      if (!appointment) throw new NotFoundError("Appointment Not Found")

      if (appointment.status !== "pending") {
        throw new ValidationError("Only pending appointments can be approved")
      }

      if (user.role === "doctor") {
        const { data: doctor, error: doctorError } = await supabase
          .from("doctors")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle()

        if (doctorError) throw doctorError
        if (!doctor) throw new NotFoundError("Doctor not found")

        if (appointment.doctor_id !== doctor.id) {
          throw new ValidationError("You can only approve your own appointments")
        }
      }

      const { data, error } = await supabase
        .from("appointments")
        .update({
          status: "approved",
          approved_by: user.id,
          approved_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .maybeSingle()

      if (error) throw error
      if (!data) throw new NotFoundError("Appointment not updated")

      await createBillForAppointment(supabase, id)

      const patientProfile = await getPatientProfile(supabase, appointment.patient_id)
      if (patientProfile) {
        await sendNotification({
          recipient_id: patientProfile.id,
          type: "appointment_approved",
          title: "Appointment Approved ✅",
          body: `Your appointment on ${new Date(appointment.starts_at).toLocaleString()} has been approved.`,
          entity_type: "appointment",
          entity_id: id,
          send_email: true,
          email_address: patientProfile.email,
        })
      }

      return ok(data)
    }

    // PATCH /appointments/:id/reject
    if (req.method === "PATCH" && id && action === "reject") {
      const user = await requireAuth(req)
      requireRole(user, ["doctor", "receptionist"])

      const supabase = createAdminClient()

      const { data: appointment, error: appointmentError } = await supabase
        .from("appointments")
        .select("*")
        .eq("id", id)
        .maybeSingle()

      if (appointmentError) throw appointmentError
      if (!appointment) throw new NotFoundError("Appointment Not Found")

      if (appointment.status !== "pending") {
        throw new ValidationError("Only pending appointments can be rejected")
      }

      if (user.role === "doctor") {
        const { data: doctor, error: doctorError } = await supabase
          .from("doctors")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle()

        if (doctorError) throw doctorError
        if (!doctor) throw new NotFoundError("Doctor not found")

        if (appointment.doctor_id !== doctor.id) {
          throw new ValidationError("You can only reject your own appointments")
        }
      }

      const { data, error } = await supabase
        .from("appointments")
        .update({
          status: "rejected",
          rejected_by: user.id,
          rejected_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .maybeSingle()

      if (error) throw error
      if (!data) throw new NotFoundError("Appointment not updated")

      await supabase
        .from("bills")
        .update({ status: "canceled" })
        .eq("appointment_id", id)
        .eq("status", "pending")

      const patientProfile = await getPatientProfile(supabase, appointment.patient_id)
      if (patientProfile) {
        await sendNotification({
          recipient_id: patientProfile.id,
          type: "appointment_rejected",
          title: "Appointment Rejected ❌",
          body: `Unfortunately, your appointment request for ${new Date(appointment.starts_at).toLocaleString()} has been rejected.`,
          entity_type: "appointment",
          entity_id: id,
          send_email: true,
          email_address: patientProfile.email,
        })
      }

      return ok(data)
    }

    // PATCH /appointments/:id/cancel
    if (req.method === "PATCH" && id && action === "cancel") {
      const user = await requireAuth(req)
      requireRole(user, ["patient", "admin", "receptionist", "doctor", "nurse"])

      const supabase = createAdminClient()

      const { data: appointment, error: appointmentError } = await supabase
        .from("appointments")
        .select(`
          *,
          patients (
            id,
            user_id
          )
        `)
        .eq("id", id)
        .maybeSingle()

      if (appointmentError) throw appointmentError
      if (!appointment) throw new NotFoundError("Appointment Not Found")

      if (["canceled", "completed"].includes(appointment.status)) {
        throw new ValidationError("This appointment cannot be cancelled")
      }

      if (user.role === "patient") {
        const patientUserId = (appointment.patients as { user_id?: string } | null)?.user_id
        if (patientUserId !== user.id) {
          throw new ValidationError("You can only cancel your own appointments")
        }
      }

      const { data, error } = await supabase
        .from("appointments")
        .update({
          status: "canceled",
          cancelled_by: user.id,
          cancelled_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .maybeSingle()

      if (error) throw error
      if (!data) throw new NotFoundError("Appointment not updated")

      await supabase
        .from("bills")
        .update({ status: "canceled" })
        .eq("appointment_id", id)
        .eq("status", "pending")

      const [patientProfile, doctorProfile] = await Promise.all([
        getPatientProfile(supabase, appointment.patient_id),
        getDoctorProfile(supabase, appointment.doctor_id),
      ])

      if (patientProfile && patientProfile.id !== user.id) {
        await sendNotification({
          recipient_id: patientProfile.id,
          type: "appointment_canceled",
          title: "Appointment Canceled 🚫",
          body: `Your appointment on ${new Date(appointment.starts_at).toLocaleString()} has been canceled.`,
          entity_type: "appointment",
          entity_id: id,
          send_email: true,
          email_address: patientProfile.email,
        })
      }

      if (doctorProfile && doctorProfile.id !== user.id) {
        await sendNotification({
          recipient_id: doctorProfile.id,
          type: "appointment_canceled",
          title: "Appointment Canceled 🚫",
          body: `An appointment on ${new Date(appointment.starts_at).toLocaleString()} has been canceled.`,
          entity_type: "appointment",
          entity_id: id,
          send_email: true,
          email_address: doctorProfile.email,
        })
      }

      return ok(data)
    }

    // PATCH /appointments/:id/complete
    if (req.method === "PATCH" && id && action === "complete") {
      const user = await requireAuth(req)
      requireRole(user, ["doctor", "nurse"])

      const supabase = createAdminClient()

      const { data: appointment, error: appointmentError } = await supabase
        .from("appointments")
        .select("*")
        .eq("id", id)
        .single()

      if (appointmentError) throw appointmentError
      if (!appointment) throw new NotFoundError("Appointment Not Found")

      if (appointment.status !== "approved") {
        throw new ValidationError("Only approved appointments can be completed")
      }

      if (user.role === "doctor") {
        const { data: doctor, error: doctorError } = await supabase
          .from("doctors")
          .select("id")
          .eq("user_id", user.id)
          .single()

        if (doctorError) throw doctorError
        if (!doctor || appointment.doctor_id !== doctor.id) {
          throw new ValidationError("You can only complete your own appointments")
        }
      }

      const { data, error } = await supabase
        .from("appointments")
        .update({
          status: "completed",
          completed_by: user.id,
          completed_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single()

      if (error) throw error

      const patientProfile = await getPatientProfile(supabase, appointment.patient_id)
      if (patientProfile) {
        await sendNotification({
          recipient_id: patientProfile.id,
          type: "general",
          title: "Appointment Completed 🎉",
          body: `Your appointment on ${new Date(appointment.starts_at).toLocaleString()} has been completed. Thank you for visiting us.`,
          entity_type: "appointment",
          entity_id: id,
          send_email: true,
          email_address: patientProfile.email,
        })
      }

      return ok(data)
    }

    return new Response("Not Found", { status: 404 })
  } catch (error) {
    return handleError(error)
  }
})