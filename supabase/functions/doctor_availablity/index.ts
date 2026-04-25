import { handleCors } from "../_shared/cors.ts"
import { handleError, ValidationError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth, requireRole } from "../_shared/auth.ts"
import { ok, created } from "../_shared/response.ts"
import { createAdminClient, createUserClient } from "../_shared/supabase.ts"

function normalizeTime(time: string) {
  if (!time) return time
  const parts = time.split(":")
  if (parts.length === 2) return `${time}:00`
  return time
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return handleCors()
  }

  try {
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const id = parts[1]
    //Get /slots
    if (req.method === "GET" && id === "slots") {
      const doctorId = url.searchParams.get("doctor_id")
      const dateStr = url.searchParams.get("date")

      if (!doctorId) throw new ValidationError("doctor_id is required")
      if (!dateStr) throw new ValidationError("date is required")

      const date = new Date(`${dateStr}T00:00:00Z`)
      if (isNaN(date.getTime())) {
        throw new ValidationError("Invalid date format, use YYYY-MM-DD")
      }

      const weekdays = [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ]
      const dayOfWeek = weekdays[date.getUTCDay()]

      const supabase = createAdminClient()

      const { data: availability, error: availError } = await supabase
        .from("doctor_availability")
        .select("*")
        .eq("doctor_id", doctorId)
        .eq("day_of_week", dayOfWeek)
        .eq("is_active", true)

      if (availError) throw availError

      const filteredAvailability = (availability ?? []).filter((item) => {
        if (item.effective_from && dateStr < item.effective_from) return false
        if (item.effective_to && dateStr > item.effective_to) return false
        return true
      })

      if (filteredAvailability.length === 0) {
        return ok({
          doctor_id: doctorId,
          date: dateStr,
          day_of_week: dayOfWeek,
          total: 0,
          slots: [],
        })
      }

      const { data: appointments, error: apptError } = await supabase
        .from("appointments")
        .select("id, doctor_id, starts_at, ends_at, status")
        .eq("doctor_id", doctorId)
        .in("status", ["pending", "approved"])

      if (apptError) throw apptError

      const allSlots: { starts_at: string; ends_at: string }[] = []

      for (const item of filteredAvailability) {
        const startsTime = normalizeTime(item.starts_time)
        const endsTime = normalizeTime(item.ends_time)

        const start = new Date(`${dateStr}T${startsTime}Z`)
        const end = new Date(`${dateStr}T${endsTime}Z`)

        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
          throw new ValidationError("Invalid availability time format in doctor_availability")
        }

        let current = new Date(start)

        while (true) {
          const slotStart = new Date(current)
          const slotEnd = new Date(
            current.getTime() + item.slot_duration_minutes * 60 * 1000
          )

          if (slotEnd > end) break

          allSlots.push({
            starts_at: slotStart.toISOString(),
            ends_at: slotEnd.toISOString(),
          })

          current = new Date(
            current.getTime() +
              (item.slot_duration_minutes + item.buffer_minutes) * 60 * 1000
          )
        }
      }

      const dayStart = new Date(`${dateStr}T00:00:00.000Z`)
      const dayEnd = new Date(`${dateStr}T23:59:59.999Z`)

      const sameDayAppointments = (appointments ?? []).filter((appt) => {
        const apptStart = new Date(appt.starts_at)
        const apptEnd = new Date(appt.ends_at)
        return apptStart < dayEnd && apptEnd > dayStart
      })



      const availableSlots = allSlots.filter((slot) => {
        const slotStart = new Date(slot.starts_at)
        const slotEnd = new Date(slot.ends_at)

        return !sameDayAppointments.some((appt) => {
          const apptStart = new Date(appt.starts_at)
          const apptEnd = new Date(appt.ends_at)
          return slotStart < apptEnd && slotEnd > apptStart
        })
      })

      return ok({
        doctor_id: doctorId,
        date: dateStr,
        day_of_week: dayOfWeek,
        total: availableSlots.length,
        slots: availableSlots,
      })
    }
    //GET - me
    if (req.method === "GET" && id === "me") {
      const user = await requireAuth(req)
      requireRole(user, ["doctor", "admin"])

      const supabase = createUserClient(req)

      const { data: doctor, error: doctorError } = await supabase
        .from("doctors")
        .select("id")
        .eq("user_id", user.id)
        .single()

      if (doctorError) throw doctorError
      if (!doctor) throw new NotFoundError("Doctor not found")

      const { data, error } = await supabase
        .from("doctor_availability")
        .select("*")
        .eq("doctor_id", doctor.id)
        .order("day_of_week", { ascending: true })
        .order("starts_time", { ascending: true })

      if (error) throw error
      return ok(data)
    }
    //POST
    if (req.method === "POST" && !id) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "doctor"])

      const body = await req.json()

      const requiredFields = [
        "doctor_id",
        "days_of_week",
        "starts_time",
        "ends_time",
      ] as const

      const missing = requiredFields.filter((field) => body[field] === undefined)

      if (missing.length > 0) {
        throw new ValidationError(`Missing required fields: ${missing.join(", ")}`)
      }

      const {
        doctor_id,
        days_of_week,
        starts_time,
        ends_time,
        slot_duration_minutes = 30,
        buffer_minutes = 0,
        is_active = true,
        effective_from = null,
        effective_to = null,
      } = body

      if (!Array.isArray(days_of_week) || days_of_week.length === 0) {
        throw new ValidationError("days_of_week must be a non-empty array")
      }

      const allowedWeekdays = [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
      ]

      const invalidDays = days_of_week.filter((day: string) => !allowedWeekdays.includes(day))

      if (invalidDays.length > 0) {
        throw new ValidationError(`Invalid weekdays: ${invalidDays.join(", ")}`)
      }

      const uniqueDays = [...new Set(days_of_week)]
      const supabase = createAdminClient()

      const { data: doctor, error: doctorError } = await supabase
        .from("doctors")
        .select("id, user_id")
        .eq("id", doctor_id)
        .single()

      if (doctorError) throw doctorError
      if (!doctor) throw new NotFoundError("Doctor not found")

      if (user.role === "doctor" && doctor.user_id !== user.id) {
        throw new ValidationError("You can only create your own availability")
      }

      const { data: overlapping, error: overlapError } = await supabase
        .from("doctor_availability")
        .select("id, starts_time, ends_time, day_of_week")
        .eq("doctor_id", doctor_id)
        .eq("is_active", true)
        .in("day_of_week", uniqueDays)

      if (overlapError) throw overlapError

      const hasOverlap = (overlapping ?? []).some((existing) =>
        uniqueDays.includes(existing.day_of_week) &&
        starts_time < existing.ends_time &&
        ends_time > existing.starts_time
      )

      if (hasOverlap) {
        throw new ValidationError(
          "Time range overlaps with existing availability for one or more days"
        )
      }

      const payload = uniqueDays.map((day_of_week) => ({
        doctor_id,
        day_of_week,
        starts_time,
        ends_time,
        slot_duration_minutes,
        buffer_minutes,
        is_active,
        effective_from,
        effective_to,
      }))

      const { data, error } = await supabase
        .from("doctor_availability")
        .insert(payload)
        .select()

      if (error) throw error
      return created(data)
    }
    //PATCH /id
    if (req.method === "PATCH" && id) {
      const user = await requireAuth(req)
      requireRole(user, ["doctor", "admin"])

      const body = await req.json()

      const allowedFields = [
        "day_of_week",
        "starts_time",
        "ends_time",
        "slot_duration_minutes",
        "buffer_minutes",
        "is_active",
        "effective_from",
        "effective_to",
      ]

      const updateData = Object.fromEntries(
        Object.entries(body).filter(([key]) => allowedFields.includes(key))
      )

      if (Object.keys(updateData).length === 0) {
        throw new ValidationError("No valid fields to update")
      }

      const supabase = createAdminClient()

      const { data: existing, error: existingError } = await supabase
        .from("doctor_availability")
        .select("id, doctors!doctor_id(user_id)")
        .eq("id", id)
        .single()

      if (existingError) throw existingError
      if (!existing) throw new NotFoundError("Availability not found")

      const ownerUserId = (existing.doctors as { user_id: string } | null)?.user_id
      if (user.role === "doctor" && ownerUserId !== user.id) {
        throw new ValidationError("You can only update your own availability")
      }

      const { data, error } = await supabase
        .from("doctor_availability")
        .update(updateData)
        .eq("id", id)
        .select()
        .single()

      if (error) throw error
      return ok(data)
    }
    //DELETE /id
    if (req.method === "DELETE" && id) {
      const user = await requireAuth(req)
      requireRole(user, ["doctor", "admin"])

      const supabase = createAdminClient()

      const { data: existing, error: existingError } = await supabase
        .from("doctor_availability")
        .select("id, doctors!doctor_id(user_id)")
        .eq("id", id)
        .single()

      if (existingError) throw existingError
      if (!existing) throw new NotFoundError("Availability not found")

      const ownerUserId = (existing.doctors as { user_id: string } | null)?.user_id
      if (user.role === "doctor" && ownerUserId !== user.id) {
        throw new ValidationError("You can only delete your own availability")
      }

      const { error } = await supabase
        .from("doctor_availability")
        .delete()
        .eq("id", id)

      if (error) throw error
      return ok({ message: "Availability deleted successfully" })
    }

    return new Response("Not Found", { status: 404 })
  } catch (error) {
    return handleError(error)
  }
})