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
    
    if (req.method === "GET" && id === "me") {
      const user = await requireAuth(req)
      const supabase = createUserClient(req)

      const { data, error } = await supabase
        .from("doctors")
        .select(`*, doctor_profiles!user_id(full_name, avatar_url), departments!department_id(*)`)
        .eq("user_id", user.id)
        .single()

      if (error) throw error
      if (!data) throw new NotFoundError("Doctor not found")

      return ok(data)
    }
    // GET /doctors/:id
    if (req.method === "GET" && id) {
      const supabase = createUserClient(req)

      const { data, error } = await supabase
        .from("doctors")
        .select(`
          *,
          doctor_profiles!user_id(full_name, avatar_url),
          departments!department_id(*)
        `)
        .eq("id", id)
        .single()

      if (error) throw error
      if (!data) throw new NotFoundError("Doctor not found")

      return ok(data)
    }

    // GET /doctors
    if (req.method === "GET" && !id) {
      const supabase = createUserClient(req)
      const { searchParams } = new URL(req.url)

      const department_id = searchParams.get("department_id")
      const specialty = searchParams.get("specialty")
      const is_accepting_patients = searchParams.get("is_accepting_patients")
      const search = searchParams.get("search")

      const page = Math.max(parseInt(searchParams.get("page") || "1"), 1)
      const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "10"), 1), 100)
      const from = (page - 1) * limit
      const to = from + limit - 1

      let query = supabase
        .from("doctors")
        .select(`
          *,
          doctor_profiles!user_id(full_name, avatar_url),
          departments!department_id(*)
        `, { count: "exact" })

      if (department_id && department_id !== "all") {
        query = query.eq("department_id", department_id)
      }

      if (specialty && specialty !== "all") {
        query = query.ilike("specialty", `%${specialty}%`)
      }

      if (is_accepting_patients && is_accepting_patients !== "all") {
        query = query.eq("is_accepting_patients", is_accepting_patients === "true")
      }

      if (search) {
        const { data: matchedProfiles } = await supabase
          .from("profiles")
          .select("id")
          .ilike("full_name", `%${search}%`)

        const ids = matchedProfiles?.map(p => p.id) ?? []

        if (ids.length > 0) {
          query = query.in("user_id", ids)
        } else {
          return ok({ data: [], pagination: { page, limit, total: 0, total_pages: 0 } })
        }
      }

      const { data, error, count } = await query.range(from, to)

      if (error) throw error

      return ok({
        data,
        pagination: {
          page,
          limit,
          total: count ?? 0,
          total_pages: Math.ceil((count ?? 0) / limit),
        }
      })
    }

    // POST /doctors
    if (req.method === "POST") {
      const user = await requireAuth(req)
      requireRole(user, ["admin"])

      const body = await req.json()

      const requiredFields = [
        "user_id",
        "department_id",
        "specialty",
        "license_number",
        "consultation_fee",
      ] as const

      const missing = requiredFields.filter(field => body[field] === undefined)

      if (missing.length > 0) {
        throw new ValidationError(`Missing required fields: ${missing.join(", ")}`)
      }

      const {
        user_id,
        department_id,
        specialty,
        license_number,
        bio,
        qualifications,
        experience_years,
        consultation_fee,
        is_accepting_patients = true
      } = body

      const supabase = createAdminClient()

      const { data: existingProfile, error: profileError } = await supabase
        .from("profiles")
        .select("id, role")
        .eq("id", user_id)
        .single()

      if (profileError) throw profileError
      if (!existingProfile) throw new NotFoundError("Profile not found")

      const { data: doctor, error: doctorError } = await supabase
        .from("doctors")
        .upsert(
          {
            user_id,
            department_id,
            specialty,
            license_number,
            bio,
            qualifications,
            experience_years,
            consultation_fee,
            is_accepting_patients
          },
          { onConflict: "user_id" }
        )
        .select()
        .single()

      if (doctorError) throw doctorError

      const newRole = "doctor"

      if (!USER_ROLES.includes(newRole)) {
        throw new ValidationError("Invalid role")
      }

      const { data: updatedProfile, error: errorRoleUpdate } = await supabase
        .from("profiles")
        .update({ role: newRole })
        .eq("id", user_id)
        .select()
        .single()

      if (errorRoleUpdate) throw errorRoleUpdate

      return created({ doctor, profile: updatedProfile })
    }


    // PATCH /doctors/:id
    if (req.method === "PATCH") {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "doctor"])

      if (!id) throw new ValidationError("Doctor ID is required")

      const body = await req.json()

      const allowedFields = [
        "department_id",
        "specialty",
        "license_number",
        "bio",
        "qualifications",
        "experience_years",
        "consultation_fee",
        "is_accepting_patients",
      ]

      const updateData = Object.fromEntries(
        Object.entries(body).filter(([key]) => allowedFields.includes(key))
      )

      if (Object.keys(updateData).length === 0) {
        throw new ValidationError("No valid fields to update")
      }

      const supabase = createAdminClient()

      const { data: existingDoctor, error: existingDoctorError } = await supabase
        .from("doctors")
        .select("id, user_id")
        .eq("id", id)
        .single()

      if (existingDoctorError) throw existingDoctorError
      if (!existingDoctor) throw new NotFoundError("Doctor not found")

      if (user.role === "doctor" && existingDoctor.user_id !== user.id) {
        throw new ValidationError("You can only update your own doctor profile")
      }

      const { data, error } = await supabase
        .from("doctors")
        .update(updateData)
        .eq("id", id)
        .select()
        .single()

      if (error) throw error
      if (!data) throw new NotFoundError("Doctor not found")

      return ok(data)
    }
    // DELETE /doctors/:id
    if(req.method === "DELETE"){
      const user = await requireAuth(req)
      requireRole(user, ["admin"])
      if(!id) throw new ValidationError("Doctor ID is required")
      
      const supabase = createAdminClient()
      const {data: doctor, error: fetchError} = await supabase
      .from("doctors")
      .select("user_id")
      .eq("id", id)
      .single()

      if(fetchError) throw new NotFoundError("Doctor not found")
      
      const {error: deleteError} = await supabase
      .from("doctors")
      .delete()
      .eq("id", id)

      if(deleteError) throw deleteError
      await supabase
      .from("profiles")
      .update({role: "pateint"})
      .eq("id", doctor.user_id)
      
      return ok({ message: "Doctor deleted successfully" })

    }

    return new Response("Not Found", { status: 404 })

  } catch (error) {
    return handleError(error)
  }
})