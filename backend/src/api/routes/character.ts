import { Router } from "express"
import { catchAsync } from "../middlewares/error.handler.js"
import characterController from "../controllers/characterController.js"
import { validateBody } from "../middlewares/validator.js"
import { characterCreateSchema, characterSearchSchema } from "@project/shared"
import { protect } from "../middlewares/auth.guard.js"

const router = Router()

router.get("/")

router.get("/my", ...protect("character", "read"), catchAsync(characterController.getMy))

router.post(
  "/search",
  ...protect("character", "read"),
  validateBody(characterSearchSchema),
  catchAsync(characterController.search),
)
router.post(
  "/create",
  ...protect("character", "create"),
  validateBody(characterCreateSchema),
  catchAsync(characterController.create),
)

export default router
