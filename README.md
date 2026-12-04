# Lantern

A daily game for Reddit, built on Devvit Web. Everyone in the subreddit explores the same dark cave, a few steps a day, and the map they reveal belongs to all of them.

## How to play

1. Open today's post and tap **Enter the cave**. Everyone starts the day at the entrance of the newly opened region.
2. Tap any floor tile to walk there. Drag to look around, pinch (or scroll) to zoom. Arrow keys and WASD work on desktop, and hovering a tile shows the route and what it will cost.
3. **Light only burns in the dark.** Stepping on a tile nobody has walked costs 1 light, and **deep water** (blue tiles) costs 2 while it is dark. Walking trails that you or anyone else already lit is free.
4. The lantern flame leans toward today's **relic**. Reaching it gives score, and the first explorer to reach it in each six-hour UTC watch (night, dawn, day, dusk) gets a +10 bonus, so every time zone has a race. Once anyone finds the relic, a smaller silver **echo** wakes somewhere else in the region; after you reach the relic, your flame turns to the echo.
5. Oil flasks give +5 light, once per explorer.
6. **Shades** wander each region on fixed routes, away from the first few steps past the entrance. A shade that touches you while you walk drains 5 light and stops your walk; standing still is safe, and after a hit you have 3 seconds before another can touch you. They move on the server's clock, so the shade you see is the one the server checks.
7. Each day has three **deeds**: find the relic, plus two that rotate (light 20 tiles, pick up a flask, reach the bottom of the region, leave a sign). The diamonds under the region name track them.
8. **Your trails pay you back.** When another explorer walks a tile you lit first, you get +2, once per walker per day.
9. **Leave a lamp.** Once a day you can leave your remaining light, up to 15, in a lamp on your tile (the lantern button by the map, tapped twice). The next explorer who steps on it picks the light up and carries it deeper; you get +5. Lamps stay on the map for the rest of the week.
10. Leave one **sign** a day from a fixed list of phrases ("Relic this way", "Dead end"...). Other explorers can **kindle** it: they get +1 light, you get score.
11. **A shared daily goal.** If the subreddit walks 40% of today's region, everyone's lantern holds +10 light tomorrow. The splash and the result card show the progress.
12. Other explorers show up on the map as their Snoovatars, standing where they were last active today. Walking someone's trail tells you whose it is.
13. When your light runs low, the tip under the map names the best thing you can still reach: the relic, a lamp, a flask or the deepest row.
14. Tap **View progress** while you still have light, or **See today’s result** when it runs out. The card shows your tiles, who walked your trails, the community’s map and goal, and the next opening. Expand the details for deeds, streaks and ranks. Once you’ve walked, you can post one snapshot as a reply in the post's pinned share thread, which keeps the top-level comments for conversation. The card also offers to join the subreddit, so tomorrow's region shows up in your feed. The card keeps locations secret; the 🧭 line is the shape of your day (🟨 dark, ⬛ free trail, 🛢️ flask, 💎 relic, ✨ echo, 🕯️ lamp), in order:

    ```
    🏮 Lantern · Day 3 · The Flooded Gallery
    🟨🟨🟨🟨🟨🟨🟨⬛⬛⬛ 21 tiles lit
    🧭 ⬛⬛⬛🟨🟨🛢️🟨💎🟨🟨⬛🕯️
    💎👣⬜ 2/3 deeds · relic found
    🔥 5-day streak · 🤝 3 explorers walked my trail · 🕯️ My lamp carried u/bo · Torchbearer · 🗺️ 42% mapped together
    ```

15. **Comments become part of the cave.** Each day, the top comment on yesterday's post (not a result card, and not one a moderator removed) is carved at today's entrance, on the splash and as you enter.
16. On Monday, when a new cave opens, the old one gets a **map post**: the whole week's shared map lighting up region by region, who found each relic, the top explorers and the most-kindled sign. Moderators can also post **the map so far** at any time from the subreddit menu; it never shows where today's relic is.

