// Every time-based business rule reads "now" from here, so tests can move time.
// JWT exp/iat stay on wall-clock time inside jsonwebtoken.
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };
