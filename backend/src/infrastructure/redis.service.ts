import type { RedisArgument, RedisClientType } from "redis"
import { redisClient } from "../lib/redis.js"

type RedisValue = RedisArgument | number

class RedisService {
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
  /*
  @param ttl - The expiration time in seconds
  */
  async setWithTtl(key: RedisArgument, value: RedisValue, ttl: number) {
    const toReturn = await this.client.set(key, value)
    await this.client.expire(key, ttl)
    return toReturn
  }
}

export default new RedisService(redisClient)
