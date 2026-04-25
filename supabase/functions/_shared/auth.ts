import { createUserClient } from "./supabase.ts"
import { UnauthorizedError, ForbiddenError } from "./errors.ts"

export type UserRole = 
  "admin" | "doctor" | "nurse" | "receptionist" | "patient"

export const USER_ROLES: UserRole[] = [
  "admin",
  "doctor",
  "nurse",
  "receptionist",
  "patient",
]
export interface AuthUser {
  id: string
  role: UserRole
}


export const requireAuth = async (req: Request): Promise<AuthUser> => {
  const supabase = createUserClient(req)
  
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) throw new UnauthorizedError()

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single()

  if (!profile) throw new UnauthorizedError()

  return { id: user.id, role: profile.role }
}

export const requireRole = (user: AuthUser, roles: UserRole[]) => {
  if (!roles.includes(user.role)) throw new ForbiddenError()
}