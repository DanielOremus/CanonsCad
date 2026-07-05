import type { Request, Response, NextFunction } from "express"
import redisService from "../../infrastructure/redis.service.js"
import { AppError } from "../../errors/app.error.js"
import type { LimiterCategory } from "../../enums/limiter.category.js"

export function limitRate(
  category: LimiterCategory,
  requestsNumber: number,
  timeInterval: number,
) {
  return async function (req: Request, res: Response, next: NextFunction) {
    const userIp = req.ip
    const key = `rate:${category}:${userIp}`
    const dbRequests = await redisService.get(key)
    if (!dbRequests) {
      await redisService.setWithTtl(key, 1, timeInterval)
      return next()
    }
    if (parseInt(dbRequests) < requestsNumber) {
      await redisService.increment(key)
      return next()
    }
    next(new AppError("Rate limit reached, try again later", 429))
  }
}
