import type { Priority } from "./data";

// Service-level targets, in minutes of wall-clock time. Business hours and per-workspace
// targets are not built yet. They live here, in one place, so they can move into settings later.
export const slaTargets: Record<Priority, { firstResponseMin: number; resolutionMin: number }> = {
  urgent: { firstResponseMin: 60, resolutionMin: 4 * 60 },
  high: { firstResponseMin: 4 * 60, resolutionMin: 24 * 60 },
  normal: { firstResponseMin: 8 * 60, resolutionMin: 3 * 24 * 60 },
  low: { firstResponseMin: 24 * 60, resolutionMin: 5 * 24 * 60 },
};
