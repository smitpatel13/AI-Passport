export const databaseScaffold = {
  provider: "postgresql",
  status: "phase-1-scaffold",
} as const;

export type DatabaseScaffold = typeof databaseScaffold;

