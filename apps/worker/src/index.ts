import { loadEnv } from "@ai-passport/config";
import { createHealthCheck, scanQueueName } from "@ai-passport/core";
import { Worker } from "bullmq";
import { redisConnectionFromUrl } from "./redis.js";
import { processScanJob } from "./scan-processor.js";

const env = loadEnv();
const health = createHealthCheck("ai-passport-worker");

const worker = new Worker(scanQueueName, processScanJob, {
  connection: redisConnectionFromUrl(env.REDIS_URL),
  concurrency: 2,
});

worker.on("completed", (job, result) => {
  console.log("scan job completed", {
    jobId: job.id,
    result,
  });
});

worker.on("failed", (job, error) => {
  console.error("scan job failed", {
    error: error.message,
    jobId: job?.id,
  });
});

console.log(`${health.name} started`, {
  checkedAt: health.checkedAt,
  queueName: scanQueueName,
  redisUrl: env.REDIS_URL,
  status: health.status,
});

export { health, worker };
