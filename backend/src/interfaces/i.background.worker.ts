import type { NotificationPayloads, NotificationType } from "../utils/email.sender.js"

export interface IBackgroundWorker {
  addEmailJob<T extends NotificationType>(type: T, payload: NotificationPayloads[T]): Promise<void>
}
