export const LimiterCategory = {
  LOGIN: "login",
  REGISTER: "register",
  EMAIL_CONFIRM: "email-confirm",
  EMAIL_CONFIRM_RESEND: "email-confirm-resend",
} as const

export type LimiterCategory =
  (typeof LimiterCategory)[keyof typeof LimiterCategory]
