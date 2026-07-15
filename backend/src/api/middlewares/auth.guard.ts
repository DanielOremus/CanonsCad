import type { Request, Response, NextFunction } from "express"
import JWTHelper from "../../utils/jwt.helper.js"
import { ForbiddenError, UnauthorizedError } from "../../errors/app.error.js"
import { type IUserRepository } from "../../interfaces/i.user.repository.js"
import {
  hasPermission,
  UserRole,
  UserStatus,
  type PermissionAction,
  type PermissionResource,
} from "@project/shared"
import userRepository from "../../repositories/user.repository.js"
import type { UserEntity } from "../../domain/user.entity.js"
import redisService, { type RedisService } from "../../infrastructure/redis.service.js"
import type { UserInLocals } from "../../types/user.js"
import type { AccessInLocals } from "../../types/token.js"

export const authorize =
  (resource: PermissionResource, action: PermissionAction) =>
  async (req: Request, res: Response<{}, { user: UserInLocals }>, next: NextFunction) => {
    const allowed = hasPermission(res.locals.user.role, resource, action)
    if (!allowed) return next(new ForbiddenError())
    return next()
  }

export const authenticate = (
  (userRepository: IUserRepository, redisService: RedisService) =>
  async (req: Request, res: Response, next: NextFunction) => {
    const bearer = req.headers.authorization
    const decoded = JWTHelper.tryGetFromBearer(bearer)
    if (!decoded) return next(new UnauthorizedError())
    const familyRevoked = await redisService.getRefreshFamily(decoded.familyId)
    if (!familyRevoked) throw new UnauthorizedError()
    //TODO: покращити функцію щоб при потребі перевіряла активностість акаунта
    const user = await userRepository.findById(decoded.userId)
    if (!user) return next(new UnauthorizedError())

    res.locals.user = {
      id: decoded.userId,
      role: decoded.role,
      email: user.email,
    } satisfies UserInLocals
    res.locals.access = {
      familyId: decoded.familyId,
    } satisfies AccessInLocals
    next()
  }
)(userRepository, redisService)

export function protect(...args: [PermissionResource, PermissionAction]) {
  return args.length > 0 ? [authenticate, authorize(args[0], args[1])] : [authenticate]
}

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

function isAccountActive(user: UserEntity) {
  return user.emailConfirmed && user.status === UserStatus.APPROVED
}
