import { UserRole } from "@project/shared"

export type TokenType = keyof TokenPayloads
export type TokenPayloads = {
  access: { role: UserRole; sub: string; familyId: string }
  refresh: { jti: string; sub: string; familyId: string }
}
