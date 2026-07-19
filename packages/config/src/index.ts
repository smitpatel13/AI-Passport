import { z } from "zod";

export const appEnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .url()
    .default("postgresql://postgres:postgres@localhost:5432/ai_passport"),
  CONNECTOR_TOKEN_ENCRYPTION_KEY: z.string().optional(),
  GOOGLE_WORKSPACE_OAUTH_CLIENT_ID: z.string().optional(),
  GOOGLE_WORKSPACE_OAUTH_CLIENT_SECRET: z.string().optional(),
  GOOGLE_WORKSPACE_OAUTH_REDIRECT_URI: z.string().url().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
});

export type AppEnv = z.infer<typeof appEnvSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  return appEnvSchema.parse(source);
}
