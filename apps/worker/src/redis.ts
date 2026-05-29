import type { WorkerOptions } from "bullmq";

export function redisConnectionFromUrl(redisUrl: string): WorkerOptions["connection"] {
  const url = new URL(redisUrl);
  const db = url.pathname.replace("/", "");

  return {
    db: db.length > 0 ? Number(db) : 0,
    host: url.hostname,
    maxRetriesPerRequest: null,
    password: url.password.length > 0 ? decodeURIComponent(url.password) : undefined,
    port: url.port.length > 0 ? Number(url.port) : 6379,
    tls: url.protocol === "rediss:" ? {} : undefined,
    username: url.username.length > 0 ? decodeURIComponent(url.username) : undefined,
  };
}
