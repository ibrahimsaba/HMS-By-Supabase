import { handleCors } from "../_shared/cors.ts"
import { handleError, ValidationError, NotFoundError } from "../_shared/errors.ts"
import { requireAuth, requireRole } from "../_shared/auth.ts"
import { ok, created } from "../_shared/response.ts"
import { createAdminClient } from "../_shared/supabase.ts"
import { sendNotification } from "../_shared/notifications.ts"

const PAYMOB_API_KEY = Deno.env.get("PAYMOB_API_KEY")!
const PAYMOB_INTEGRATION_ID = Deno.env.get("PAYMOB_INTEGRATION_ID")!
const PAYMOB_WALLET_INTEGRATION_ID = Deno.env.get("PAYMOB_WALLET_INTEGRATION_ID")!
const PAYMOB_IFRAME_ID = Deno.env.get("PAYMOB_IFRAME_ID")!
const PAYMOB_HMAC_SECRET = Deno.env.get("PAYMOB_HMAC_SECRET") || ""

function serializePayment(payment: any) {
  return {
    id: payment.id,
    bill_id: payment.bill_id,
    provider: payment.provider,
    status: payment.status,
    amount: payment.amount,
    currency: payment.currency,
    provider_transaction_id: payment.provider_transaction_id,
    provider_order_id: payment.provider_order_id,
    payment_url: payment.payment_url,
    payment_method_type: payment.payment_method_type,
    created_at: payment.created_at,
    updated_at: payment.updated_at,
  }
}

