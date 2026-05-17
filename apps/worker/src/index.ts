import { loadEnv } from "@ai-passport/config";
import { createHealthCheck } from "@ai-passport/core";

const env = loadEnv();
const health = createHealthCheck("ai-passport-worker");

console.log(`${health.name} started`, {
  checkedAt: health.checkedAt,
  redisUrl: env.REDIS_URL,
  status: health.status,
});

export { health };

