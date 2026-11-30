# Lantern: hackathon submission draft

Draft for Reddit's Game of the Day hackathon (Devpost). Submissions close **Tuesday 8 December 2026, 6:00 pm PT**. Nothing here has been submitted.

## Installed build on 30 November 2026

Lantern **v0.0.2** is installed on [r/lantern_cave_dev](https://www.reddit.com/r/lantern_cave_dev/). It was built from [main at f40b3e5](https://github.com/giolaq/lantern-cave/commit/f40b3e5), which passed CI and Lint on GitHub, 55 unit tests, type checks and the build. It replaces v0.0.1.12 (uploaded 12 November). The notes below that say the installed build predates first-move hints, View progress, snapshot sharing or Journeys no longer apply: v0.0.2 includes them, plus Snoovatars, the weekly map post, the emoji share card and comments posted as the player.

During a playtest just before this upload, the owner confirmed that a shared result appears on Reddit as a comment under their own name. No non-moderator, mobile or rollover check has been run on v0.0.2 yet.

## Rehearsal on 20 November 2026

| Entry link                                                                                                                              | What was verified                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Test subreddit](https://www.reddit.com/r/lantern_cave_dev/new/)                                                                        | The public feed listed Lantern as installed and showed daily posts through Friday, 20 November.                                                                               |
| [Saved Day 3 demo · The Flooded Gallery](https://www.reddit.com/r/lantern_cave_dev/comments/1xz0h7t/lantern_day_3_the_flooded_gallery/) | The feed still links this post after two daily rollovers. A clean, signed-out Chrome profile reached Reddit’s human verification before the game frame loaded.                |
| [Day 5 post · The Collapse](https://www.reddit.com/r/lantern_cave_dev/comments/1y0ovst/lantern_day_5_the_collapse/)                     | The public reader displayed the Friday post title and app author.                                                                                                             |
| [Devvit listing](https://developers.reddit.com/apps/lantern-cave)                                                                       | The signed-out listing says the visitor lacks permission to see app details. A read-only Devvit CLI check identified the installed version as 0.0.1.12, uploaded 12 November. |
| Populated recap (supporting evidence)                                                                                                   | The public feed inspected on 20 November contained daily descents only. A public populated recap permalink is still needed.                                                   |

**Build tested.** The offline rehearsal used [main at 000f4f7](https://github.com/giolaq/lantern-cave/commit/000f4f7) with this saved-post navigation fix. It includes first-move hints, **View progress**, one-time snapshot sharing, and Journeys instrumentation. The installed build predates these changes. The root README’s play instructions and the description below were checked against the local build. Repeat the comparison against the version judges will play.

**Local result.** The production route handlers ran against in-memory host services. Two install deliveries produced one post. A fixture spent light, reopened at the saved tile, viewed progress, and shared once. After a simulated daily reset and Monday rollover, the saved permalink pointed to the new daily discussion and the completed week’s recap linked back to it. Reproduce with `node --experimental-test-module-mocks tools/check-demo-path.mjs` after `npm ci`.

The built browser preview also passed at 320 × 568 and 1024 × 768. From an older splash, both local fixtures reached today’s splash and entered under the same identity. The second followed the first explorer’s trail for free. The populated local recap returned each to today’s splash. A guest fixture entered a read-only view at 390 × 844. These runs used local fixtures. As of 20 November, the owner reports zero recruited playtest participants.

## Remaining checks for the submission owner

- [ ] From a non-moderator account, follow the demo permalink on desktop and in the iOS and Android Reddit clients. Walk, reopen, check saved light and position, and verify one result comment. Recheck the same link after a daily reset and a Monday rollover. [Demo verification](https://github.com/giolaq/lantern-cave/issues/6)
- [ ] Run the proposed five-day playtest with 10–20 players. Record actual participation, session length and whether players recognize shared trails. Add an existing populated recap permalink once verified. [Playtest](https://github.com/giolaq/lantern-cave/issues/7)
- [ ] Confirm the intended demo serves v0.0.2 (or whichever build is final). Compare its README and description with that playable build, including the entry button, first move, flair, Snoovatars and results. Confirm all required links are accessible to judges.
- [ ] Assemble the description, app listing, test subreddit, playable post and root README for owner review by 7 December. The video and public repository link are optional. [Official submission requirements](https://redditgameofday2026.devpost.com/rules)

## Tagline

Every day your subreddit lights a little more of a cave none of you can map alone.

## Description

**Lantern** is a daily game where a whole subreddit explores one dark cave together.

Each day you get one lantern of light. Stepping into the dark burns it; walking trails that anyone has already lit is free. So the cave gets easier the more people play: your few steps today become someone else's free road tomorrow. A new region opens every day at 00:00 UTC, and every Monday a brand-new cave begins.

**The daily loop**

- Tap a tile to walk. A marker on your first visit points at the nearest dark tile, so the first tap teaches the rule.
- Your lantern's flame leans toward today's relic. Find it first and your name is on it for the week.
- Three daily deeds (find the relic, plus two that rotate), oil flasks for extra light.
- Leave one sign a day from a fixed list of phrases ("Relic this way", "Dead end"). Others can kindle it: they get light, you get score.
- View your progress while you explore. The result card shows your tiles and the community’s map. Expand it for deeds, streak and weekly rank. You can share one spoiler-free snapshot to the day’s comments. More walking updates your progress and leaves the posted snapshot intact.

**Built for Reddit communities**

- One shared map per subreddit. Walk the trails explorers have opened and discover their signs as the cave comes into view.
- Snoovatars stand on the map where other explorers stopped, and appear on the leaderboard and the weekly map post.
- Players earn rank titles from Wanderer to Lamplighter. The game can display those titles as subreddit flair.
- Explorers can share one result card per day as a comment on the game post.
- On Monday a **map post** replays the whole week's cave lighting up region by region, with who found each relic, the top explorers and the most-kindled sign.

**Fresh every day**

- A new region every day with its own look (crystals, flooded galleries, cave paintings).
- Three themes rotate by date (The Cave, The Night Forest, The Undercity), each with its own art, region names and sound kit.
- Light is generous in quiet subreddits (60 instead of 30), so even a small community makes progress.

**Fair by design**

- The cave seed is a secret kept on the server, and movement is validated server-side. The client only ever receives tiles that have been revealed.

**Built with** Devvit Web, TypeScript, a hand-written canvas isometric renderer, Web Audio synthesised sound, Hono and Redis.

**New during the hackathon:** the whole project was created after 11 November 2026 (first commit 13 November).

## Optional video script (55 seconds)

| Time   | Shot                                                                          | Voice-over / caption                                                              |
| ------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 0–5s   | Feed: the Lantern post card, tap **Enter the cave**                           | "Every day, our subreddit explores the same dark cave."                           |
| 5–14s  | First visit: marker on a dark tile, tap, tile lights, light counter drops     | "Light only burns in the dark. Trails anyone has lit are free."                   |
| 14–22s | Walk a lit trail past another explorer's Snoovatar; "u/… lit this trail" tip  | "So every step you take becomes someone else's free road."                        |
| 22–30s | Flame leaning, then the relic found with the flash and "+10"                  | "Your lantern leans toward the relic. Find it first and it's yours for the week." |
| 30–37s | Kindle someone's sign; leave your own                                         | "Leave signs. Thank others by kindling theirs."                                   |
| 37–45s | Result card → post to comments; cut to the comment thread full of emoji cards | "Share your day in a comment, without giving away the route."                     |
| 45–55s | Map post: the week replays region by region, relic finders with Snoovatars    | "And every Monday, the map shows what we lit together. Lantern."                  |

## Optional screenshots

1. The post card in the feed (splash)
2. First visit with the marker
3. A busy map with Snoovatars and signs
4. The result card with the comment preview
5. The weekly map post
6. The three themes side by side
