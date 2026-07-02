import { type Queue } from "bullmq"
import { emailQueue } from "../lib/bullmq.js"
import {
  type NotificationPayloads,
  type NotificationType,
} from "../utils/email.sender.js"

class BackgroundTasksService {
  constructor(
    private emailQueue: Queue<NotificationPayloads[NotificationType]>,
  ) {}
  async addEmailJob<T extends NotificationType>(
    type: T,
    payload: NotificationPayloads[T],
  ) {
    await this.emailQueue.add(type, payload)
  }
}

const backgroundTaskService = new BackgroundTasksService(emailQueue)
export default backgroundTaskService
export type BackgroundTaskService = typeof backgroundTaskService
