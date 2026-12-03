// Alert thresholds as numbers on a metric's own axis (ADR 0014). A rule level is one comparison
// of {value} or ABS({value}) with a number, so it parses without a DAX or SQL engine.
import type { AlertRule } from "./data";

export type Threshold = { value: number; severity: "high" | "medium"; rule: string; label: string };

const LEVEL = /^\s*(ABS\()?\{value\}\)?\s*(>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)\s*$/;

export function thresholdsFor(rules: AlertRule[], metric: string): Threshold[] {
  const out: Threshold[] = [];
  for (const r of rules) {
    if (r.metric !== metric) continue;
    for (const lv of r.levels) {
      const m = LEVEL.exec(lv.when);
      if (!m) continue;
      const n = Number(m[3]);
      const values = m[1] ? [n, -n] : [n];
      for (const value of values) out.push({ value, severity: lv.severity, rule: r.rule_id, label: r.label });
    }
  }
  // one line per value: the stricter severity wins when two rules share a number
  const byValue = new Map<number, Threshold>();
  for (const t of out) if (!byValue.has(t.value) || t.severity === "high") byValue.set(t.value, t);
  return [...byValue.values()].sort((a, b) => b.value - a.value);
}

/** Severity a value gets from one rule, as the pipeline computes it: first level that matches. */
export function severityOf(rule: AlertRule, value: number | null | undefined): "high" | "medium" | null {
  if (value === null || value === undefined) return null;
  for (const lv of rule.levels) {
    const m = LEVEL.exec(lv.when);
    if (!m) continue;
    const v = m[1] ? Math.abs(value) : value;
    const n = Number(m[3]);
    const hit = m[2] === ">=" ? v >= n : m[2] === "<=" ? v <= n : m[2] === ">" ? v > n : v < n;
    if (hit) return lv.severity;
  }
  return null;
}

export function conditionText(when: string, unit: string): string {
  return when.replace("ABS({value})", "|value|").replace("{value}", "value") + (unit ? ` ${unit}` : "");
}
