import { Worker, Job } from "bullmq";
import { Redis } from "ioredis";
import sendEmail from "../utils/mailSender.js";
import { ENV } from "../config/env.js";
import logger from "../utils/logger.js";

interface BulkEmailJobData {
  email: string;
  subject: string;
  html: string;
}

const connection = new Redis({
  host: ENV.REDIS_HOST,
  port: ENV.REDIS_PORT,
  maxRetriesPerRequest: null,
});

async function bulkEmailWorker(job: Job<BulkEmailJobData>) {
  const { email, subject, html } = job.data;

  const response = await sendEmail(email, subject, html);

  if (!response.success) {
    const attempt = job.attemptsMade + 1;
    logger.error(
      `[BulkEmail] Attempt ${attempt} failed for ${email}. Reason: ${response.error || response.message}`
    );
    throw new Error(response.error || response.message);
  }

  if (ENV.NODE_ENV === "development") {
    logger.info(`[BulkEmail] Mail sent to ${email}`);
  }
}

export default new Worker<BulkEmailJobData>(
  "bulk-email-worker",
  bulkEmailWorker,
  {
    connection: connection as any,
    // Process up to 10 emails concurrently to avoid SMTP flooding
    concurrency: 10,
  }
);