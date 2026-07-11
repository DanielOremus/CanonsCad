import type { RedisArgument, RedisClientType } from "redis"
import { redisClient } from "../lib/redis.js"
import { appConfig } from "../config/app.js"
import { randomUUID } from "node:crypto"

type RedisValue = RedisArgument | number
type TokenType = "access" | "refresh"

//AT - access token
//RT - refresh token

class RedisServiceClass {
  public userTokensKey(type: TokenType, userId: string) {
    return `user:${userId}:${type}-tokens`
  }
  public refreshTokenKey(jti: string) {
    return `$refresh-token:${jti}`
  }
  public refreshFamilyKey(familyId: string) {
    return `refresh-family:${familyId}`
  }
  constructor(private client: RedisClientType) {}
  async get(key: RedisArgument) {
    return await this.client.get(key)
  }
  async set(key: RedisArgument, value: RedisValue) {
    return await this.client.set(key, value)
  }
  async increment(key: RedisArgument, delta: number = 1) {
    return await this.client.incrBy(key, delta)
  }
  async decrement(key: RedisArgument, delta: number = -1) {
    return await this.client.decrBy(key, delta)
  }
  async delete(key: RedisArgument | RedisArgument[]) {
    return await this.client.del(key)
  }
  // async createSet<T extends [string, string][] | string[] | [string, string]>(
  //   key: RedisArgument,
  //   values: T,
  // ) {
  //   return await this.client.hSet(key, values)
  // }
  async setTtl(key: RedisArgument, seconds: number) {
    await this.client.expire(key, seconds)
  }
  // async setTtlOnSetFields(key: RedisArgument, fields: string[] | string, seconds: number) {
  //   return await this.client.hExpire(key, fields, seconds)
  // }
  async storeRT(userId: string, familyId?: string) {
    if (!familyId) {
      // const exists = await this.client.get(this.refreshFamilyKey(familyId))
      // if (!exists) familyId = randomUUID()
      familyId = randomUUID()
    }
    const jti = randomUUID()
    await Promise.all([
      this.client.setEx(
        this.refreshTokenKey(jti),
        appConfig.tokens.refresh.expire,
        JSON.stringify({ userId, jti, familyId }),
      ),
      this.client.setEx(
        this.refreshFamilyKey(familyId),
        appConfig.tokens.refresh.expire,
        jti,
      ),
    ])
    return { jti, familyId }
  }
  async getRT(jti: string) {
    const value = await this.client.get(this.refreshTokenKey(jti))
    if (!value) return null
    return JSON.parse(value)
  }
  async hasRT(userId: string, searchJti: string) {
    return !!(await this.client.sIsMember(
      this.getUserTokensKey(userId),
      searchJti,
    ))
  }
  async isRTExpired(jti: string) {
    const v = await this.client.get(this.getRTKey(jti))
    return v === null
  }
  async revokeAllRTs(userId: string) {
    const tokensKey = this.userTokensKey("refresh", userId)
    const tokens = await this.client.sMembers(tokensKey)
    await Promise.all([
      ...tokens.map((jti: string) =>
        this.client.del(this.tokenKey("refresh", jti)),
      ),
      this.client.del(this.getUserTokensKey(userId)),
    ])
  }
  async revokeAllTokens(userId: string) {
    const accessesKey = this.userTokensKey("access", userId)
    const refreshesKey = this.userTokensKey("refresh", userId)

    const [aTokens, rTokens] = await Promise.all([
      this.client.sMembers(accessesKey),
      this.client.sMembers(refreshesKey),
    ])

    await Promise.all([aTokens.map((jti: string) => this.client.del(this))])
  }
  async deleteRefreshToken(userId: string, jti: string) {
    await Promise.all([
      this.client.del(`token:${jti}`),
      this.client.sRem(this.getUserTokensKey(userId), jti),
    ])
  }
  async setWithTtl(key: RedisArgument, value: RedisArgument, seconds: number) {
    return await this.client.setEx(key, seconds, value)
  }
}

const redisService = new RedisServiceClass(redisClient)
export default redisService
export type RedisService = typeof redisService
