// Injectable clock so demo scenarios (overdue items, "today") are deterministic in tests.
let override: (() => Date) | null = null;

export function now(): Date {
  return override ? override() : new Date();
}

export function setClockOverride(fn: (() => Date) | null): void {
  override = fn;
}
