import { type Queue } from "bullmq"
import { emailQueue } from "../lib/bullmq.js"
import { type NotificationPayloads, type NotificationType } from "../utils/email.sender.js"
import type { IBackgroundWorker } from "../interfaces/i.background.worker.js"

class BackgroundWorker implements IBackgroundWorker {
  constructor(private emailQueue: Queue<NotificationPayloads[NotificationType]>) {}
  async addEmailJob<T extends NotificationType>(type: T, payload: NotificationPayloads[T]) {
    await this.emailQueue.add(type, payload)
  }
}

export default new BackgroundWorker(emailQueue)
