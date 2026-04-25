import { handleCors } from "../_shared/cors.ts"
import { ok } from "../_shared/response.ts"
import { handleError, NotFoundError, ValidationError } from "../_shared/errors.ts"
import { requireAuth, requireRole } from "../_shared/auth.ts"
import { createUserClient, createAdminClient } from "../_shared/supabase.ts"

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return handleCors()

  try {
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const id = parts[1]
    const subResource = parts[2]

    // GET /profiles/me
    if (req.method === "GET" && id === "me") {
      const user = await requireAuth(req)
      const supabase = createUserClient(req)
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single()
      if (error) throw error
      if (!data) throw new NotFoundError("Profile Not Found")
      return ok(data)
    }

    // PATCH /profiles/me
    if (req.method === "PATCH" && id === "me" && !subResource) {
      const user = await requireAuth(req)
      const body = await req.json()
      delete body.id
      delete body.role
      delete body.is_active
      delete body.created_at
      delete body.avatar_url

      const supabase = createUserClient(req)
      const { data, error } = await supabase
        .from("profiles")
        .update(body)
        .eq("id", user.id)
        .select()
        .single()
      if (error) throw error
      return ok(data)
    }

    // PATCH /profiles/:id/role
    if (req.method === "PATCH" && id && subResource === "role") {
      const user = await requireAuth(req)
      requireRole(user, ["admin"])
      const { role } = await req.json()
      if (!role) throw new ValidationError("Role is Required")

      const allowedRoles = ["admin", "doctor", "patient", "receptionist", "nurse"]
      if (!allowedRoles.includes(role)) {
        throw new ValidationError("Invalid Role")
      }

      const supabase = createAdminClient()
      const { data, error } = await supabase
        .from("profiles")
        .update({ role })
        .eq("id", id)
        .select()
        .single()
      if (error) throw error
      if (!data) throw new NotFoundError("Profile not found")
      return ok(data)
    }

    // POST /profiles/me/avatar
    if (req.method === "POST" && id === "me" && subResource === "avatar") {
      const user = await requireAuth(req)

      const contentType = req.headers.get("content-type") || ""
      if (!contentType.includes("multipart/form-data")) {
        throw new ValidationError("Request must be multipart/form-data")
      }

      const formData = await req.formData()
      const file = formData.get("avatar") as File | null

      if (!file) throw new ValidationError("avatar field is required")

      const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"]
      if (!allowedTypes.includes(file.type)) {
        throw new ValidationError("Only JPEG, PNG, WEBP, and GIF images are allowed")
      }

      if (file.size > 5 * 1024 * 1024) {
        throw new ValidationError("Image size must be less than 5MB")
      }

      const supabase = createAdminClient()

  
      const { data: profile } = await supabase
        .from("profiles")
        .select("avatar_url")
        .eq("id", user.id)
        .single()

      if (profile?.avatar_url) {
        const oldPath = profile.avatar_url.split("/storage/v1/object/public/avatars/")[1]
        if (oldPath) {
          await supabase.storage.from("avatars").remove([oldPath])
        }
      }

      const ext = file.type.split("/")[1]
      const filePath = `${user.id}/${crypto.randomUUID()}.${ext}`
      const fileBuffer = await file.arrayBuffer()

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, fileBuffer, {
          contentType: file.type,
          upsert: true,
        })

      if (uploadError) throw uploadError

      const { data: publicUrlData } = supabase.storage
        .from("avatars")
        .getPublicUrl(filePath)

      const avatar_url = publicUrlData.publicUrl

      const { data, error } = await supabase
        .from("profiles")
        .update({ avatar_url })
        .eq("id", user.id)
        .select()
        .single()

      if (error) throw error

      return ok({ avatar_url, profile: data })
    }

    // DELETE /profiles/me/avatar
    if (req.method === "DELETE" && id === "me" && subResource === "avatar") {
      const user = await requireAuth(req)
      const supabase = createAdminClient()

      const { data: profile } = await supabase
        .from("profiles")
        .select("avatar_url")
        .eq("id", user.id)
        .single()

      if (!profile?.avatar_url) {
        throw new NotFoundError("No avatar to delete")
      }

      const oldPath = profile.avatar_url.split("/storage/v1/object/public/avatars/")[1]
      if (oldPath) {
        await supabase.storage.from("avatars").remove([oldPath])
      }

      const { data, error } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", user.id)
        .select()
        .single()

      if (error) throw error

      return ok({ message: "Avatar deleted successfully", profile: data })
    }

    return new Response("Not Found", { status: 404 })
  } catch (error) {
    return handleError(error)
  }
})