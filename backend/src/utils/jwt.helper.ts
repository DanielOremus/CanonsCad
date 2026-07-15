import jwt, { type AccessJwtPayload } from "jsonwebtoken"
import { appConfig } from "../config/app.js"
import type { TokenType, TokenPayloads } from "../types/token.js"

declare module "jsonwebtoken" {
  export type RefreshJwtPayload = jwt.JwtPayload & TokenPayloads["refresh"]
  export type AccessJwtPayload = jwt.JwtPayload & TokenPayloads["access"]
}

type CustomJwtPayload<T extends TokenType> = jwt.JwtPayload & TokenPayloads[T]

class JWTHelper {
  static tryGetFromBearer(bearer: string | undefined) {
    if (!bearer || !bearer.startsWith("Bearer ")) return null
    const token = bearer.slice(7)
    try {
      return <jwt.AccessJwtPayload>jwt.verify(token, appConfig.tokens.access.secret)
    } catch (error) {
      return null
    }
  }
  static tryVerify<T extends TokenType>(type: T, token: string): CustomJwtPayload<T> | null {
    try {
      return jwt.verify(token, appConfig.tokens[type].secret) as CustomJwtPayload<T>
    } catch (error) {
      return null
    }
  }
  // static generateRefreshToken(payload: RefreshPayload): string {
  //   const tokenConfig = appConfig.tokens.refresh
  //   const token = jwt.sign(payload, tokenConfig.secret, {
  //     expiresIn: tokenConfig.expire,
  //   })
  //   return token
  // }
  static generateToken<T extends TokenType>(type: T, payload: TokenPayloads[T]) {
    const tokenConfig = appConfig.tokens[type]

    const secret = tokenConfig.secret
    const token = jwt.sign(payload, secret, {
      expiresIn: tokenConfig.expire,
    })
    return token
  }
  // static generateAccessToken(payload: AccessPayload): string {
  //   const tokenConfig = appConfig.tokens.access
  //   const token = jwt.sign(payload, tokenConfig.secret, {
  //     expiresIn: tokenConfig.expire,
  //   })
  //   return token
  // }
  static generateTokens(data: TokenPayloads["access"] & TokenPayloads["refresh"]) {
    const { jti, userId, familyId, role } = data
    const access = JWTHelper.generateToken("access", { role, familyId, userId })
    const refresh = JWTHelper.generateToken("refresh", { jti, familyId, userId })
    return { access, refresh }
  }
}

export default JWTHelper
