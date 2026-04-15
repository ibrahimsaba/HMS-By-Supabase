import { corsHeaders } from "./cors.ts"

export const ok = (data: unknown, status = 200) =>
  Response.json(
    { data },
    { status, headers: corsHeaders }
  )

export const created = (data: unknown) =>
  Response.json(
    { data },
    { status: 201, headers: corsHeaders }
  )

export const noContent = () =>
  new Response(null, {
    status: 204,
    headers: corsHeaders
  })