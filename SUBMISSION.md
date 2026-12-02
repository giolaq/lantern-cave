# Lantern: hackathon submission draft

This is the draft entry for Reddit's Game of the Day hackathon on Devpost. Submissions close on Tuesday 8 December 2026 at 6:00 pm PT (Wednesday 9 December, 02:00 UTC). Nothing here has been submitted yet.

## Build on Reddit

Version 0.0.9 is installed on [r/lantern_cave_dev](https://www.reddit.com/r/lantern_cave_dev/). It was built from [main at c0e2c12](https://github.com/giolaq/lantern-cave/commit/c0e2c12), which passed CI and Lint on GitHub, 95 unit tests, the type check, the build, the Chrome browser check and the offline demo-path check.

Since version 0.0.2 (30 November) the game has added:

- 2 points when another explorer walks a tile you lit, once per walker per day
- a 10-point bonus for the first explorer to reach the relic in each six-hour UTC watch
- lamps: you leave your remaining light (up to 15) on a tile, the next explorer takes it, and you get 5 points
- deep water that burns 2 light until someone crosses it, and a silver echo relic that wakes once the day's relic is found
- a daily goal: if the subreddit lights 40% of today's region, every lantern holds 10 more light tomorrow
- a route line on the share card, and a low-light hint that names the best thing still in reach
- the top comment on yesterday's post, carved at today's entrance
- shared results posted as replies to a comment the app pins on each daily post, as Reddit asks of automated comments
- a Join button on the result card that subscribes the player to the subreddit
- a post card that explains the game to new players and shows a small map of today's lit trails
- a moderator menu item that wipes the week, for testing

Fixed along the way: the mid-week map post no longer shows where today's relic is, a timing bug could leave the map black after a walk, and the rubble mechanic was tried and removed.

PR #71 rewrites the game's text. It reaches Reddit once it is merged and uploaded.

Not yet checked on version 0.0.9: play by anyone other than the owner, the iOS and Android apps, the pinned share thread on a fresh daily post, a carved comment after a daily rollover, and the Monday rollover.

## Before submitting

- [ ] From an account that does not moderate the subreddit, play today's post on desktop and in the iOS and Android Reddit apps. Walk, reopen the post and check that your position and light are kept. Share one result, check it appears under the pinned comment, and confirm a second share is refused. [Demo verification](https://github.com/giolaq/lantern-cave/issues/6)
- [ ] With two accounts, check trail credit, a lamp left and taken, and the first-finder bonus, and note the scores.
- [ ] Get 5 to 10 real players. Note how long they take to light their first tile, how long they play, and whether they notice lamps and trails. [Onboarding](https://github.com/giolaq/lantern-cave/issues/8), [Playtest](https://github.com/giolaq/lantern-cave/issues/7)
- [ ] After a daily rollover, check the carved comment on the post card and whether the daily goal warmed today's lanterns.
- [ ] After the rollover at 00:00 UTC on Monday 7 December (4 pm PT on Sunday), check that the weekly map post appears and replays the week, and save its link.
- [ ] Remove the week-wipe menu item, or limit it to the test subreddit, before the app is listed publicly.
- [ ] Freeze the code. Choose the demo post and open it from an account that does not moderate the subreddit after the rollover. Check that judges can reach every link, including the [developer listing](https://developers.reddit.com/apps/lantern-cave), which signed-out visitors could not see on 20 November.
- [ ] Submit on Devpost with the description below, the app listing, the test subreddit and the playable post. The video and a public repository link are optional. [Official rules](https://redditgameofday2026.devpost.com/rules)

## Tagline

Every day your subreddit lights a little more of a cave none of you can map alone.

## Description

Lantern is a daily game in which a whole subreddit explores one dark cave together.

Each day you carry a lantern with a set amount of light. Every tile nobody has walked yet burns some of it, and any trail someone has already lit costs nothing. The more people play, the further everyone gets, because your steps today are a free road for whoever comes after you. You score each time someone walks a trail you lit. A deeper region opens at 00:00 UTC every day, and a new cave begins every Monday.

### A day in the cave

You tap a tile to walk there. On your first visit a marker points at the nearest dark tile, so the first tap shows you how light works.

Your lantern's flame leans toward the day's relic. The day is split into four six-hour watches, and the first explorer to reach the relic in each watch gets a bonus, so players in every time zone have a chance. Once someone finds it, a smaller silver echo wakes somewhere else in the region for the explorers who arrive later.

Deep water burns twice the light until someone has crossed it, which makes the cheaper route a real choice. Oil flasks refill your lantern, three deeds a day add score, and when your light runs low the game tells you what you can still reach.

You can leave a sign from a fixed list of phrases such as "Relic this way" or "Dead end". Anyone who passes can kindle it, which gives them 1 light and gives you score.

### Playing with people who aren't online

Lantern is built for a place where people visit at different times. Every trail you light stays on the shared map and pays you back when others use it. Before you stop, you can leave the light you have left in a lamp on your tile. The next explorer who reaches it takes the light and can push further than you could, and you are thanked on your result card. A lamp left at night helps whoever comes first the next morning.

The subreddit also shares a daily goal. If players light 40% of the day's region together, every lantern holds more light the next day.

The comment section is part of the game too. Each day the most upvoted comment on yesterday's post is carved at the new entrance, so the best warning or tip greets everyone who enters.

### Made for Reddit

Each subreddit has its own map. Other explorers stand on it as their Snoovatars, and they appear again on the leaderboard and the weekly map post. Players earn rank titles from Wanderer to Lamplighter, which the game shows as subreddit flair, and the result card offers to join the subreddit.

You can share one result a day. It goes as a reply under a comment the app pins on the daily post, so the top-level comments stay free for conversation. The card never reveals where anything is. Its 🧭 line shows the order of your day instead: dark tiles, free trails, flasks, the relic and lamps, so no two cards look the same.

Every Monday a map post replays the past week's cave region by region, with who found each relic, the top explorers and the most-kindled sign.

### Something new each day

Each region has its own look, such as crystals, flooded galleries or cave paintings, and three themes rotate by date: The Cave, The Night Forest and The Undercity. Each theme has its own art, region names and sound. Quiet subreddits get 60 light instead of 30, so a small community still makes progress.

The cave is generated from a secret seed that stays on the server, and the server checks every step. The game only ever sends players the tiles they have revealed.

Lantern is built with Devvit Web, TypeScript, Hono and Redis. The isometric renderer is drawn by hand on a canvas, and the sound is synthesised with Web Audio.

The whole project was made during the hackathon. The first commit is from 13 November 2026.

## Video

The video is `submission/lantern-video.mp4`: 57 seconds at 1280 by 720, with captions and no audio, recorded from the local preview. It still needs to be uploaded publicly to YouTube or Vimeo for the form. The rules ask for footage of the game running where it was built for, so a short clip recorded in the Reddit app would make it stronger.

| Time   | Shot                                                          | Caption                                                             |
| ------ | ------------------------------------------------------------- | ------------------------------------------------------------------- |
| 0–3s   | Title card                                                    | "Lantern: a daily cave your whole subreddit maps together"          |
| 3–7s   | The post card with the carved comment and the daily goal      | "Every day, a whole subreddit explores the same dark cave."         |
| 7–14s  | A new explorer's first steps, with the light counter dropping | "Light only burns in the dark. Trails anyone has lit are free."     |
| 14–20s | Walking another explorer's lit trail                          | "Walk someone's trail for free. They score when you do."            |
| 20–26s | Reaching the relic: "First to the relic!"                     | "The flame leans toward the relic. Every watch has a first finder." |
| 26–31s | Leaving a lamp with 15 light                                  | "Out of steps? Leave your light in a lamp."                         |
| 31–36s | A second explorer taking it up: "+15 light"                   | "The next explorer picks it up and carries it deeper."              |
| 36–41s | The result card with the lamp credit and the share preview    | "Share your day without giving away the route."                     |
| 41–53s | The weekly map post replaying region by region                | "Every Monday, the map shows what we lit together."                 |
| 53–57s | End card                                                      | "Built with Devvit Web for Reddit's Game of the Day"                |

## Screenshots to take

1. The post card in the feed, as a new player sees it, with the map of today's trails
2. A first visit with the marker on a dark tile
3. A busy map with Snoovatars, signs, a lamp and deep water
4. The result card with trail credit and the share preview
5. The pinned share thread with several route cards under it
6. The weekly map post
7. The three themes side by side

## Earlier rehearsal (20 November 2026, version 0.0.1.12)

A signed-out reader could open the [test subreddit](https://www.reddit.com/r/lantern_cave_dev/new/) and saved daily posts such as [Day 3, The Flooded Gallery](https://www.reddit.com/r/lantern_cave_dev/comments/1xz0h7t/lantern_day_3_the_flooded_gallery/), but a clean signed-out Chrome profile hit Reddit's human check before the game loaded. The [developer listing](https://developers.reddit.com/apps/lantern-cave) told signed-out visitors they could not see the app's details. An offline run of the server's route handlers covered install, the daily reset, the Monday rollover, saved progress, one share in the right discussion and the map post links (`node --experimental-test-module-mocks tools/check-demo-path.mjs`). All of this predates the changes listed above and should be repeated on the final build.
