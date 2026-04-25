import { createAdminClient } from "./supabase.ts"

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!
const FROM_EMAIL = Deno.env.get("NOTIFICATION_FROM_EMAIL") || "onboarding@resend.dev"
const APP_NAME = Deno.env.get("APP_NAME") || "Hospital System"

export type NotificationType =
  | "appointment_requested"
  | "appointment_approved"
  | "appointment_rejected"
  | "appointment_canceled"
  | "appointment_reminder"
  | "medical_record_created"
  | "prescription_created"
  | "bill_created"
  | "payment_status_changed"
  | "general"

export interface SendNotificationOptions {
  recipient_id: string
  type: NotificationType
  title: string
  body: string
  entity_type?: string
  entity_id?: string
  send_email?: boolean
  email_address?: string
}

export async function sendNotification(options: SendNotificationOptions): Promise<void> {
  const supabase = createAdminClient()

  const {
    recipient_id,
    type,
    title,
    body,
    entity_type,
    entity_id,
    send_email = true,
    email_address,
  } = options

  // 1) Insert in-app notification → Supabase Realtime 
  const { error: insertError } = await supabase
    .from("notifications")
    .insert({
      recipient_id,
      type,
      title,
      body,
      entity_type: entity_type ?? null,
      entity_id: entity_id ?? null,
    })

  if (insertError) {
    console.error("[Notification] Failed to insert:", insertError)
  }

  // 2) Send email via Resend
  if (send_email && email_address && RESEND_API_KEY) {
    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [Deno.env.get("TEST_EMAIL_OVERRIDE") || email_address],
        subject: `${APP_NAME} - ${title}`,
        html: buildEmailHtml(title, body, APP_NAME),
      }),
    })

    if (!emailRes.ok) {
      const emailErr = await emailRes.json()
      console.error("[Notification] Failed to send email:", emailErr)
    }
  }
}

function buildEmailHtml(title: string, body: string, appName: string): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8"/>
        <style>
          body { font-family: Arial, sans-serif; background: #f4f4f4; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 40px auto; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
          .header { background: #1a73e8; padding: 24px 32px; }
          .header h1 { color: #fff; margin: 0; font-size: 20px; }
          .content { padding: 32px; }
          .content h2 { color: #1a1a1a; font-size: 18px; margin-top: 0; }
          .content p { color: #444; line-height: 1.6; }
          .footer { background: #f9f9f9; padding: 16px 32px; text-align: center; }
          .footer p { color: #999; font-size: 12px; margin: 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>${appName}</h1>
          </div>
          <div class="content">
            <h2>${title}</h2>
            <p>${body}</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} ${appName}. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  `
}