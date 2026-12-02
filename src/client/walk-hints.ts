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
      return 'Each dark tile you lit burned 1 light. Trails already lit cost nothing.';
    if (dark)
      return 'That tile burned 1 light. Anyone can now walk it for free.';
    if (trail)
      return trailBy
        ? `The trail u/${trailBy} lit cost you nothing.`
        : 'That lit trail cost you nothing.';
    return null;
  };
};
