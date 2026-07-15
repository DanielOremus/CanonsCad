import { UserRole } from "@project/shared"

export type TokenType = keyof TokenPayloads
export type TokenPayloads = {
  access: { role: UserRole; userId: string; familyId: string }
  refresh: { jti: string; userId: string; familyId: string }
}

export type AccessInLocals = {
  familyId: string
}
