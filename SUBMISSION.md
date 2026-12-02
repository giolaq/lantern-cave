# Lantern: hackathon submission draft

Draft for Reddit's Game of the Day hackathon (Devpost). Submissions close **Tuesday 8 December 2026, 6:00 pm PT** (Wednesday 9 December, 02:00 UTC). Nothing here has been submitted.

## Installed build on 1 December 2026

Lantern **v0.0.6** is installed on [r/lantern_cave_dev](https://www.reddit.com/r/lantern_cave_dev/). It was built from [main at a07305b](https://github.com/giolaq/lantern-cave/commit/a07305b), which passed CI and Lint on GitHub, 83 unit tests, type checks, the build and the Chrome browser check.

Since v0.0.2 (30 November) the game gained:

- **Trail credit:** +2 when another explorer walks a tile you lit, once per walker per day.
- **First finder per watch:** +10 for the first explorer to reach the day's relic in each six-hour UTC watch.
- **Relay lamps:** leave your remaining light (up to 15) on a tile; the next explorer picks it up and you get +5.
- **Deep water** (2 light while dark) and **echo relics** that wake once the relic is found.
- **A daily community goal:** walk 40% of today's region and everyone gets +10 light tomorrow.
- **A route line on the share card** and a **low-light hint** toward what is still reachable.
- **Carved comments:** yesterday's top comment appears at today's entrance.
- **A moderator week wipe** for testing.
- **Fixes:** the "map so far" post no longer reveals today's relic, and rubble was tried and removed.

Not yet verified on v0.0.6: play by anyone other than the owner, mobile clients, a daily rollover with a carved comment, and the Monday rollover.

## Remaining checks for the submission owner

- [ ] From a non-moderator account, play today's post on desktop and in the iOS and Android Reddit apps. Walk, reopen (position and light kept), share one result, and confirm a second share is refused. [Demo verification](https://github.com/giolaq/lantern-cave/issues/6)
- [ ] With two accounts, check trail credit, a lamp left and picked up, and the first-finder bonus. Record the scores.
- [ ] Playtest with real players (5–10 is enough this week). Record first-move time, session length and whether they notice lamps and trails. [Onboarding](https://github.com/giolaq/lantern-cave/issues/8), [Playtest](https://github.com/giolaq/lantern-cave/issues/7)
- [ ] After a daily rollover: a carved comment appears on the splash, and the community goal shows whether today's lanterns are warmer.
- [ ] After the Monday 7 December rollover (00:00 UTC, Sunday 4 pm PT): the weekly map post appears and replays the week. Save its permalink as supporting evidence.
- [ ] Remove the **wipe this week** menu item, or limit it to the test subreddit, before the app is listed publicly.
- [ ] Freeze the code, then choose the demo permalink and open it from a non-moderator account after the rollover. Confirm every submission link is reachable by judges, including the [developer listing](https://developers.reddit.com/apps/lantern-cave), which signed-out visitors could not see on 20 November.
- [ ] Submit on Devpost with the description below, the app listing, the test subreddit and the playable post. The video and public repository link are optional. [Official submission requirements](https://redditgameofday2026.devpost.com/rules)

## Tagline

Every day your subreddit lights a little more of a cave none of you can map alone.

## Description

**Lantern** is a daily game where a whole subreddit explores one dark cave together.

Each day you get one lantern of light. Stepping into the dark burns it; walking trails that anyone has already lit is free. So the cave gets easier the more people play: your few steps today become someone else's free road tomorrow, and you are rewarded when they walk it. A new region opens every day at 00:00 UTC, and every Monday a brand-new cave begins.

**The daily loop**

- Tap a tile to walk. On your first visit a marker points at the nearest dark tile, so the first tap teaches the rule.
- Your lantern's flame leans toward today's relic. The first explorer to reach it in each six-hour watch earns a bonus, so every time zone has a race. Once it is found, a silver echo relic wakes elsewhere for late explorers.
- Deep water costs double while it is dark, so the cheapest route is a real choice.
- Three daily deeds (find the relic, plus two that rotate) and oil flasks for extra light. When your light runs low, the game tells you what you can still reach.
- Leave a sign from a fixed list of phrases ("Relic this way", "Dead end"). Others can kindle it: they get light, you get score.

**Playing together, even when you play alone**

- **Your trails pay you back.** Every explorer who walks a path you opened earns you score, and your result card tells you how many did.
- **Relay lamps.** Before you leave, put your remaining light in a lamp on the map. The next explorer picks it up and carries it deeper, and you are thanked. A lamp left tonight helps whoever comes first tomorrow.
- **A shared goal.** Light 40% of today's region together and everyone's lantern is warmer tomorrow.
- **Comments become part of the cave.** Yesterday's top comment is carved at today's entrance.
- Snoovatars stand on the map where other explorers are today, and appear on the leaderboard and the weekly map post.

**Built for Reddit communities**

- One shared map per subreddit.
- Share one result card per day as a comment. It never gives away the route; its 🧭 line shows the shape of your day (dark pushes, free trails, flasks, the relic, lamps) so every card is different.
- Rank titles from Wanderer to Lamplighter, shown as subreddit flair.
- On Monday a **map post** replays the whole week's cave lighting up region by region, with who found each relic, the top explorers and the most-kindled sign.

**Fresh every day**

- A new region every day with its own look (crystals, flooded galleries, cave paintings).
- Three themes rotate by date (The Cave, The Night Forest, The Undercity), each with its own art, region names and sound kit.
- Light is generous in quiet subreddits (60 instead of 30), so even a small community makes progress.

**Fair by design**

- The cave seed is a secret kept on the server, and movement is validated server-side. The client only ever receives tiles that have been revealed.

**Built with** Devvit Web, TypeScript, a hand-written canvas isometric renderer, Web Audio synthesised sound, Hono and Redis.

**New during the hackathon:** the whole project was created after 11 November 2026 (first commit 13 November).

## Optional video script (60 seconds)

| Time   | Shot                                                                           | Voice-over / caption                                                    |
| ------ | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| 0–5s   | Feed: the Lantern post card with the carved comment, tap **Enter the cave**    | "Every day, our subreddit explores the same dark cave."                 |
| 5–13s  | First visit: marker on a dark tile, tap, tile lights, light counter drops      | "Light only burns in the dark. Trails anyone has lit are free."         |
| 13–21s | Walk a lit trail past another explorer's Snoovatar; result card: "3 walked it" | "Every step you take becomes someone else's road, and they thank you."  |
| 21–29s | Flame leaning, the relic found: "First of the dawn watch! +10"                 | "Your lantern leans toward the relic. Every watch has a first finder."  |
| 29–38s | Leave a lamp; cut to a second player picking it up: "u/ada left you 12 light"  | "Out of steps? Leave your light for the next explorer to carry deeper." |
| 38–46s | Result card → post to comments; the thread full of different 🧭 route cards    | "Share your day without giving away the route."                         |
| 46–60s | Map post: the week replays region by region, relic finders with Snoovatars     | "And every Monday, the map shows what we lit together. Lantern."        |

## Optional screenshots

1. The post card in the feed (splash) with the goal and a carved comment
2. First visit with the marker
3. A busy map with Snoovatars, signs, a lamp and deep water
4. The result card with trail credit and the comment preview
5. The comment thread with several route cards
6. The weekly map post
7. The three themes side by side

## Earlier rehearsal (20 November 2026, v0.0.1.12)

A signed-out reader reached the [test subreddit](https://www.reddit.com/r/lantern_cave_dev/new/) and saved daily posts such as [Day 3 · The Flooded Gallery](https://www.reddit.com/r/lantern_cave_dev/comments/1xz0h7t/lantern_day_3_the_flooded_gallery/), but a clean signed-out Chrome profile met Reddit's human check before the game frame loaded. The [developer listing](https://developers.reddit.com/apps/lantern-cave) told signed-out visitors they lacked permission to see app details. An offline run of the production route handlers covered install, daily reset, Monday rollover, saved progress, one share in the right discussion and recap navigation (`node --experimental-test-module-mocks tools/check-demo-path.mjs`). These checks predate every change listed above and should be repeated on the final build.
