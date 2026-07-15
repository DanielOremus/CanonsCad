import type { UserEntity } from "../domain/user.entity.js"

export type UserCreateInput = Pick<UserEntity, "name" | "email" | "passwordHash">
export type UserUpdateInput = Partial<
  Pick<UserEntity, "name" | "email" | "role" | "status" | "passwordHash" | "emailConfirmed">
>

export type UserInLocals = Pick<UserEntity, "id" | "role" | "email">
