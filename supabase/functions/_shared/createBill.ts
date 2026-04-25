import { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export async function createBillForAppointment(
  supabase: SupabaseClient,
  appointmentId: string
): Promise<void> {
  const { data: appointment, error: appointmentError } = await supabase
    .from("appointments")
    .select("id, patient_id, doctor_id")
    .eq("id", appointmentId)
    .single();

  if (appointmentError) throw appointmentError;
  if (!appointment) return;

  const { data: existing, error: existingError } = await supabase
    .from("bills")
    .select("id")
    .eq("appointment_id", appointmentId)
    .maybeSingle();

  if (existingError) throw existingError;
  if (existing) return;

  const { data: doctor, error: doctorError } = await supabase
    .from("doctors")
    .select("consultation_fee")
    .eq("id", appointment.doctor_id)
    .single();

  if (doctorError) throw doctorError;
  if (!doctor) throw new Error("Doctor not found for billing");

  const itemName = "Consultation Fee";
  const itemPrice = Number(doctor.consultation_fee ?? 0);

  const { data: bill, error: billError } = await supabase
    .from("bills")
    .insert({
      appointment_id: appointment.id,
      patient_id: appointment.patient_id,
      subtotal: itemPrice,
      discount: 0,
      tax_amount: 0,
      total_amount: itemPrice,
      paid_amount: 0,
      status: "pending",
    })
    .select()
    .single();

  if (billError) throw billError;
  if (!bill) return;

  const { error: billItemError } = await supabase
    .from("bill_items")
    .insert({
      bill_id: bill.id,
      description: itemName,
      quantity: 1,
      unit_price: itemPrice,
      line_total: itemPrice,
    });

  if (billItemError) throw billItemError;
}