When you come back, a card tells you what happened to your work since you last played: how many explorers walked your trails, who took up your lamp, how often your signs were kindled, whether the subreddit met yesterday's goal, and the score all of that earned you. It appears once a day, and only when there is something to tell.

Daily streaks count consecutive days played. Each week you get one streak shield: a single missed day is covered and the streak carries on. A second missed day in the same week, or two days missed in a row, starts it over. The result card shows whether this week's shield is still ready.

Lifetime tiles earn rank titles (Wanderer, Torchbearer, Pathfinder, Cartographer, Deepwalker, Lamplighter), shown as your user flair in the subreddit.

A new region of the cave opens every day at 00:00 UTC. A new cave starts every Monday.

## What is in this build

- A shared cave per week, seven regions, generated from a secret seed that stays on the server. Each relic is the farthest walk from its entrance among tiles at least 12 tiles away in a straight line. Deep water, echo relics and shades are laid over each cave from the same seed.
- Server-validated movement: the client only ever receives tiles that have been revealed.
- Daily light (30, or 60 when fewer than 10 people explored the day before), +10 the day after the community goal is met.
- Relics with a first-finder bonus per six-hour watch, echo relics, oil flasks, lamps, a weekly leaderboard and daily streaks.
- Score for the explorers whose trails and lamps others use.
- An inline splash screen with live community progress, the daily goal and the carved comment.
- One post per day, created by the scheduler, the install trigger, or the moderator menu.
- A weekly map post (and a moderator "map so far" post) with a replay of the week, relic finders and top explorers.
- Snoovatars on the map, the leaderboard and the map post. Players without one get a hooded figure.
- A first-visit marker that points at the nearest dark tile, so the first tap teaches the core rule, and a low-light hint toward what is still reachable.
- Deeds, signs and kindling, rank titles with user flair, and posting your result as a comment.
- A 2.5D isometric renderer with lantern shadows, a look for each region (crystals, pools, mushrooms, cave paintings) and synthesised sound with a mute button.
- Touch controls and layouts for phones (portrait and landscape), tablets and dual-screen foldables.
- [Devvit Journeys](#daily-journey-analytics) analytics for entry, first light, results and next-day returns.

Not built yet: realtime updates (other explorers' moves appear when you walk or reopen the cave).

## Themes

Each day the cave is dressed as one of three worlds, picked from the date so every explorer sees the same one: **The Cave** (crystals, pools, cave paintings), **The Night Forest** (trees, grass, ponds, fireflies) or **The Undercity** (neon server blocks, antennas, circuit trails, graffiti). The map and the rules never change; the look, the region names, the post title and the splash card do. Theme data lives in `src/shared/themes.ts`.

## Testing during the day

Moderators of the subreddit can refill their lantern to keep testing: type `refill` on a keyboard, or tap the light counter five times quickly. Position, deeds and score are kept. The server checks moderator status, so for everyone else nothing happens. In the local preview every explorer counts as a moderator.

To preview the other themes, type `biome` or tap the region name five times. This only changes your own screen, so anyone can use it.

To start the week over, moderators can choose **Lantern: wipe this week (testing)** from the subreddit menu, twice within 60 seconds. It deletes this week's map, trails, relics, lamps, signs, scores and everyone's progress, and starts a new cave. Lifetime tiles, streaks and posts stay. It cannot be undone. Remove this menu item before listing the app publicly.

## Project layout

| Path                             | What it holds                                               |
| -------------------------------- | ----------------------------------------------------------- |
| `src/shared/cave.ts`             | Cave generation, tile helpers, the weekly calendar          |
| `src/shared/api.ts`              | Request and response types shared by client and server      |
| `src/shared/lore.ts`             | Rank titles, daily deeds and sign phrases                   |
| `src/shared/themes.ts`           | The three themes, their region names and the daily pick     |
| `src/server/core/game.ts`        | All game rules; talks to Redis through a small `Store` type |
| `src/server/core/store.ts`       | The `Store` type and an in-memory version for tests         |
| `src/server/core/post.ts`        | Creates the daily post exactly once                         |
| `src/server/core/inscription.ts` | Picks and stores the comment carved at each entrance        |
| `src/server/core/wipe.ts`        | The moderator's week wipe                                   |
| `src/shared/walk.ts`             | Route cost previews shared by client and tests              |
| `src/shared/advice.ts`           | The low-light hint                                          |
| `src/server/routes/`             | `/api/*` endpoints for the client, `/internal/*` for Reddit |
| `src/client/game.*`              | The canvas game (expanded view)                             |
| `src/client/sound.ts`            | Synthesised sound effects                                   |
| `src/client/splash.*`            | The inline post view                                        |
| `src/client/recap.*`             | The weekly map post                                         |
| `tools/preview.ts`               | Local preview server with an in-memory store                |

## Run it

Requires Node 22 or newer.

```bash
npm install
npm run test:unit      # game rules
npm run test:types     # type check
npm run build
```

### Play locally, without Reddit

```bash
npm run build
npm run preview -- --seed-crowd
```

Open `http://localhost:5173/splash.html` and choose **Enter the cave**. To rehearse an older demo permalink, use `/splash.html?post=previous&user=ada`. Choose **Open today’s post** and then **Enter the cave**. The preview carries the same explorer through both screens. Add `?user=name` to play as someone else, or `?user=anon` to see the logged-out view. `--seed-crowd` adds six simulated explorers so the map has trails and signs, plus a sample carved comment; leave it off to see an untouched cave. Open `/preview/near-relic?user=name` to walk that explorer next to today's relic, and `/preview/wipe` to wipe the week as a moderator would (no confirmation locally). Shared results are printed to the server log instead of posted. Open `http://localhost:5173/recap.html` to see the map post for the current week; the simulated explorers get stand-in Snoovatars.

### Play on Reddit

1. Pick a unique app name and set it as `name` in `devvit.json`.
2. `npm run login`
3. `npm run dev` starts a playtest in your test subreddit.
4. `npx devvit upload` uploads a private build. Do not publish during the hackathon.

Installing the app creates the first post. Moderators can also use the subreddit menu item **Lantern: post today's descent**.

## Data in Redis

The lifetime hash `life:{userId}` tracks lit tiles and whether the explorer has followed a free trail. Those two facts keep unfinished walking hints available after reopening the cave.

| Key                      | Type       | Holds                                                             |
| ------------------------ | ---------- | ----------------------------------------------------------------- |
| `seeds`                  | hash       | week number → secret cave seed                                    |
| `w:{week}:trod`          | hash       | tile index → first explorer to walk it                            |
| `w:{week}:d:{day}:fresh` | hash       | tiles first walked that day                                       |
| `w:{week}:relics`        | hash       | region → first finder                                             |
| `w:{week}:watches`       | hash       | region:watch → first finder in that six-hour UTC watch            |
| `w:{week}:echoes`        | hash       | region → first explorer to reach its echo relic                   |
| `w:{week}:lamps`         | hash       | tile → light, giver id and name of a lamp left there              |
| `w:{week}:lamps-taken`   | hash       | tile → who picked up the lamp there                               |
| `w:{week}:leaders`       | sorted set | user id → weekly score                                            |
| `d:{day}:explorers`      | sorted set | who played that day                                               |
| `d:{day}:p:{userId}`     | hash       | a player's position, light and finds for the day                  |
| `streak:{userId}`        | hash       | last day played, current and best streak                          |
| `names`                  | hash       | user id → username                                                |
| `ids`                    | hash       | username → user id, to credit trail owners                        |
| `d:{day}:trail:{userId}` | hash       | walkers who used that explorer's trails that day                  |
| `d:{day}:inscription`    | hash       | text and author of the comment carved at that day's entrance      |
| `posts`                  | hash       | UTC day number → confirmed daily post ID                          |
| `wipe-armed`             | hash       | moderator id → when they first chose the week wipe                |
| `share-threads`          | hash       | post ID → the app's pinned comment that collects shared results   |
| `recaps`                 | hash       | week → final recap ID, or week:day → active map ID                |
| `post-claims`            | hash       | posts:day or recaps:field → timestamp and unique submission token |

### Recovering an interrupted post

Install, scheduler and moderator requests share the same claim per post. Redis grants the right to call Reddit with `HSETNX post-claims <registry>:<field> <token>`. Each submission includes the token in its `lanternPostClaim` post data. A confirmed ID is recorded once with a second `HSETNX` in `posts` or `recaps`. Completed claims remain reserved. A failure before a claim is recorded permits an ordinary retry.

If a moderator sees “awaiting confirmation”, retry the same action after 30 seconds. The app checks up to 25 recent posts in this subreddit for the expected title, app author and exact token. A single matching post restores the canonical ID. A quiet feed, a timeout or an SDK rejection cannot prove non-delivery. The SDK may have submitted successfully before its final post lookup failed. A retry never submits another post on elapsed time alone.

For a claim that stays unresolved, the installation owner can use the following procedure in a privileged Devvit maintenance context. Use platform support if scoped Redis access is unavailable.

1. Identify the installation, registry, field and original token from the logs and Redis. For daily posts the field is the UTC day number. For active map posts it is `week:dayNum`, and for final recaps it is the closed week. Stop creation attempts for that key and ensure the original request has finished before repairing it.
2. Inspect the app’s posts and delivery evidence for that installation. If the post exists outside the bounded search, verify its ID, subreddit, app author, title and exact `lanternPostClaim`. If several posts match, resolve which discussion should be canonical before writing anything. Preserve both the posts and claim while the outcome is uncertain.
3. For a manual registry update, use `redis.watch('post-claims', registry)`, then re-read the claim and canonical field. Discard the transaction if the token differs or a canonical ID already exists. For a verified delivered post, queue `hSetNX(registry, field, verifiedPostId)` after `multi()` and commit with `exec()`. Keep the claim. Inspect the transaction result and re-read the ID; re-evaluate any conflict.
4. Only when non-delivery is independently established (for example, the worker was confirmed stopped before dispatch), apply those same ownership and absence checks, then queue `hDel('post-claims', [registry + ':' + field])` in the watched transaction. Confirm exactly one deletion. A new request for that key can now submit. A missing post in a search alone is insufficient. Other UTC days and other recap keys remain available independently.
5. Older versions stored an untagged `pending` in the canonical field. Reuse existing confirmed IDs. For legacy `pending`, verify the installation, post identity and delivery history independently. With both hashes watched, confirm that the canonical field still equals `pending` and the new claim field is absent. Replace only that legacy field with a verified ID, or remove just that field after confirmed non-delivery. If the original outcome cannot be established, retain the marker. When upgrading after a known failure on an older build, inspect the subreddit before retrying that same key. The old code could erase a claim even after Reddit accepted the post, leaving no marker to reconcile.

### Daily journey analytics

The game sends four milestones to [Devvit Journeys](https://developers.reddit.com/docs/capabilities/analytics/devvit-journeys) for signed-in explorers. Each UTC day, a restored and visible cave reports entry. The first confirmed walk starts the journey, including a free walk. Starting on consecutive UTC days records `next_day_return`. The first newly lit tile records `first_light_spent`, and opening the result with no light left completes the journey. Looking at progress with light remaining keeps it open.

The Redis string `journey:{day}:{userId}` holds Reddit’s journey ID. Sibling strings with suffixes `entry`, `walk`, `light`, and `result` deduplicate those checkpoints. The checkpoint flags expire at the next UTC midnight. The journey ID expires one UTC day later so the app can recognize yesterday’s starters. Event fields contain fixed action names only. Reddit attaches its standard app and user context. Gameplay continues if telemetry is unavailable. Failed or denied reports may undercount activity. Local preview discards all reports.

After a real playtest, compare daily entries, starts, first light and completions. Divide returning explorers by the previous UTC day’s recorded starters. Report the rate only when both days have data and the denominator is positive. Use the largest observed loss to choose a change and verify it with players. The offline test exercises the official SDK against its local telemetry mock.
