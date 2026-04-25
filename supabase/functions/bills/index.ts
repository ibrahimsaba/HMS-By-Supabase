import { handleCors } from "../_shared/cors.ts"
import { handleError, ValidationError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth, requireRole } from "../_shared/auth.ts"
import { ok, created } from "../_shared/response.ts"
import { createAdminClient } from "../_shared/supabase.ts"

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return handleCors()
  }

  try {
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const id = parts[1] || null
    const sub = parts[2] || null
    const subId = parts[3] || null

    // GET /bills/appointments/:appointmentId
    if (req.method === "GET" && id === "appointments" && sub) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist", "doctor", "patient"])

      const supabase = createAdminClient()

      const { data, error } = await supabase
        .from("bills")
        .select("*, bill_items(*)")
        .eq("appointment_id", sub)
        .maybeSingle()

      if (error) throw error
      if (!data) throw new NotFoundError("Bill not found for this appointment")

      if (user.role === "patient") {
        const { data: patient } = await supabase
          .from("patients")
          .select("id")
          .eq("user_id", user.id)
          .single()

        if (!patient || data.patient_id !== patient.id) {
          throw new ValidationError("You can only view your own bills")
        }
      }

      return ok(data)
    }

    // GET /bills/patients/:patientId
    if (req.method === "GET" && id === "patients" && sub) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist", "doctor", "patient"])

      const supabase = createAdminClient()

      if (user.role === "patient") {
        const { data: patient } = await supabase
          .from("patients")
          .select("id")
          .eq("user_id", user.id)
          .single()

        if (!patient || patient.id !== sub) {
          throw new ValidationError("You can only view your own bills")
        }
      }

      const { data, error } = await supabase
        .from("bills")
        .select("*, bill_items(*)")
        .eq("patient_id", sub)
        .order("created_at", { ascending: false })

      if (error) throw error

      return ok(data)
    }

    // GET /bills/:id
    if (req.method === "GET" && id && !sub) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist", "doctor", "patient"])

      const supabase = createAdminClient()

      const { data, error } = await supabase
        .from("bills")
        .select("*, bill_items(*)")
        .eq("id", id)
        .single()

      if (error) throw error
      if (!data) throw new NotFoundError("Bill not found")

      // patient يشوف بتاعته بس
      if (user.role === "patient") {
        const { data: patient } = await supabase
          .from("patients")
          .select("id")
          .eq("user_id", user.id)
          .single()

        if (!patient || data.patient_id !== patient.id) {
          throw new ValidationError("You can only view your own bills")
        }
      }

      return ok(data)
    }

    // POST /bills/:id/items
if (req.method === "POST" && id && sub === "items") {
  const user = await requireAuth(req)
  requireRole(user, ["admin", "receptionist"])

  let body
  try {
    body = await req.json()
  } catch {
    throw new ValidationError("Invalid or missing JSON body")
  }

  const { description, quantity, unit_price } = body

  if (!description || !quantity || !unit_price) {
    throw new ValidationError("description, quantity, and unit_price are required")
  }

  if (quantity <= 0 || unit_price <= 0) {
    throw new ValidationError("quantity and unit_price must be greater than 0")
  }

  const supabase = createAdminClient()

  const { data: bill, error: billError } = await supabase
    .from("bills")
    .select("id, total_amount, status")
    .eq("id", id)
    .single()

  if (billError) throw billError
  if (!bill) throw new NotFoundError("Bill not found")

  if (bill.status === "paid" || bill.status === "canceled") {
    throw new ValidationError("Cannot add items to a paid or canceled bill")
  }

  const line_total = Number(quantity) * Number(unit_price)
  const newTotal = Number(bill.total_amount) + line_total

  const { data: item, error: itemError } = await supabase
    .from("bill_items")
    .insert({
      bill_id: id,
      description,
      quantity,
      unit_price,
      line_total,
    })
    .select()
    .single()

  if (itemError) throw itemError

  await supabase
    .from("bills")
    .update({ total_amount: newTotal, updated_at: new Date().toISOString() })
    .eq("id", id)

  return created(item)
}

    // DELETE /bills/:id/items/:itemId
    if (req.method === "DELETE" && id && sub === "items" && subId) {
      const user = await requireAuth(req)
      requireRole(user, ["admin"])

      const supabase = createAdminClient()

      const { data: bill, error: billError } = await supabase
        .from("bills")
        .select("id, total_amount, status")
        .eq("id", id)
        .single()

      if (billError) throw billError
      if (!bill) throw new NotFoundError("Bill not found")

      if (bill.status === "paid" || bill.status === "canceled") {
        throw new ValidationError("Cannot delete items from a paid or canceled bill")
      }

      const { data: item, error: itemError } = await supabase
        .from("bill_items")
        .select("id, quantity, unit_price")
        .eq("id", subId)
        .eq("bill_id", id)
        .single()

      if (itemError) throw itemError
      if (!item) throw new NotFoundError("Item not found")

      await supabase.from("bill_items").delete().eq("id", subId)

      const newTotal = Number(bill.total_amount) - item.quantity * item.unit_price
      await supabase
        .from("bills")
        .update({ total_amount: Math.max(0, newTotal), updated_at: new Date().toISOString() })
        .eq("id", id)

      return ok({ message: "Item deleted" })
    }

    // PATCH /bills/:id/status
    if (req.method === "PATCH" && id && sub === "status") {
      const user = await requireAuth(req)
      requireRole(user, ["admin"])

      let body
      try {
        body = await req.json()
      } catch {
        throw new ValidationError("Invalid or missing JSON body")
      }

      const { status } = body
      const validStatuses = ["pending", "paid", "partially_paid", "refunded", "canceled"]

      if (!status || !validStatuses.includes(status)) {
        throw new ValidationError(`status must be one of: ${validStatuses.join(", ")}`)
      }

      const supabase = createAdminClient()

      const { data, error } = await supabase
        .from("bills")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single()

      if (error) throw error
      if (!data) throw new NotFoundError("Bill not found")

      return ok(data)
    }

    return new Response("Not Found", { status: 404 })
  } catch (error) {
    return handleError(error)
  }
})