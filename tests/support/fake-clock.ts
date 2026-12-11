// Test double for the API's ClockPort: every time-based rule (event started,
// hold expired) reads "now" from the injected clock, never from Date.now().
export class FakeClock {
  private current: Date;

  constructor(start: Date = new Date("2030-01-01T10:00:00Z")) {
    this.current = new Date(start);
  }

  now(): Date {
    return new Date(this.current);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }

  set(date: Date): void {
    this.current = new Date(date);
  }
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
