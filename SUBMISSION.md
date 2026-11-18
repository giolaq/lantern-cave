# Lantern: hackathon submission draft

Draft for Reddit's Game of the Day hackathon (Devpost). Submissions close **Tuesday 8 December 2026, 6:00 pm PT**. Nothing here has been submitted.

## Rehearsal on 18 November 2026

The public reading checks below are recorded in [issue #15](https://github.com/giolaq/lantern-cave/issues/15). The playable post’s installed revision is unconfirmed.

| Entry link                                                                                                                             | Rehearsal result                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [Test subreddit](https://www.reddit.com/r/lantern_cave_dev/)                                                                           | Opened while signed out. The subreddit lists Lantern as installed.                                                     |
| [Day 3 demo post · The Flooded Gallery](https://www.reddit.com/r/lantern_cave_dev/comments/1xz0h7t/lantern_day_3_the_flooded_gallery/) | The post opened while signed out. Signed-in play, sharing and reopening on this exact permalink remain to be verified. |
| [Devvit listing](https://developers.reddit.com/apps/lantern-cave)                                                                      | The listing URL responded, but its app details require permission. Check access with the intended reviewer account.    |
| Populated map recap (supporting evidence)                                                                                              | A verified permalink is still needed.                                                                                  |

The repository check used main at [f6cf23d](https://github.com/giolaq/lantern-cave/commit/f6cf23d). The README’s entry button, light costs, signs, result card and weekly map match that revision. It includes first-move hints. Open pull requests describe proposed changes. Before using the copy below, check it against the build served by the demo post.

## Remaining checks for the submission owner

- [ ] From a non-moderator account, follow the demo permalink on desktop and in the iOS and Android Reddit clients. Walk, reopen, check saved light and position, and verify one result comment. Recheck the same link after a daily reset and a Monday rollover. [Demo verification](https://github.com/giolaq/lantern-cave/issues/6)
- [ ] Run the proposed five-day playtest with 10–20 players. Record actual participation, session length and whether players recognize shared trails. Add an existing populated recap permalink once verified. [Playtest](https://github.com/giolaq/lantern-cave/issues/7)
- [ ] Check the final README and description against the playable build, including the button labels, first move, flair, Snoovatars and results. Confirm all required links are accessible to judges.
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
- When your light runs out, your result card shows your tiles, streak, weekly rank and how much of the cave the community has mapped. One tap posts it as a spoiler-free emoji card in the comments.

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
