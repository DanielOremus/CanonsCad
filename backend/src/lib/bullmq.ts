import { Job, Queue, Worker, createNodeRedisClient } from "bullmq"
import { redisClient } from "./redis.js"
import emailSender, {
  type NotificationPayloads,
  type NotificationType,
} from "../utils/email.sender.js"
import { Logger } from "../utils/logger.js"

const connection = createNodeRedisClient(redisClient)

const emailQueue = new Queue("email-queue", {
  connection: connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 1000,
    },
  },
})

const emailWorker = new Worker(
  emailQueue.name,
  async (
    job: Job<NotificationPayloads[NotificationType], void, NotificationType>,
  ) => {
    console.log("Recieved work")

    await emailSender.sendNotification(job.name, job.data)
  },
  {
    connection: connection.duplicate(),
    concurrency: 10,
    autorun: false,
  },
)

emailWorker.on("error", (err) => {
  Logger.error("Error occurred when processed job", err)
})
emailWorker.on("failed", (job, err) => {
  Logger.error("Failed to process job " + job?.name, err)
})
emailWorker.on("completed", (job: Job) => {
  Logger.info(job.name + "completed")
})

export { emailQueue }

export function startWorkers() {
  emailWorker.run()
}
