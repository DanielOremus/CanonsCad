import type { Request, Response, NextFunction } from "express"
import JWTHelper from "../../utils/jwt.helper.js"
import { ForbiddenError, UnauthorizedError } from "../../errors/app.error.js"
import { type IUserRepository } from "../../interfaces/i.user.repository.js"
import {
  can,
  UserRole,
  UserStatus,
  type PermissionAction,
  type PermissionResource,
} from "@project/shared"
import userRepository from "../../repositories/user.repository.js"
import type { UserEntity } from "../../domain/user.entity.js"

export const authenticate = (
  (userRepository: IUserRepository) =>
  (resource: PermissionResource, action: PermissionAction) =>
  async (req: Request, res: Response, next: NextFunction) => {
    const bearer = req.headers.authorization
    const decoded = JWTHelper.tryGetFromBearer(bearer)
    if (!decoded || !decoded.sub || !decoded.jti) return next(new UnauthorizedError())

    const blacklisted = 

    const user = await userRepository.findById(decoded.sub)
    if (!user) return next(new UnauthorizedError())
    if (!can(user.role, resource, action)) return next(new ForbiddenError())

    res.locals.user = {
      id: user.id,
      role: user.role,
      email: user.email,
    }
    next()
  }
)(userRepository)

function isAccountSatisfactory(
  reqAccount: { mustBeApproved: boolean; emailMustBeConfirmed: boolean },
  user: UserEntity,
) {
  if (
    (reqAccount.mustBeApproved && !isAccountApproved(user)) ||
    (reqAccount.emailMustBeConfirmed && !user.emailConfirmed)
  )
    return false
  return true
}
function isAccountApproved(user: UserEntity) {
  return user.status === UserStatus.APPROVED
}
function isAccountActive(user: UserEntity) {
  return user.emailConfirmed && user.status
}
