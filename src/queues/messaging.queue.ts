import { Queue } from "bullmq";
import { ENV } from "../config/env.js";

const connection = {
    host: ENV.REDIS_HOST,
    port: ENV.REDIS_PORT
}

export const emailQueue = new Queue("email-worker", { 
    connection,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: "exponential",
            delay: 2000, // Wait 2s, then 4s, then 8s
        },
        removeOnComplete: true,
        removeOnFail: false,
    }
});

export const bulkEmailQueue = new Queue("bulk-email-worker", { 
    connection,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: "exponential",
            delay: 2000,
        },
        removeOnComplete: true,
        removeOnFail: false,
    }
});
