import type { Prisma } from "@ai-passport/db";

function rawObject(value: Prisma.JsonValue | null): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

export function passportString(value: Prisma.JsonValue | null, key: string): string {
  const candidate = rawObject(value)[key];
  return typeof candidate === "string" ? candidate : "";
}

export function passportBoolean(value: Prisma.JsonValue | null, key: string): boolean {
  return rawObject(value)[key] === true;
}

export function passportStringList(value: Prisma.JsonValue | null, key: string): string[] {
  const candidate = rawObject(value)[key];

  if (!Array.isArray(candidate)) {
    return [];
  }

  return candidate.filter((item): item is string => typeof item === "string");
}

export function passportDateInput(value: Prisma.JsonValue | null, key: string): string {
  const candidate = rawObject(value)[key];
  return typeof candidate === "string" ? candidate : "";
}

export function listToText(items: readonly string[]): string {
  return items.join("\n");
}
