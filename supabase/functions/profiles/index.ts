import { handleCors } from "../_shared/cors.ts"
import { ok } from "../_shared/response.ts"
import { handleError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth } from "../_shared/auth.ts"
import { createUserClient , createAdminClient } from "../_shared/supabase.ts"

Deno.serve(async(req)=>{
  if(req.method === "OPTIONS")
    return handleCors()
  try{
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const id = parts[1]
    const subResource = parts[2]
    //GET profile of current user //GET /profiles/me
    if(req.method === "GET" && subResource === "me"){
      const user = await requireAuth(req)
      const supabase = createUserClient(req)
      const {data, error} = await supabase.from("profiles").select("*").eq("id", user.id).single()
      if(error) throw error
      if(!data) throw new NotFoundError("Profile Not Found")
      return ok(data)
   }
    // PATCH /profiles/me
    if(req.method === "PATCH" && subResource === "me"){
      const user = await requireAuth(req)
      const body = await req.json()
      delete body.id
      delete body.role
      delete body.is_active
      delete body.created_at

      const supabase = createUserClient(req)
      const {data, error} = await supabase.from("profiles").update(body).eq("id", user.id).select().single()
      if(error) throw error
      return ok(data)
    }
    // PATCH /profiles/:id/role
    if(req.method === "PATCH" && id && subResource === "role"){
      const user = await requireAuth(req)
      requireRole(user, ["admin"])
      const {role} = await req.json()
      if(!role) throw new ValidationError("Role is Required")
      const allowedRoles = ["admin", "doctor", "patient", "receptionist", "nurse"]
      if(!allowRoles.includes(role)){
        throw new ValidationError("Invalid Error")
      }
      const supabase = createAdminClient()
      const {data, error} = await supabase.from("profiles").update({role}).eq("id", id).select().single()
      if(error) throw error
      if (!data) throw new NotFoundError("Profile not found")
      return ok(data)
    }
  }

  catch(error){
    return handleError(error)
  }
})