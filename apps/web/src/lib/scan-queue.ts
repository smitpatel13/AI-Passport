import { loadEnv } from "@ai-passport/config";
import { scanJobName, scanQueueName, type ScanJobData } from "@ai-passport/core";
import { Queue, type JobsOptions, type QueueOptions } from "bullmq";

function redisConnectionFromUrl(redisUrl: string): QueueOptions["connection"] {
  const url = new URL(redisUrl);
  const db = url.pathname.replace("/", "");

  return {
    db: db.length > 0 ? Number(db) : 0,
    host: url.hostname,
    password: url.password.length > 0 ? decodeURIComponent(url.password) : undefined,
    port: url.port.length > 0 ? Number(url.port) : 6379,
    tls: url.protocol === "rediss:" ? {} : undefined,
    username: url.username.length > 0 ? decodeURIComponent(url.username) : undefined,
  };
}

export async function enqueueScanJob(data: ScanJobData) {
  const env = loadEnv();
  const queue = new Queue<ScanJobData>(scanQueueName, {
    connection: redisConnectionFromUrl(env.REDIS_URL),
  });

  try {
    const options: JobsOptions = {
      attempts: 3,
      backoff: {
        delay: 5_000,
        type: "exponential",
      },
      removeOnComplete: {
        age: 24 * 60 * 60,
        count: 100,
      },
      removeOnFail: {
        age: 7 * 24 * 60 * 60,
        count: 250,
      },
    };

    if (data.scanId) {
      options.jobId = data.scanId;
    }

    return await queue.add(scanJobName, data, options);
  } finally {
    await queue.close();
  }
}
