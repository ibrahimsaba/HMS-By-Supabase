import { handleCors } from "../_shared/cors.ts"
import { ok, created } from "../_shared/response.ts"
import { handleError, ValidationError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth, requireRole } from "../_shared/auth.ts"
import { createUserClient, createAdminClient } from "../_shared/supabase.ts"

Deno.serve(async(req) =>{
  if(req.method === "OPTIONS")
    return handleCors()
  try{
  const url = new URL(req.url)
  const parts = url.pathname.split("/").filter(Boolean)
  const id = parts[1]
  const subResource = parts[2]
    // GET /departments/:id/doctors - get doctors in a department
    if(req.method === "GET" && id && subResource === "doctors"){
      const supabase = createAdminClient()
      const {data, error} = await supabase.from("doctors").select("*").eq("department_id", id)
      if (error) throw error
      return ok(data)
    }
    // GET /departments/:id - get single department
    if(req.method === "GET" && id && !subResource){
      const supabase = createAdminClient()
      const {data, error} = await supabase
        .from("departments")
        .select("*")
        .eq("id", id)
        .single()
      if(error) throw error
      if(!data) throw new NotFoundError("Department not found")
      return ok(data)
    }
    //get all departments //GET /departments
    if(req.method === "GET"){
      const supabase = createAdminClient()
      const {data , error} = await supabase.from("departments").select("*").order("name")
      if(error) throw error
      return ok(data)
    }
    //create new Department using admin role //POST /departments {name, description}
    if(req.method === "POST"){
      const user = await requireAuth(req)
      requireRole(user, ["admin"])
      const {name , description } = await req.json()
      if(!name || !description) throw new ValidationError("Name or Description is required")
      const supabase = createAdminClient()
      const {data , error} = await supabase.from("departments").insert({name, description}).select().single()
      if(error) throw error
      return created(data)
    }
    //update department using admin role //PATCH /departments/:id {name?, description?}
    if(req.method === "PATCH"){
      const user = await requireAuth(req)
      requireRole(user, ["admin"])
      if(!id) throw new ValidationError("Department ID is required")
      const body = await req.json()
      const supabase = createAdminClient()
      const {data, error} = await supabase.from("departments").update(body).eq("id", id).select().single()
      if(error) throw error
      if(!data) throw new NotFoundError("Department not found")
      return ok(data)
    }

    // DELETE /departments/:id - delete a department using admin role
    if(req.method === "DELETE" && id){
      const user = await requireAuth(req)
      requireRole(user, ["admin"])
      const supabase = createAdminClient()
      const {error} = await supabase.from("departments").delete().eq("id", id)
      if (error) throw error
      return ok({ msg: "Department deleted successfully" })
    }
  }
  catch(error){
    return handleError(error)
  }
})