async function getPatientProfile(supabase: any, patient_id: string) {
  const { data: patient } = await supabase
    .from("patients")
    .select("user_id")
    .eq("id", patient_id)
    .maybeSingle()

  if (!patient?.user_id) return null

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("id", patient.user_id)
    .maybeSingle()

  if (!profile) return null

  const { data: authUser } = await supabase.auth.admin.getUserById(patient.user_id)

  return {
    id: profile.id,
    full_name: profile.full_name,
    email: authUser?.user?.email ?? null,
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return handleCors()
  }

  try {
    const url = new URL(req.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const id = parts[1] || null
    const sub = parts[2] || null

    // GET /payments/:id
    if (req.method === "GET" && id && !sub) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist", "patient"])

      const supabase = createAdminClient()

      const { data, error } = await supabase
        .from("payments")
        .select(`
          *,
          bills (
            id,
            patient_id
          )
        `)
        .eq("id", id)
        .single()

      if (error) throw error
      if (!data) throw new NotFoundError("Payment not found")

      if (user.role === "patient") {
        const { data: patient, error: patientError } = await supabase
          .from("patients")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle()

        if (patientError) throw patientError

        const bill = data.bills as { id: string; patient_id: string } | null
        if (!patient || !bill || bill.patient_id !== patient.id) {
          throw new ValidationError("You can only view your own payments")
        }
      }

      return ok(serializePayment(data))
    }

    // GET /payments/bills/:billId
    if (req.method === "GET" && id === "bills" && sub) {
      const user = await requireAuth(req)
      requireRole(user, ["admin", "receptionist", "patient"])

      const supabase = createAdminClient()

      const { data: bill, error: billError } = await supabase
        .from("bills")
        .select("id, patient_id")
        .eq("id", sub)
        .maybeSingle()

      if (billError) throw billError
      if (!bill) throw new NotFoundError("Bill not found")

      if (user.role === "patient") {
        const { data: patient, error: patientError } = await supabase
          .from("patients")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle()

        if (patientError) throw patientError

        if (!patient || bill.patient_id !== patient.id) {
          throw new ValidationError("You can only view your own payments")
        }
      }

      const { data, error } = await supabase
        .from("payments")
        .select("*")
        .eq("bill_id", sub)
        .order("created_at", { ascending: false })

      if (error) throw error
      return ok((data ?? []).map(serializePayment))
    }

    // POST /payments/initiate
    if (req.method === "POST" && id === "initiate") {
      const user = await requireAuth(req)
      requireRole(user, ["patient", "admin", "receptionist"])

      const supabase = createAdminClient()

      let body
      try {
        body = await req.json()
      } catch {
        throw new ValidationError("Invalid or missing JSON body")
      }

      const { bill_id, payment_method, wallet_number } = body

      if (!bill_id || !payment_method) {
        throw new ValidationError("bill_id and payment_method are required")
      }

      if (!["card", "wallet"].includes(payment_method)) {
        throw new ValidationError("payment_method must be either 'card' or 'wallet'")
      }

      if (payment_method === "wallet" && !wallet_number) {
        throw new ValidationError("wallet_number is required for wallet payments")
      }

      const { data: bill, error: billError } = await supabase
        .from("bills")
        .select("id, patient_id, total_amount, paid_amount, status, appointment_id")
        .eq("id", bill_id)
        .maybeSingle()

      if (billError) throw billError
      if (!bill) throw new NotFoundError("Bill not found")

      if (bill.status === "paid" || Number(bill.paid_amount) >= Number(bill.total_amount)) {
        throw new ValidationError("This bill is already paid")
      }

      if (user.role === "patient") {
        const { data: patient, error: patientError } = await supabase
          .from("patients")
          .select("id")
          .eq("user_id", user.id)
          .maybeSingle()

        if (patientError) throw patientError
        if (!patient) {
          throw new ValidationError("Patient profile not found for current user")
        }

        if (patient.id !== bill.patient_id) {
          throw new ValidationError("You can only pay your own bills")
        }
      }

      const amount = Number(bill.total_amount) - Number(bill.paid_amount)
      if (amount <= 0) {
        throw new ValidationError("Invalid payable amount")
      }

      const idempotency_key = crypto.randomUUID()

      const { data: existingPayment, error: existingPaymentError } = await supabase
        .from("payments")
        .select("*")
        .eq("bill_id", bill.id)
        .eq("provider", "paymob")
        .eq("status", "initiated")
        .eq("payment_method_type", payment_method)
        .maybeSingle()

      if (existingPaymentError) throw existingPaymentError

      if (existingPayment?.payment_url) {
        return ok({
          payment: serializePayment(existingPayment),
          provider_order_id: existingPayment.provider_order_id,
          payment_url: existingPayment.payment_url,
        })
      }

      // 1) Paymob Auth
      const authRes = await fetch("https://accept.paymob.com/api/auth/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: PAYMOB_API_KEY }),
      })

      const authData = await authRes.json()

      if (!authRes.ok || !authData?.token) {
        throw new ValidationError(authData?.detail || "Failed to authenticate with Paymob")
      }

      const authToken = authData.token

      // 2) Create order
      const orderRes = await fetch("https://accept.paymob.com/api/ecommerce/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          auth_token: authToken,
          delivery_needed: "false",
          amount_cents: Math.round(amount * 100),
          currency: "EGP",
          merchant_order_id: `${bill.id}_${payment_method}_${Date.now()}`,
          items: [],
        }),
      })

      const orderData = await orderRes.json()

      if (!orderRes.ok || !orderData?.id) {
        throw new ValidationError(orderData?.detail || "Failed to create Paymob order")
      }

      const orderId = orderData.id

      // 3) Generate payment key
      const integrationId =
        payment_method === "wallet"
          ? Number(PAYMOB_WALLET_INTEGRATION_ID)
          : Number(PAYMOB_INTEGRATION_ID)

      const paymentKeyRes = await fetch("https://accept.paymob.com/api/acceptance/payment_keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          auth_token: authToken,
          amount_cents: Math.round(amount * 100),
          expiration: 3600,
          order_id: orderId,
          billing_data: {
            first_name: "Patient",
            last_name: "User",
            email: "patient@example.com",
            phone_number: payment_method === "wallet" ? wallet_number : "01000000000",
            country: "EG",
            city: "Cairo",
            street: "NA",
            building: "NA",
            floor: "NA",
            apartment: "NA",
          },
          currency: "EGP",
          integration_id: integrationId,
        }),
      })

      const paymentKeyData = await paymentKeyRes.json()

      if (!paymentKeyRes.ok || !paymentKeyData?.token) {
        throw new ValidationError(paymentKeyData?.detail || "Failed to generate payment token")
      }

      const paymentToken = paymentKeyData.token

      let payment_url: string

      if (payment_method === "wallet") {
        const walletRes = await fetch("https://accept.paymob.com/api/acceptance/payments/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: {
              identifier: wallet_number,
              subtype: "WALLET",
            },
            payment_token: paymentToken,
          }),
        })

        const walletData = await walletRes.json()

        if (!walletRes.ok || !walletData?.redirect_url) {
          throw new ValidationError(
            JSON.stringify({
              status: walletRes.status,
              wallet_response: walletData,
            })
          )
        }

        payment_url = walletData.redirect_url
      } else {
        payment_url = `https://accept.paymob.com/api/acceptance/iframes/${PAYMOB_IFRAME_ID}?payment_token=${paymentToken}`
      }

      const { data: payment, error: paymentError } = await supabase
        .from("payments")
        .insert({
          bill_id: bill.id,
          provider: "paymob",
          status: "initiated",
          amount,
          currency: "EGP",
          provider_order_id: String(orderId),
          payment_url,
          payment_method_type: payment_method,
          idempotency_key,
          raw_payload: {
            auth: authData,
            order: orderData,
            payment_key: paymentKeyData,
          },
        })
        .select()
        .single()

      if (paymentError) throw paymentError

      return created({
        payment: serializePayment(payment),
        provider_order_id: String(orderId),
        payment_url,
      })
    }

    // POST /payments/webhook
    if (req.method === "POST" && id === "webhook") {
      const supabase = createAdminClient()

      let payload
      try {
        payload = await req.json()
      } catch {
        throw new ValidationError("Invalid webhook payload")
      }

      const obj = payload?.obj || payload?.data || payload
      const success = obj?.success === true
      const orderId = obj?.order?.id
      const transactionId = String(obj?.id ?? "")
      const amountCents = Number(obj?.amount_cents ?? 0)

      if (!orderId) {
        throw new ValidationError("Missing order ID in webhook payload")
      }

      const { data: payment, error: paymentError } = await supabase
        .from("payments")
        .select("id, bill_id")
        .eq("provider_order_id", String(orderId))
        .maybeSingle()

      if (paymentError) throw paymentError
      if (!payment) {
        return ok({ received: true, ignored: true })
      }

      const { data: bill, error: billError } = await supabase
        .from("bills")
        .select("id, patient_id, appointment_id")
        .eq("id", payment.bill_id)
        .maybeSingle()

      if (billError) throw billError

      const profile = bill ? await getPatientProfile(supabase, bill.patient_id) : null

      if (success) {
        const { error: updatePaymentError } = await supabase
          .from("payments")
          .update({
            status: "captured",
            provider_transaction_id: transactionId,
            updated_at: new Date().toISOString(),
            raw_payload: payload,
          })
          .eq("id", payment.id)

        if (updatePaymentError) throw updatePaymentError

        const { error: billUpdateError } = await supabase
          .from("bills")
          .update({
            paid_amount: amountCents / 100,
            status: "paid",
          })
          .eq("id", payment.bill_id)

        if (billUpdateError) throw billUpdateError

        if (bill?.appointment_id) {
          await supabase
            .from("appointments")
            .update({
              status: "approved",
              approved_at: new Date().toISOString(),
            })
            .eq("id", bill.appointment_id)
            .eq("status", "pending")
        }

        if (profile) {
          await sendNotification({
            recipient_id: profile.id,
            type: "payment_status_changed",
            title: "Payment Successful ",
            body: `Your payment of ${amountCents / 100} EGP has been received successfully.`,
            entity_type: "payment",
            entity_id: payment.id,
            send_email: true,
            email_address: profile.email,
          })
        }
      } else {
        const { error: updatePaymentError } = await supabase
          .from("payments")
          .update({
            status: "failed",
            updated_at: new Date().toISOString(),
            raw_payload: payload,
          })
          .eq("id", payment.id)

        if (updatePaymentError) throw updatePaymentError

        if (profile) {
          await sendNotification({
            recipient_id: profile.id,
            type: "payment_status_changed",
            title: "Payment Failed",
            body: `Your payment of ${amountCents / 100} EGP could not be processed. Please try again.`,
            entity_type: "payment",
            entity_id: payment.id,
            send_email: true,
            email_address: profile.email,
          })
        }
      }

      return ok({ received: true, hmac_configured: Boolean(PAYMOB_HMAC_SECRET) })
    }

    // GET /payments/webhook
    if (req.method === "GET" && id === "webhook") {
      const supabase = createAdminClient()

      const success = url.searchParams.get("success") === "true"
      const orderId = url.searchParams.get("order")
      const transactionId = url.searchParams.get("id")
      const amountCents = Number(url.searchParams.get("amount_cents") ?? 0)

      if (!orderId) {
        throw new ValidationError("Missing order ID in GET webhook")
      }

      const { data: payment, error: paymentError } = await supabase
        .from("payments")
        .select("id, bill_id")
        .eq("provider_order_id", String(orderId))
        .maybeSingle()

      if (paymentError) throw paymentError
      if (!payment) {
        return ok({ received: true, ignored: true })
      }

      const { data: bill } = await supabase
        .from("bills")
        .select("id, patient_id, appointment_id")
        .eq("id", payment.bill_id)
        .maybeSingle()

      const profile = bill ? await getPatientProfile(supabase, bill.patient_id) : null

      if (success) {
        await supabase
          .from("payments")
          .update({
            status: "captured",
            provider_transaction_id: transactionId,
            updated_at: new Date().toISOString(),
          })
          .eq("id", payment.id)

        await supabase
          .from("bills")
          .update({
            paid_amount: amountCents / 100,
            status: "paid",
          })
          .eq("id", payment.bill_id)

        if (bill?.appointment_id) {
          await supabase
            .from("appointments")
            .update({
              status: "approved",
              approved_at: new Date().toISOString(),
            })
            .eq("id", bill.appointment_id)
            .eq("status", "pending")
        }

        if (profile) {
          await sendNotification({
            recipient_id: profile.id,
            type: "payment_status_changed",
            title: "Payment Successful",
            body: `Your payment of ${amountCents / 100} EGP has been received successfully.`,
            entity_type: "payment",
            entity_id: payment.id,
            send_email: true,
            email_address: profile.email,
          })
        }
      } else {
        await supabase
          .from("payments")
          .update({
            status: "failed",
            updated_at: new Date().toISOString(),
          })
          .eq("id", payment.id)

        if (profile) {
          await sendNotification({
            recipient_id: profile.id,
            type: "payment_status_changed",
            title: "Payment Failed",
            body: `Your payment of ${amountCents / 100} EGP could not be processed. Please try again.`,
            entity_type: "payment",
            entity_id: payment.id,
            send_email: true,
            email_address: profile.email,
          })
        }
      }

      return ok({ received: true, method: "GET" })
    }

    return new Response("Not Found", { status: 404 })
  } catch (error) {
    return handleError(error)
  }
})