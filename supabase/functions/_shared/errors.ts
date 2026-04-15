import { corsHeaders } from "./cors.ts"

export class AppError extends Error {
  constructor(
    public message: string,
    public status: number = 400
  ) {
    super(message)
  }
}

export class UnauthorizedError extends AppError {
  constructor(msg = "Unauthorized") { super(msg, 401) }
}

export class ForbiddenError extends AppError {
  constructor(msg = "Forbidden") { super(msg, 403) }
}

export class NotFoundError extends AppError {
  constructor(msg = "Not found") { super(msg, 404) }
}

export class ConflictError extends AppError {
  constructor(msg = "Conflict") { super(msg, 409) }
}

export class ValidationError extends AppError {
  constructor(msg: string) { super(msg, 422) }
}

export const handleError = (error: unknown): Response => {
  if (error instanceof AppError) {
    return Response.json(
      { error: error.message },
      { status: error.status, headers: corsHeaders }
    )
  }
  console.error("Unhandled error:", error)
  return Response.json(
    { error: "Internal server error" },
    { status: 500, headers: corsHeaders }
  )
}