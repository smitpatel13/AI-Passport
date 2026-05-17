export const defaultDatabaseUrl = "postgresql://postgres:postgres@localhost:5432/ai_passport";

export function getDatabaseUrl(): string {
  return process.env.DATABASE_URL ?? defaultDatabaseUrl;
}
