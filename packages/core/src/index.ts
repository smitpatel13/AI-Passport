export interface HealthCheck {
  checkedAt: string;
  name: string;
  status: "ok";
}

export function getServiceName(): string {
  return "ai-passport";
}

export function createHealthCheck(name = getServiceName()): HealthCheck {
  return {
    checkedAt: new Date().toISOString(),
    name,
    status: "ok",
  };
}

export * from "./risk/index.js";
export * from "./reports/index.js";
export * from "./scan-jobs.js";
