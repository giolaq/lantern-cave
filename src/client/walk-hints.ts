import type { WalkLessons } from '../shared/api.ts';

// Use confirmed steps: another explorer may have lit the planned route first.
export const createWalkHints = (lessons: WalkLessons) => {
  let explainedDark = !lessons.dark;
  let explainedTrail = !lessons.trail;
  return (
    steps: number,
    tilesLit: number,
    trailBy: string | null
  ): string | null => {
    const dark = !explainedDark && tilesLit > 0;
    const trail = !explainedTrail && steps > tilesLit;
    explainedDark ||= dark;
    explainedTrail ||= trail;
    if (dark && trail)
      return 'Each dark tile cost 1 light. Lit trails were free.';
    if (dark)
      return 'Each dark tile cost 1 light. Everyone can follow for free.';
    if (trail)
      return trailBy
        ? `You followed u/${trailBy}’s trail for free.`
        : 'You followed a lit trail for free.';
    return null;
  };
};
