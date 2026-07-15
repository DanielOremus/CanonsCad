import type { RedisArgument, RedisClientType } from "redis"
import { redisClient } from "../lib/redis.js"
import { appConfig } from "../config/app.js"
import { randomUUID } from "node:crypto"

type RedisValue = RedisArgument | number
type RedisStoredRT = {
  familyId: string
  used: boolean
  userId: string
}
//AT - access token
//RT - refresh token

class RedisServiceClass {
  //refresh-token:{jti} - {userId, used, familyId}
  private refreshTokenKey(jti: string) {
    return `refresh-token:${jti}`
  }
  //user-families:{userId} - familyId[]
  private userFamiliesKey(userId: string) {
    return `user-families:${userId}`
  }
  //refresh-family:{familyId} - jti
  private refreshFamilyKey(familyId: string) {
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
  async decrement(key: RedisArgument, delta: number = 1) {
    return await this.client.decrBy(key, delta)
  }
  async delete(key: RedisArgument | RedisArgument[]) {
    return await this.client.unlink(key)
  }
  //!!Не чіпати, тут все ок
  async storeRT(userId: string, familyId?: string) {
    if (!familyId) familyId = randomUUID()

    const jti = randomUUID()
    await Promise.all([
      this.client.setEx(
        this.refreshTokenKey(jti),
        appConfig.tokens.refresh.expire,
        JSON.stringify({
          used: false,
          familyId,
          userId,
        }),
      ),
      //Updating family ttl and token jti
      this.client.setEx(this.refreshFamilyKey(familyId), appConfig.tokens.refresh.expire, jti),
      this.client.zAdd(this.userFamiliesKey(userId), {
        value: familyId,
        score: Date.now() + appConfig.tokens.refresh.expire * 1000,
      }),
    ])
    return { jti, familyId }
  }
  //!!Не чіпати, тут все ок
  async revokeRT(jti: string) {
    const value = await this.client.get(this.refreshTokenKey(jti))
    if (value) {
      const payload = JSON.parse(value) as RedisStoredRT
      payload.used = true
      await this.client.set(this.refreshTokenKey(jti), JSON.stringify(payload), {
        expiration: { type: "KEEPTTL" },
      })
    }
  }
  async getRT(jti: string) {
    const value = await this.client.get(this.refreshTokenKey(jti))
    if (!value) return null
    return JSON.parse(value) as RedisStoredRT
  }
  async hasRT(searchJti: string) {
    return !!(await this.client.exists(this.refreshTokenKey(searchJti)))
  }
  async getRefreshFamily(familyId: string) {
    return await this.client.get(this.refreshFamilyKey(familyId))
  }
  //!!Не чіпати, тут все ок
  async revokeFamily(userId: string, familyId: string) {
    const [_, jti] = await Promise.all([
      //remove expired families
      this.client.zRemRangeByScore(this.userFamiliesKey(userId), -Infinity, Date.now()),
      //-----------
      this.client.getDel(this.refreshFamilyKey(familyId)),
      this.client.zRem(this.userFamiliesKey(userId), familyId),
    ])
    if (jti) await this.client.unlink(this.refreshTokenKey(jti))
  }
  //!!Не чіпати, тут все ок
  async revokeUserFamilies(userId: string) {
    const userFamiliesKey = this.userFamiliesKey(userId)
    const familyIds = await this.client.zRangeByScore(userFamiliesKey, Date.now(), Infinity)
    const familyKeys = familyIds.map((familyId) => this.refreshFamilyKey(familyId))
    const jtis = await this.client.mGet(familyKeys)
    const jtiKeys = jtis.map((jti) => this.refreshTokenKey(jti!))
    await Promise.all([
      this.client.unlink([...familyKeys, ...jtiKeys]),
      this.client.unlink(userFamiliesKey),
    ])
  }
  async setWithTtl(key: RedisArgument, value: RedisArgument, seconds: number) {
    return await this.client.setEx(key, seconds, value)
  }
}

const redisService = new RedisServiceClass(redisClient)
export default redisService
export type RedisService = typeof redisService
