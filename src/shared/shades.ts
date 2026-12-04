// Where the shades are at any moment. Server and client share this, so the
// shade a player sees is the shade the server checks.

/** How long a shade takes to cross one tile. */
export const SHADE_TICK_MS = 900;
/** Light a shade drains when it touches a walking explorer. */
export const SHADE_DAMAGE = 5;
/** After a hit, shades cannot touch the same explorer again for this long. */
export const SHADE_GRACE_MS = 3000;

export type ShadeRoute = { route: readonly number[]; offset: number };

/** The tile a shade stands on at a moment, walking its route forwards and back. */
export const shadeTileAt = (shade: ShadeRoute, timeMs: number): number => {
  const len = shade.route.length;
  if (len <= 1) return shade.route[0] as number;
  const period = 2 * (len - 1);
  const tick = Math.floor(timeMs / SHADE_TICK_MS) + shade.offset;
  const k = ((tick % period) + period) % period;
  return shade.route[k < len ? k : period - k] as number;
};

/** Where to draw a shade: between two tiles, and how far along. */
export const shadePose = (
  shade: ShadeRoute,
  timeMs: number
): { a: number; b: number; frac: number } => {
  const start = Math.floor(timeMs / SHADE_TICK_MS) * SHADE_TICK_MS;
  return {
    a: shadeTileAt(shade, start),
    b: shadeTileAt(shade, start + SHADE_TICK_MS),
    frac: (timeMs - start) / SHADE_TICK_MS,
  };
};

/**
 * True when a shade touches an explorer stepping from `from` onto `to`, arriving
 * at `arriveMs`: the shade is on `to`, or the two swap tiles during the step.
 */
export const shadeTouches = (
  shade: ShadeRoute,
  from: number,
  to: number,
  arriveMs: number,
  stepMs: number
): boolean => {
  const now = shadeTileAt(shade, arriveMs);
  if (now === to) return true;
  return now === from && shadeTileAt(shade, arriveMs - stepMs) === to;
};
