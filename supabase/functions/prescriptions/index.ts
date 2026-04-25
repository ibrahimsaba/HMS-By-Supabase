import { handleCors } from "../_shared/cors.ts"
import { handleError, ValidationError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth, requireRole } from "../_shared/auth.ts"
import { ok, created } from "../_shared/response.ts"
import { createAdminClient } from "../_shared/supabase.ts"

const VALID_PRESCRIPTION_STATUS = ["active", "stopped", "completed"]

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return handleCors()
  }

  try {
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)

    const resource = parts[0] || null
    const seg1 = parts[1] || null
    const seg2 = parts[2] || null
    const seg3 = parts[3] || null
    const seg4 = parts[4] || null

    const supabase = createAdminClient()

    // GET /prescriptions/medical-records/:id
    if (req.method === "GET" && resource === "prescriptions" && seg1 === "medical-records" && seg2) {
      const user = await requireAuth(req)
      requireRole(user, ["doctor", "patient"])

      const medicalRecordId = seg2

      const { data: record, error: recordError } = await supabase
        .from("medical_records")
        .select(`
          *,
          appointments (
            id,
            doctor_id,
            patient_id,
            patients ( id, user_id )
          )
        `)
        .eq("id", medicalRecordId)
        .maybeSingle()

      if (recordError) throw recordError
      if (!record) throw new NotFoundError("Medical record not found")

      const appointment = record.appointments as {
        id: string
        doctor_id: string
        patient_id: string
        patients: { id: string; user_id: string } | null
      } | null

      if (user.role === "doctor") {
        const { data: doctor, error: doctorError } = await supabase
          .from("doctors")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle()

        if (doctorError) throw doctorError
        if (!doctor || appointment?.doctor_id !== doctor.id) {
          throw new ValidationError("You can only view prescriptions for your own medical records")
        }
      }

      if (user.role === "patient") {
        const patientUserId = appointment?.patients?.user_id
        if (patientUserId !== user.id) {
          throw new ValidationError("You can only view your own prescriptions")
        }
      }

      const { data, error } = await supabase
        .from("prescriptions")
        .select(`
          *,
          prescriptions_items (*)
        `)
        .eq("medical_record_id", medicalRecordId)
        .maybeSingle()

      if (error) throw error
      if (!data) throw new NotFoundError("Prescription not found")

      return ok(data)
    }

    // GET /prescriptions/patients/:id
    if (req.method === "GET" && resource === "prescriptions" && seg1 === "patients" && seg2) {
      const user = await requireAuth(req)
      requireRole(user, ["doctor", "patient"])

      const patientId = seg2

      const { data: patient, error: patientError } = await supabase
        .from("patients")
        .select("id, user_id")
        .eq("id", patientId)
        .maybeSingle()

      if (patientError) throw patientError
      if (!patient) throw new NotFoundError("Patient not found")

      if (user.role === "patient" && patient.user_id !== user.id) {
        throw new ValidationError("You can only view your own prescriptions")
      }

      if (user.role === "doctor") {
        const { data: doctor, error: doctorError } = await supabase
          .from("doctors")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle()

        if (doctorError) throw doctorError
        if (!doctor) throw new NotFoundError("Doctor not found")

        const { data: ownAppointments, error: ownAppointmentsError } = await supabase
          .from("appointments")
          .select("id")
          .eq("doctor_id", doctor.id)
          .eq("patient_id", patientId)

        if (ownAppointmentsError) throw ownAppointmentsError
        if (!ownAppointments || ownAppointments.length === 0) {
          return ok([])
        }
      }

      const { data, error } = await supabase
        .from("prescriptions")
        .select(`
          *,
          medical_records (
            id,
            appointment_id,
            record_type,
            diagnosis
          ),
          prescriptions_items (*)
        `)
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false })

      if (error) throw error

      return ok(data)
    }

    // POST /prescriptions
    if (req.method === "POST" && resource === "prescriptions" && !seg1) {
      const user = await requireAuth(req)
      requireRole(user, ["doctor"])

      let body
      try {
        body = await req.json()
      } catch {
        throw new ValidationError("Invalid or missing JSON body")
      }

      const { medical_record_id, notes, items } = body

      if (!medical_record_id) {
        throw new ValidationError("medical_record_id is required")
      }

      if (!Array.isArray(items) || items.length === 0) {
        throw new ValidationError("items must be a non-empty array")
      }

      for (const item of items) {
        if (!item.medication_name) {
          throw new ValidationError("Each prescription item must include medication_name")
        }
      }

      const { data: doctor, error: doctorError } = await supabase
        .from("doctors")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle()

      if (doctorError) throw doctorError
      if (!doctor) throw new NotFoundError("Doctor not found")

      const { data: record, error: recordError } = await supabase
        .from("medical_records")
        .select(`
          *,
          appointments (
            id,
            doctor_id,
            patient_id,
            status
          )
        `)
        .eq("id", medical_record_id)
        .maybeSingle()

      if (recordError) throw recordError
      if (!record) throw new NotFoundError("Medical record not found")

      const appointment = record.appointments as {
        id: string
        doctor_id: string
        patient_id: string
        status: string
      } | null

      if (!appointment) {
        throw new ValidationError("Medical record is not linked to an appointment")
      }

      if (appointment.doctor_id !== doctor.id) {
        throw new ValidationError("You can only create prescriptions for your own medical records")
      }

      const { data: existingPrescription, error: existingPrescriptionError } = await supabase
        .from("prescriptions")
        .select("id")
        .eq("medical_record_id", medical_record_id)
        .maybeSingle()

      if (existingPrescriptionError) throw existingPrescriptionError
      if (existingPrescription) {
        throw new ValidationError("A prescription already exists for this medical record")
      }

      const { data: prescription, error: prescriptionError } = await supabase
        .from("prescriptions")
        .insert({
          medical_record_id,
          patient_id: appointment.patient_id,
          doctor_id: doctor.id,
          status: "active",
          notes: notes || null,
        })
        .select()
        .single()

      if (prescriptionError) throw prescriptionError

      const itemsToInsert = items.map((item: {
        medication_name: string
        dosage?: string
        frequency?: string
        duration?: string
        route?: string
        instructions?: string
      }) => ({
        prescription_id: prescription.id,
        medication_name: item.medication_name,
        dosage: item.dosage || null,
        frequency: item.frequency || null,
        duration: item.duration || null,
        route: item.route || null,
        instructions: item.instructions || null,
      }))

      const { data: insertedItems, error: itemsError } = await supabase
        .from("prescriptions_items")
        .insert(itemsToInsert)
        .select()

      if (itemsError) throw itemsError

      return created({
        ...prescription,
        prescriptions_items: insertedItems,
      })
    }

    // PATCH /prescriptions/:id/status
    if (req.method === "PATCH" && resource === "prescriptions" && seg1 && seg2 === "status") {
      const user = await requireAuth(req)
      requireRole(user, ["doctor"])

      const prescriptionId = seg1

      let body
      try {
        body = await req.json()
      } catch {
        throw new ValidationError("Invalid or missing JSON body")
      }

      const { status } = body

      if (!status) {
        throw new ValidationError("status is required")
      }

      if (!VALID_PRESCRIPTION_STATUS.includes(status)) {
        throw new ValidationError(`status must be one of: ${VALID_PRESCRIPTION_STATUS.join(", ")}`)
      }

      const { data: doctor, error: doctorError } = await supabase
        .from("doctors")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle()

      if (doctorError) throw doctorError
      if (!doctor) throw new NotFoundError("Doctor not found")

      const { data: prescription, error: prescriptionError } = await supabase
        .from("prescriptions")
        .select("id, doctor_id, status")
        .eq("id", prescriptionId)
        .maybeSingle()

      if (prescriptionError) throw prescriptionError
      if (!prescription) throw new NotFoundError("Prescription not found")

      if (prescription.doctor_id !== doctor.id) {
        throw new ValidationError("You can only update your own prescriptions")
      }

      const { data, error } = await supabase
        .from("prescriptions")
        .update({ status })
        .eq("id", prescriptionId)
        .select()
        .maybeSingle()

      if (error) throw error
      if (!data) throw new NotFoundError("Prescription not updated")

      return ok(data)
    }

    // DELETE /prescriptions/:id/items/:itemId
    if (req.method === "DELETE" && resource === "prescriptions" && seg1 && seg2 === "items" && seg3) {
      const user = await requireAuth(req)
      requireRole(user, ["doctor"])

      const prescriptionId = seg1
      const itemId = seg3

      const { data: doctor, error: doctorError } = await supabase
        .from("doctors")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle()

      if (doctorError) throw doctorError
      if (!doctor) throw new NotFoundError("Doctor not found")

      const { data: prescription, error: prescriptionError } = await supabase
        .from("prescriptions")
        .select("id, doctor_id")
        .eq("id", prescriptionId)
        .maybeSingle()

      if (prescriptionError) throw prescriptionError
      if (!prescription) throw new NotFoundError("Prescription not found")

      if (prescription.doctor_id !== doctor.id) {
        throw new ValidationError("You can only modify your own prescriptions")
      }

      const { data: item, error: itemError } = await supabase
        .from("prescriptions_items")
        .select("id, prescription_id")
        .eq("id", itemId)
        .eq("prescription_id", prescriptionId)
        .maybeSingle()

      if (itemError) throw itemError
      if (!item) throw new NotFoundError("Prescription item not found")

      const { error } = await supabase
        .from("prescriptions_items")
        .delete()
        .eq("id", itemId)
        .eq("prescription_id", prescriptionId)

      if (error) throw error

      return ok({ message: "Prescription item deleted successfully" })
    }

    return new Response("Not Found", { status: 404 })
  } catch (error) {
    return handleError(error)
  }
})