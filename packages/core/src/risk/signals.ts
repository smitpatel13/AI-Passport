import type { JsonValue, RiskSignal } from "./types.js";

export function createRiskSignal(key: string, label: string, value?: JsonValue): RiskSignal {
  const signal: RiskSignal = { key, label };

  if (value !== undefined) {
    signal.value = value;
  }

  return signal;
}

export function uniqueSignals(signals: readonly RiskSignal[]): RiskSignal[] {
  const seen = new Set<string>();
  const unique: RiskSignal[] = [];

  for (const signal of signals) {
    const identity = `${signal.key}:${String(signal.value ?? "")}`;

    if (!seen.has(identity)) {
      seen.add(identity);
      unique.push(signal);
    }
  }

  return unique;
}
