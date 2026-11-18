# Lantern: hackathon submission draft

Draft for Reddit's Game of the Day hackathon (Devpost). Submissions close **Tuesday 8 December 2026, 6:00 pm PT**. Nothing here has been submitted.

## Checklist

- [ ] `devvit upload` and note the app link: `https://developers.reddit.com/apps/lantern-cave`
- [ ] Public test subreddit with fewer than 200 members; install the app (the install trigger posts day 1)
- [ ] 10–20 real players for at least 5 days, so judges find a half-mapped cave with real signs
- [ ] Moderator menu → "Lantern: post the map so far" once there is something to show
- [ ] Test inside the Reddit app on iOS and Android (Snoovatars, sound, end of descent)
- [ ] Record the video (under 60 seconds; judges may stop at one minute), upload to YouTube as public
- [ ] Paste the description below into Devpost, plus links to the subreddit, today's post and the map post
- [ ] Optional: public repo link, developer feedback survey (separate $200 prize)
- [ ] Submit by 7 December, a day early

## Tagline

Every day your subreddit lights a little more of a cave none of you can map alone.

## Description

**Lantern** is a daily game where a whole subreddit explores one dark cave together.

Each day you get one lantern of light. Stepping into the dark burns it; walking trails that anyone has already lit is free. So the cave gets easier the more people play: your few steps today become someone else's free road tomorrow. A new region opens every day at 00:00 UTC, and every Monday a brand-new cave begins.

**The daily loop (2–3 minutes)**

- Tap a tile to walk. A marker on your first visit points at the nearest dark tile, so the first tap teaches the rule.
- Your lantern's flame leans toward today's relic. Find it first and your name is on it for the week.
- Three daily deeds (find the relic, plus two that rotate), oil flasks for extra light.
- Leave one sign a day from a fixed list of phrases ("Relic this way", "Dead end"). Others can kindle it: they get light, you get score.
- When your light runs out, your result card shows your tiles, streak, weekly rank and how much of the cave the community has mapped. One tap posts it as a spoiler-free emoji card in the comments.

**Built for Reddit communities**

- One shared map per subreddit. Everyone's trails, signs and stopping places are visible to everyone.
- Snoovatars stand on the map where other explorers stopped, and appear on the leaderboard and the weekly map post.
- Rank titles (Wanderer → Lamplighter) are worn as user flair in the subreddit.
- Result cards are comments, so every player's day adds to the post's discussion.
- On Monday a **map post** replays the whole week's cave lighting up region by region, with who found each relic, the top explorers and the most-kindled sign.

**Fresh every day**

- A new region every day with its own look (crystals, flooded galleries, cave paintings).
- Three themes rotate by date (The Cave, The Night Forest, The Undercity), each with its own art, region names and sound kit.
- Light is generous in quiet subreddits (60 instead of 30), so even a small community makes progress.

**Fair by design**

- The cave seed is a secret kept on the server, and movement is validated server-side. The client only ever receives tiles that have been revealed.

**Built with** Devvit Web, TypeScript, a hand-written canvas isometric renderer, Web Audio synthesised sound, Hono and Redis.

**New during the hackathon:** the whole project was created after 11 November 2026 (first commit 13 November).

## Video script (55 seconds)

| Time   | Shot                                                                          | Voice-over / caption                                                              |
| ------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 0–5s   | Feed: the Lantern post card, tap **Enter the cave**                           | "Every day, our subreddit explores the same dark cave."                           |
| 5–14s  | First visit: marker on a dark tile, tap, tile lights, light counter drops     | "Light only burns in the dark. Trails anyone has lit are free."                   |
| 14–22s | Walk a lit trail past another explorer's Snoovatar; "u/… lit this trail" tip  | "So every step you take becomes someone else's free road."                        |
| 22–30s | Flame leaning, then the relic found with the flash and "+10"                  | "Your lantern leans toward the relic. Find it first and it's yours for the week." |
| 30–37s | Kindle someone's sign; leave your own                                         | "Leave signs. Thank others by kindling theirs."                                   |
| 37–45s | Result card → post to comments; cut to the comment thread full of emoji cards | "When your light runs out, your day becomes a comment."                           |
| 45–55s | Map post: the week replays region by region, relic finders with Snoovatars    | "And every Monday, the map shows what we lit together. Lantern."                  |

## Screenshots to attach

1. The post card in the feed (splash)
2. First visit with the marker
3. A busy map with Snoovatars and signs
4. The result card with the comment preview
5. The weekly map post
6. The three themes side by side
