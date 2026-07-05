import type { RedisArgument, RedisClientType } from "redis"
import { redisClient } from "../lib/redis.js"
import { appConfig } from "../config/app.js"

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
  /** 
  
  * @param {number} expiresAt - The number of seconds since January 1, 1970 
  
  **/
  // async createUserTokensSet(userId: string, jti: string, expiresAt: number) {
  //   await this.client.(
  //     this.getTokenKey(userId),
  //     { jti: jti },
  //     { expiration: { type: "EXAT", value: expiresAt } },
  //   )
  // }
  /** 
  
  * @param {number} expiresAt - The number of seconds since January 1, 1970 
  
  **/
  async addUserToken(userId: string, jti: string) {
    await this.client.sAdd(this.getTokenKey(userId), jti)
    await this.client.setEx(`token:${jti}`, appConfig.tokens.refresh.expire, "1")
  }
  async setWithTtl(key: RedisArgument, value: RedisArgument, seconds: number) {
    return await this.client.setEx(key, seconds, value)
  }
}

const redisService = new RedisServiceClass(redisClient)
export default redisService
export type RedisService = typeof redisService
