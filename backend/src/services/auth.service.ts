import type { IUserRepository } from "../interfaces/i.user.repository.js"
import userRepository from "../repositories/user.repository.js"
import {
  type UserRegisterDTO,
  type UserLoginDTO,
  type UserConfirmEmailDTO,
  ErrorCode,
  UserRole,
} from "@project/shared"
import type { AuthResponseDTO } from "../types/service.response.dto.js"
import UserMapper from "../mappers/user.mapper.js"
import { comparePassword, hashPassword } from "../utils/hash.js"
import JWTHelper from "../utils/jwt.helper.js"
import {
  AppError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../errors/app.error.js"
import type { UserCreateInput, UserInLocals } from "../types/user.js"
import type { UserEntity } from "../domain/user.entity.js"
import type { IEmailConfirmationRepository } from "../interfaces/i.email.confirmation.repository.js"
import emailConfirmationRepository from "../repositories/email.confirmation.repository.js"
import { appConfig } from "../config/app.js"
import prettifyTime from "../utils/prettify.time.js"
import { randomInt } from "node:crypto"
import backgroundWorker from "../infrastructure/background.worker.js"
import redisService, { type RedisService } from "../infrastructure/redis.service.js"
import type { IBackgroundWorker } from "../interfaces/i.background.worker.js"

class AuthService {
  constructor(
    private userRepository: IUserRepository,
    private redisService: RedisService,
    private emailConfirmationRepository: IEmailConfirmationRepository,
    private backgroundWorker: IBackgroundWorker,
  ) {}
  async register(userData: UserRegisterDTO): Promise<AuthResponseDTO> {
    const exists = await this.userRepository.findByEmail(userData.email)
    if (exists) {
      throw new AppError("User with this email already exists", 409, ErrorCode.ALREADY_EXISTS)
    }
    const hashedPassword = await hashPassword(userData.password)
    const createInput: UserCreateInput = {
      email: userData.email,
      name: userData.name,
      passwordHash: hashedPassword,
    }
    const { user, refreshJti, tokenFamilyId, emailConfirmCode } =
      await this.userRepository.transaction(async (tx) => {
        const user = await this.userRepository.create(createInput, tx)
        console.log(user)
        const code = randomInt(100000, 999999).toString()

        const [{ jti, familyId }] = await Promise.all([
          this.redisService.storeRT(user.id),
          this.emailConfirmationRepository.create(
            {
              code,
              email: user.email,
              expiresAt: new Date(Date.now() + appConfig.email.confirmExpire),
            },
            tx,
          ),
        ])
        return {
          emailConfirmCode: code,
          user,
          refreshJti: jti,
          tokenFamilyId: familyId,
        }
      })
    await this.backgroundWorker.addEmailJob("emailConfirm", {
      target: user.email,
      userName: user.name,
      expiresIn: prettifyTime(appConfig.email.confirmExpire),
      code: emailConfirmCode,
    })
    const { access, refresh } = JWTHelper.generateTokens({
      role: user.role,
      familyId: tokenFamilyId,
      userId: user.id,
      jti: refreshJti,
    })

    return {
      user: UserMapper.toPublicDto(user),
      access,
      refresh,
    }
  }
  async login(userData: UserLoginDTO): Promise<AuthResponseDTO> {
    const user = await this.userRepository.findByEmail(userData.email)
    if (!user) throw new UnauthorizedError("Invalid credentials")
    const isPasswordCorrect = await comparePassword(userData.password, user.passwordHash)
    if (!isPasswordCorrect) throw new UnauthorizedError("Invalid credentials")
    const { familyId, jti } = await this.redisService.storeRT(user.id)
    // const dbToken = await this.refreshTokenRepository.create({
    //   sub: user.id,
    //   expiresAt: new Date(Date.now() + appConfig.tokens.refresh.expire * 1000),
    // })
    const { access, refresh } = JWTHelper.generateTokens({
      role: user.role,
      familyId: familyId,
      jti,
      userId: user.id,
    })

    return { user: UserMapper.toPublicDto(user), access, refresh }
  }
  async logout(userId: string, familyId: string) {
    await this.redisService.revokeFamily(userId, familyId)
  }
  //!!Не чіпати, тут все ок
  async refresh(rawToken: string): Promise<AuthResponseDTO> {
    const decodedRT = JWTHelper.tryVerify("refresh", rawToken)
    if (!decodedRT) throw new UnauthorizedError()

    //Refresh reuse detection
    const redisRT = await this.redisService.getRT(decodedRT.jti)
    if (!redisRT) throw new UnauthorizedError()
    //Перевірка на сім'ю
    const familyJti = await this.redisService.getRefreshFamily(redisRT.familyId)
    if (!familyJti || familyJti !== decodedRT.jti) throw new UnauthorizedError()

    //F*ck that hacker and say hello to his/her mo...
    if (redisRT.used) {
      //Викуси падло
      await this.redisService.revokeUserFamilies(redisRT.userId)
      throw new UnauthorizedError()
    }

    const user = await this.userRepository.findById(redisRT.userId)
    if (!user) throw new NotFoundError("User")

    await this.redisService.revokeRT(decodedRT.jti)
    const { jti, familyId } = await this.redisService.storeRT(user.id, redisRT.familyId)

    const { access, refresh } = JWTHelper.generateTokens({
      jti,
      userId: redisRT.userId,
      familyId,
      role: user.role,
    })

    return { access, refresh, user: UserMapper.toPublicDto(user) }
  }
  async confirmEmail(userData: UserInLocals, dto: UserConfirmEmailDTO): Promise<void> {
    const exists = await this.emailConfirmationRepository.findByEmail(userData.email)
    if (!exists) throw new NotFoundError("Confirmation")

    if (exists.expiresAt.getTime() <= new Date().getTime()) {
      await this.emailConfirmationRepository.deleteByEmail(exists.email)
      throw new AppError("Code expired", 410, ErrorCode.CODE_EXPIRED)
    }
    if (exists.code !== dto.code) {
      if (exists.attempts >= 2) {
        await this.emailConfirmationRepository.deleteByEmail(exists.email)
        throw new AppError("Out of attempts", 403, ErrorCode.TOO_MANY_ATTEMPTS)
      }
      await this.emailConfirmationRepository.incrementAttempt(exists.email)
      throw new ValidationError([], "Code does not match")
    }
    await this.userRepository.transaction(async (tx) => {
      await this.emailConfirmationRepository.deleteByEmail(exists.email, tx)
      await this.userRepository.update(userData.id, { emailConfirmed: true }, tx)
    })
  }
}

export default new AuthService(
  userRepository,
  redisService,
  emailConfirmationRepository,
  backgroundWorker,
)
