import type { IUserRepository } from "../interfaces/i.user.repository.js"
import userRepository from "../repositories/user.repository.js"
import {
  type UserRegisterDTO,
  type UserLoginDTO,
  type UserConfirmEmailDTO,
  ErrorCode,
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
import type { UserCreateInput } from "../types/user.js"
import type { UserEntity } from "../domain/user.entity.js"
import type { IEmailConfirmationRepository } from "../interfaces/i.email.confirmation.repository.js"
import emailConfirmationRepository from "../repositories/email.confirmation.repository.js"
import { appConfig } from "../config/app.js"
import prettifyTime from "../utils/prettify.time.js"
import { randomInt, randomUUID } from "node:crypto"
import backgroundWorker from "../infrastructure/background.worker.js"
import redisService, {
  type RedisService,
} from "../infrastructure/redis.service.js"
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
      throw new AppError(
        "User with this email already exists",
        409,
        ErrorCode.ALREADY_EXISTS,
      )
    }
    const hashedPassword = await hashPassword(userData.password)
    const createInput: UserCreateInput = {
      email: userData.email,
      name: userData.name,
      passwordHash: hashedPassword,
    }
    const { user, refreshJti, emailConfirmCode } =
      await this.userRepository.transaction<{
        user: UserEntity
        refreshJti: string
        emailConfirmCode: string
      }>(async (tx) => {
        const user = await this.userRepository.create(createInput, tx)
        console.log(user)
        const code = randomInt(100000, 999999).toString()

        const [refreshJti] = await Promise.all([
          this.redisService.addToken(`user:${user.id}:tokens`),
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
          refreshJti,
        }
      })
    await this.backgroundWorker.addEmailJob("emailConfirm", {
      target: user.email,
      userName: user.name,
      expiresIn: prettifyTime(appConfig.email.confirmExpire),
      code: emailConfirmCode,
    })
    //TODO: check if expiration time needs to be added to refresh token, despite of being in redis
    const { access, refresh } = JWTHelper.generateTokens({
      role: user.role,
      familyId: randomUUID(),
      sub: user.id,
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
    const isPasswordCorrect = await comparePassword(
      userData.password,
      user.passwordHash,
    )
    if (!isPasswordCorrect) throw new UnauthorizedError("Invalid credentials")
    const refreshJti = await this.redisService.addToken(user.id)
    const familyId = randomUUID()
    // const dbToken = await this.refreshTokenRepository.create({
    //   sub: user.id,
    //   expiresAt: new Date(Date.now() + appConfig.tokens.refresh.expire * 1000),
    // })
    const { access, refresh } = JWTHelper.generateTokens({
      role: user.role,
      familyId: familyId,
      sub: user.id,
      jti: refreshJti,
    })

    return { user: UserMapper.toPublicDto(user), access, refresh }
  }
  async logout(userId: string) {}
  async refresh(rawToken: string): Promise<AuthResponseDTO> {
    const decoded = JWTHelper.tryVerify("refresh", rawToken)
    if (!decoded) throw new UnauthorizedError()
    //Refresh reuse detection
    const tokenExists = await this.redisService.hasToken(
      decoded.sub,
      decoded.jti,
    )
    if (!tokenExists) {
      if (decoded.sub) await this.redisService.deleteAllTokens(decoded.sub)
      throw new UnauthorizedError()
    }
    //TODO: fix race condition possibility
    const isExpired = await this.redisService.isTokenExpired(decoded.jti)
    if (isExpired) {
      await this.redisService.deleteToken(decoded.sub, decoded.jti)
      throw new UnauthorizedError()
    }
    const user = await this.userRepository.findById(decoded.sub)
    if (!user) {
      //Clean garbage tokens
      await this.redisService.deleteAllTokens(decoded.sub)
      throw new UnauthorizedError()
    }
    await this.redisService.deleteToken(user.id, decoded.jti)
    const refreshJti = await this.redisService.addToken(user.id)

    const { access, refresh } = JWTHelper.generateTokens({
      jti: refreshJti,
      sub: user.id,
    })

    return { access, refresh, user: UserMapper.toPublicDto(user) }
  }
  async confirmEmail(
    userData: { id: string; email: string },
    dto: UserConfirmEmailDTO,
  ): Promise<void> {
    const exists = await this.emailConfirmationRepository.findByEmail(
      userData.email,
    )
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
    await this.userRepository.transaction<void>(async (tx) => {
      await this.emailConfirmationRepository.deleteByEmail(exists.email, tx)
      await this.userRepository.update(
        userData.id,
        { emailConfirmed: true },
        tx,
      )
    })
    console.log(111)
  }
}

export default new AuthService(
  userRepository,
  redisService,
  emailConfirmationRepository,
  backgroundWorker,
)
