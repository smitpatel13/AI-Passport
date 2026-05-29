import assert from "node:assert/strict";
import test from "node:test";
import { redisConnectionFromUrl } from "./redis.js";

test("redisConnectionFromUrl parses local Redis URLs", () => {
  assert.deepEqual(redisConnectionFromUrl("redis://localhost:6379"), {
    db: 0,
    host: "localhost",
    maxRetriesPerRequest: null,
    password: undefined,
    port: 6379,
    tls: undefined,
    username: undefined,
  });
});

test("redisConnectionFromUrl parses authenticated rediss URLs", () => {
  assert.deepEqual(redisConnectionFromUrl("rediss://user:pass@example.com:6380/2"), {
    db: 2,
    host: "example.com",
    maxRetriesPerRequest: null,
    password: "pass",
    port: 6380,
    tls: {},
    username: "user",
  });
});
