import type { RedisArgument, RedisClientType } from "redis"
import { redisClient } from "../lib/redis.js"
import { appConfig } from "../config/app.js"
import { randomUUID } from "node:crypto"

type RedisValue = RedisArgument | number

class RedisServiceClass {
  private tokenKeyTemplate: string = "user:{0}:tokens"
  private getTokenKey(userId: string) {
    return this.tokenKeyTemplate.replace("{0}", userId)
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
  async addToken(userId: string) {
    const jti = randomUUID()
    await Promise.all([
      this.client.sAdd(this.getTokenKey(userId), jti),
      this.client.setEx(`token:${jti}`, appConfig.tokens.refresh.expire, "1"),
    ])
    return jti
  }
  async hasToken(userId: string, searchJti: string) {
    return !!(await this.client.sIsMember(this.getTokenKey(userId), searchJti))
  }
  async isTokenExpired(jti: string) {
    const v = await this.client.get(`token:${jti}`)
    return v === null
  }
  async deleteAllTokens(userId: string) {
    const tokens = await this.client.sMembers(this.getTokenKey(userId))
    await Promise.all([
      ...tokens.map((t: string) => this.client.del(`token:${t}`)),
      this.client.del(this.getTokenKey(userId)),
    ])
  }
  async deleteToken(userId: string, jti: string) {
    await Promise.all([
      this.client.del(`token:${jti}`),
      this.client.sRem(this.getTokenKey(userId), jti),
    ])
  }
  async setWithTtl(key: RedisArgument, value: RedisArgument, seconds: number) {
    return await this.client.setEx(key, seconds, value)
  }
}

const redisService = new RedisServiceClass(redisClient)
export default redisService
export type RedisService = typeof redisService
