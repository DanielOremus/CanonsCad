import { Router } from "express"
import { catchAsync } from "../middlewares/error.handler.js"
import { validateBody } from "../middlewares/validator.js"
import {
  confirmEmailSchema,
  loginSchema,
  registerSchema,
  UserRole,
} from "@project/shared"
import authController from "../controllers/authController.js"
import { authGuard } from "../middlewares/auth.guard.js"
import { limitRate } from "../middlewares/rate.limiter.js"
import { LimiterCategory } from "../../enums/limiter.category.js"
const router = Router()

router.post(
  "/register",
  limitRate(LimiterCategory.REGISTER, 2, 60),
  validateBody(registerSchema),
  catchAsync(authController.register),
)
router.post(
  "/login",
  limitRate(LimiterCategory.LOGIN, 5, 60),
  validateBody(loginSchema),
  catchAsync(authController.login),
)
router.post(
  "/confirm-email",
  limitRate(LimiterCategory.EMAIL_CONFIRM, 5, 60),
  authGuard("priority", UserRole.REGISTERED, {
    mustBeApproved: false,
    emailMustBeConfirmed: false,
  }),
  validateBody(confirmEmailSchema),
  catchAsync(authController.confirmEmail),
)
router.post("/refresh", catchAsync(authController.refresh))

export default router
