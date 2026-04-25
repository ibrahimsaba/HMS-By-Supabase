import { handleCors } from "../_shared/cors.ts"
import { ok, created } from "../_shared/response.ts"
import { handleError, ValidationError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth, requireRole, USER_ROLES } from "../_shared/auth.ts"
import { createAdminClient, createUserClient } from "../_shared/supabase.ts"

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return handleCors()
  }
  try {
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const id = parts[1]
    //GET /:me
    if (req.method === "GET" && id === "me") {
      const user = await requireAuth(req)
      const supabase = createUserClient(req)
      const { data, error } = await supabase
        .from("patients")
        .select("*")
        .eq("user_id", user.id)
        .single()
      if (error) throw error
      if (!data) throw new NotFoundError("Patient Not Found")
      return ok(data)
    }
    //GET /:id
    if (req.method === "GET" && id) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist", "doctor"])
      const supabase = createAdminClient()
      const { data, error } = await supabase 
        .from("patients")
        .select("*")
        .eq("id", id)
        .single()
      if (error) throw error
      if (!data) throw new NotFoundError("Patient Not Found")
      return ok(data)
    }

    // GET /patients
    if (req.method === "GET") {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist", "doctor"])
      const supabase = createAdminClient()
      const { data, error } = await supabase
        .from("patients")
        .select("*")
        .order("created_at", { ascending: false })
      if (error) throw error
      return ok(data)
    }

    // POST /patients
    if (req.method === "POST") {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist"])
      let body
      try {
        body = await req.json()
      } catch {
        throw new ValidationError("Invalid or missing JSON body")
      }

      const {
        patient_code,
        mrn,
        user_id,
        national_id,
        date_of_birth,
        gender,
        blood_type,
        status,
      } = body

      if (!patient_code) throw new ValidationError("patient_code is required")
      if (!mrn) throw new ValidationError("mrn is required")
      if (!national_id) throw new ValidationError("national_id is required")
      if (!date_of_birth) throw new ValidationError("date_of_birth is required")
      if (!gender) throw new ValidationError("gender is required")

      const allowedGenders = ["M", "F"]
      const allowedBloodTypes = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
      const allowedStatuses = ["active", "discharged", "readmitted"]

      if (!allowedGenders.includes(gender)) {
        throw new ValidationError("Invalid gender")
      }

      if (blood_type && !allowedBloodTypes.includes(blood_type)) {
        throw new ValidationError("Invalid blood_type")
      }

      if (status && !allowedStatuses.includes(status)) {
        throw new ValidationError("Invalid status")
      }

      const supabase = createAdminClient()
      const { data, error } = await supabase
        .from("patients")
        .insert({
          patient_code,
          mrn,
          user_id: user_id || null,
          national_id,
          date_of_birth,
          gender,
          blood_type: blood_type || null,
          status: status || "active",
        })
        .select()
        .single()

      if (error) throw error
      return created(data)
    }

    // PATCH /patients/:id
    if (req.method === "PATCH" && id) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist"])

      let body
      try {
        body = await req.json()
      } catch {
        throw new ValidationError("Invalid or missing JSON body")
      }

      delete body.id
      delete body.created_at

      const supabase = createAdminClient()
      const { data, error } = await supabase
        .from("patients")
        .update(body)
        .eq("id", id)
        .select()
        .single()

      if (error) throw error
      if (!data) throw new NotFoundError("Patient not found")

      return ok(data)
    }

    return new Response("Not Found", { status: 404 })
  } catch (error) {
    return handleError(error)
  }
})