import { handleCors } from "../_shared/cors.ts"
import { handleError, ValidationError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth, requireRole } from "../_shared/auth.ts"
import { ok } from "../_shared/response.ts"
import { createAdminClient } from "../_shared/supabase.ts"

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return handleCors()

  try {
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const id = parts[1] || null
    const sub = parts[2] || null

    // GET /notifications 
    if (req.method === "GET" && !id) {
      const user = await requireAuth(req)
      const supabase = createAdminClient()

      const unread_only = url.searchParams.get("unread_only") === "true"
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 20), 100)
      const offset = Number(url.searchParams.get("offset") ?? 0)

      let query = supabase
        .from("notifications")
        .select("*", { count: "exact" })
        .eq("recipient_id", user.id)
        .order("created_at", { ascending: false })
        .range(offset, offset + limit - 1)

      if (unread_only) {
        query = query.eq("is_read", false)
      }

      const { data, error, count } = await query
      if (error) throw error

      return ok({ data, count, limit, offset })
    }

    // GET /notifications/unread-count
    if (req.method === "GET" && id === "unread-count") {
      const user = await requireAuth(req)
      const supabase = createAdminClient()

      const { count, error } = await supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("recipient_id", user.id)
        .eq("is_read", false)

      if (error) throw error
      return ok({ count })
    }

    // PATCH /notifications/:id/read 
    if (req.method === "PATCH" && id && sub === "read") {
      const user = await requireAuth(req)
      const supabase = createAdminClient()

      const { data, error } = await supabase
        .from("notifications")
        .update({
          is_read: true,
          read_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("recipient_id", user.id)
        .select()
        .single()

      if (error) throw error
      if (!data) throw new NotFoundError("Notification not found")

      return ok(data)
    }

    // PATCH /notifications/read-all
    if (req.method === "PATCH" && id === "read-all") {
      const user = await requireAuth(req)
      const supabase = createAdminClient()

      const { error } = await supabase
        .from("notifications")
        .update({
          is_read: true,
          read_at: new Date().toISOString(),
        })
        .eq("recipient_id", user.id)
        .eq("is_read", false)

      if (error) throw error
      return ok({ message: "All notifications marked as read" })
    }

    // DELETE /notifications/:id
    if (req.method === "DELETE" && id) {
      const user = await requireAuth(req)
      const supabase = createAdminClient()

      const { error } = await supabase
        .from("notifications")
        .delete()
        .eq("id", id)
        .eq("recipient_id", user.id)

      if (error) throw error
      return ok({ message: "Notification deleted" })
    }

    // DELETE /notifications
    if (req.method === "DELETE" && !id) {
      const user = await requireAuth(req)
      const supabase = createAdminClient()

      const { error } = await supabase
        .from("notifications")
        .delete()
        .eq("recipient_id", user.id)

      if (error) throw error
      return ok({ message: "All notifications deleted" })
    }

    return new Response("Not Found", { status: 404 })
  } catch (error) {
    return handleError(error)
  }
})