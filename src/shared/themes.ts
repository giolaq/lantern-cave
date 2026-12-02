// The world the cave is dressed as. The map and the rules never change, only the look and the names.
// Every explorer sees the same theme on the same day.

import { REGIONS, type RegionInfo } from './cave.ts';

export type ThemeId = 'cave' | 'forest' | 'neon';

export type ThemeInfo = {
  id: ThemeId;
  name: string;
  /** One line under the title, e.g. on the post card. */
  tagline: string;
  /** What the explorers are mapping, for buttons and headlines: cave, forest or city. */
  place: string;
  regions: readonly RegionInfo[];
};

export const THEMES: Record<ThemeId, ThemeInfo> = {
  cave: {
    id: 'cave',
    name: 'The Cave',
    tagline: 'A cave we map together',
    place: 'cave',
    regions: REGIONS,
  },
  forest: {
    id: 'forest',
    name: 'The Night Forest',
    tagline: 'A forest we map together',
    place: 'forest',
    regions: [
      {
        name: 'Forest Edge',
        blurb: 'The last of the moonlight.',
        accent: '#e8a23a',
      },
      {
        name: 'Whispering Pines',
        blurb: 'The trees lean in to listen.',
        accent: '#9ccf6a',
      },
      {
        name: 'The Black Mire',
        blurb: 'Still water, soft ground.',
        accent: '#5ab8c8',
      },
      {
        name: 'Glowcap Hollow',
        blurb: 'The mushrooms keep a little of your light.',
        accent: '#7fe0b0',
      },
      {
        name: 'Fallen Giants',
        blurb: 'Something old came down here.',
        accent: '#d08a52',
      },
      {
        name: 'The Carved Stones',
        blurb: 'Someone marked these trees before us.',
        accent: '#e0c85a',
      },
      {
        name: 'Heartwood',
        blurb: 'As deep as the forest goes.',
        accent: '#e86a8a',
      },
    ],
  },
  neon: {
    id: 'neon',
    name: 'The Undercity',
    tagline: 'A city we map together',
    place: 'city',
    regions: [
      { name: 'Gate Zero', blurb: 'The street ends here.', accent: '#39e6ff' },
      {
        name: 'Echo Stacks',
        blurb: 'Every server hums back.',
        accent: '#ff3df0',
      },
      {
        name: 'Coolant Floods',
        blurb: 'Blue water, warm machines.',
        accent: '#4d8bff',
      },
      {
        name: 'Silicon Vein',
        blurb: 'The chips keep a little of your light.',
        accent: '#b26bff',
      },
      {
        name: 'The Crash',
        blurb: 'A whole sector went dark at once.',
        accent: '#ff8a3d',
      },
      {
        name: 'Graffiti Hall',
        blurb: 'Someone tagged this before us.',
        accent: '#f5ff5a',
      },
      {
        name: 'The Core',
        blurb: 'As deep as the network goes.',
        accent: '#ff3d6e',
      },
    ],
  },
};

export const THEME_ORDER: readonly ThemeId[] = ['cave', 'forest', 'neon'];

/** Today's theme. It looks random from day to day but is the same for everyone. */
export const themeFor = (dayNum: number): ThemeId => {
  let h = Math.imul(dayNum ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x165667b1);
  h ^= h >>> 13;
  return THEME_ORDER[(h >>> 0) % THEME_ORDER.length] as ThemeId;
};

export const regionInfo = (theme: ThemeId, region: number): RegionInfo =>
  (THEMES[theme].regions[region] ?? THEMES[theme].regions[0]) as RegionInfo;
