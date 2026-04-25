import { handleCors } from "../_shared/cors.ts"
import { handleError, ValidationError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth, requireRole } from "../_shared/auth.ts"
import { ok, created } from "../_shared/response.ts"
import { createAdminClient } from "../_shared/supabase.ts"

const VALID_RECORD_TYPES = ["Diagnosis", "Lab Result", "Imaging", "Follow-up", "Procedure"]

Deno.serve(async (req) =>{
  if(req.method === "OPTIONS"){
    return handleCors()
  }
  try{
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const resource = parts[0] || null
    const resourceId = parts[1] || null
    const sub = parts[2] || null
    // GET /appointments/:id/medical-records
    if (req.method === "GET" && resource === "appointments" && resourceId && sub === "medical-records") {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "doctor", "patient", "nurse"])

      const supabase = createAdminClient()

      const { data: appointment, error: appointmentError } = await supabase
        .from("appointments")
        .select(`
          *,
          doctors ( id, user_id ),
          patients ( id, user_id )
        `)
        .eq("id", resourceId)
        .maybeSingle()

      if (appointmentError) throw appointmentError
      if (!appointment) throw new NotFoundError("Appointment not found")

      if (user.role === "doctor") {
        const { data: doctor, error: doctorError } = await supabase
          .from("doctors")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle()

        if (doctorError) throw doctorError
        if (!doctor || appointment.doctor_id !== doctor.id) {
          throw new ValidationError("You can only view records for your own appointments")
        }
      }

      if (user.role === "patient") {
        const patientUserId = (appointment.patients as { user_id?: string } | null)?.user_id
        if (patientUserId !== user.id) {
          throw new ValidationError("You can only view your own medical records")
        }
      }

      const { data, error } = await supabase
        .from("medical_records")
        .select("*")
        .eq("appointment_id", resourceId)
        .order("record_date", { ascending: false })

      if (error) throw error

      return ok(data)
    }
    // GET /patients/:id/medical-records
    if(req.method === "GET" && resource === "patients" && resourceId && sub === "medical-records"){
      const user = await requireAuth(req)
      requireRole(user, ["admin", "doctor", "patient", "nurse"])

      const supabase = createAdminClient()

      const { data: patient, error: patientError } = await supabase
        .from("patients")
        .select("id, user_id")
        .eq("id", resourceId)
        .maybeSingle()

      if (patientError) throw patientError
      if (!patient) throw new NotFoundError("Patient not found")

      if (user.role === "patient" && patient.user_id !== user.id) {
        throw new ValidationError("You can only view your own medical records")
      }

      const { data: appointments, error: appointmentsError } = await supabase
        .from("appointments")
        .select("id")
        .eq("patient_id", resourceId)

      if (appointmentsError) throw appointmentsError
      if (!appointments || appointments.length === 0) {
        return ok([])
      }

      const appointmentIds = appointments.map((a: { id: string }) => a.id)

      const { data, error } = await supabase
        .from("medical_records")
        .select(`
          *,
          appointments (
            id,
            starts_at,
            ends_at,
            doctor_id,
            doctors ( id, user_id )
          )
        `)
        .in("appointment_id", appointmentIds)
        .order("record_date", { ascending: false })

      if (error) throw error

      return ok(data)
    }
    // POST /medical_records
    if (req.method === "POST" && resource === "medical_record" && !resourceId) {
      const user = await requireAuth(req)
      requireRole(user, ["doctor"])

      let body
      try {
        body = await req.json()
      } catch {
        throw new ValidationError("Invalid or missing JSON body")
      }

      const {
        appointment_id,
        record_type,
        diagnosis,
        treatment_plan,
        symptoms,
        notes,
        bp_systolic,
        bp_diastolic,
        temperature,
        heart_rate,
        weight,
      } = body

      if (!appointment_id || !record_type || !diagnosis || !treatment_plan) {
        throw new ValidationError("appointment_id, record_type, diagnosis, and treatment_plan are required")
      }

      if (!VALID_RECORD_TYPES.includes(record_type)) {
        throw new ValidationError(`record_type must be one of: ${VALID_RECORD_TYPES.join(", ")}`)
      }

      const supabase = createAdminClient()

      const { data: appointment, error: appointmentError } = await supabase
        .from("appointments")
        .select("*, doctors ( id, user_id )")
        .eq("id", appointment_id)
        .maybeSingle()

      if (appointmentError) throw appointmentError
      if (!appointment) throw new NotFoundError("Appointment not found")

      const { data: doctor, error: doctorError } = await supabase
        .from("doctors")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle()

      if (doctorError) throw doctorError
      if (!doctor) throw new NotFoundError("Doctor not found")

      if (appointment.doctor_id !== doctor.id) {
        throw new ValidationError("You can only add records to your own appointments")
      }

      if (appointment.status !== "completed") {
        throw new ValidationError("Medical records can only be added to completed appointments")
      }

      const { data, error } = await supabase
        .from("medical_records")
        .insert({
          appointment_id,
          record_type,
          diagnosis,
          treatment_plan,
          symptoms: symptoms || null,
          notes: notes || null,
          bp_systolic: bp_systolic || null,
          bp_diastolic: bp_diastolic || null,
          temperature: temperature || null,
          heart_rate: heart_rate || null,
          weight: weight || null,
        })
        .select()
        .single()

      if (error) throw error
      return created(data)
    }

    // PATCH /medical_records/:id
    if (req.method === "PATCH" && resource === "medical_record" && resourceId) {
      const user = await requireAuth(req)
      requireRole(user, ["doctor"])

      let body
      try {
        body = await req.json()
      } catch {
        throw new ValidationError("Invalid or missing JSON body")
      }

      const supabase = createAdminClient()

      const { data: record, error: recordError } = await supabase
        .from("medical_records")
        .select(`
          *,
          appointments (
            doctor_id,
            doctors ( id, user_id )
          )
        `)
        .eq("id", resourceId)
        .maybeSingle()

      if (recordError) throw recordError
      if (!record) throw new NotFoundError("Medical record not found")

      const { data: doctor, error: doctorError } = await supabase
        .from("doctors")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle()

      if (doctorError) throw doctorError
      if (!doctor) throw new NotFoundError("Doctor not found")

      const appointment = record.appointments as { doctor_id: string } | null
      if (appointment?.doctor_id !== doctor.id) {
        throw new ValidationError("You can only edit your own medical records")
      }

      const allowedFields = [
        "record_type",
        "symptoms",
        "diagnosis",
        "treatment_plan",
        "notes",
        "bp_systolic",
        "bp_diastolic",
        "temperature",
        "heart_rate",
        "weight",
      ]

      const updates: Record<string, unknown> = {}
      for (const field of allowedFields) {
        if (field in body) {
          updates[field] = body[field]
        }
      }

      if (Object.keys(updates).length === 0) {
        throw new ValidationError("No valid fields to update")
      }

      if (updates.record_type && !VALID_RECORD_TYPES.includes(updates.record_type as string)) {
        throw new ValidationError(`record_type must be one of: ${VALID_RECORD_TYPES.join(", ")}`)
      }

      const { data, error } = await supabase
        .from("medical_records")
        .update(updates)
        .eq("id", resourceId)
        .select()
        .maybeSingle()

      if (error) throw error
      if (!data) throw new NotFoundError("Medical record not updated")

      return ok(data)
    }
    return new Response("Not Found", { status: 404 })
  }
  catch(error){
    return handelError(error)
  }
})