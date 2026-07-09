import { Worker, Job } from "bullmq";
import { Redis } from "ioredis";
import sendEmail from "../utils/mailSender.js";
import { ENV } from "../config/env.js";
import logger from "../utils/logger.js";

interface EmailJobData {
  email: string;
  subject: string;
  html: string;
}

const connection = new Redis({
  host: ENV.REDIS_HOST,
  port: ENV.REDIS_PORT,
  maxRetriesPerRequest: null,
});

async function emailWorker(job: Job<EmailJobData>) {
  const { email, subject, html } = job.data;

  const response = await sendEmail(email, subject, html);

  if (!response.success) {
    const attempt = job.attemptsMade + 1;
    logger.error(`[Email] Attempt ${attempt} failed for ${email}. Reason: ${response.error || response.message}`);
    throw new Error(response.error || response.message);
  }

  if (ENV.NODE_ENV === "development") {
    logger.info(`Mail Sent to ${email}`);
  }
}

export default new Worker<EmailJobData>(
  "email-worker",
  emailWorker,
  { connection: connection as any }
);