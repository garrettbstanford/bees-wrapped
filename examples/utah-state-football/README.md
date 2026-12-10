# Utah State Football Wrapped

This prospect demo covers Utah State’s first Pac-12 season, using a fictional ticket holder who attended four of the six home games. The recap shows three wins and 102 Aggie points across those games. The closing action points to Utah State’s 2027 ticket announcement. In the story, the venue is Maverik Stadium. Its Jim Laub Family Stadium name takes effect January 1, 2027. [2026 season statistics](https://utahstateaggies.com/sports/football/stats/2026) · [2027 ticket announcement](https://utahstateaggies.com/news/2026/12/8/utah-state-announces-updates-to-2027-football-schedule.aspx) · [Venue naming announcement](https://utahstateaggies.com/news/2026/8/31/football-new-era-utah-state-announces-jim-laub-family-stadium.aspx)

## Open and edit

The full local review packet is in `.football-intake/utah-state-2026/packet.json` with the game-camera reel, athlete, coach, food, social and fight-song media. The [versioned packet](packet.json) builds on a clean checkout with the licensed stadium opener, opponent marks and number-card placeholders. The private review media stays in the ignored intake folder.

```sh
npm run football:build -- examples/utah-state-football/packet.json
npm run dev -- --site=football:utah-state-2026
```

Point the same build command at the full local review packet to see the reviewed media. For school collaboration, use the [private workspace](../../tools/workspace/README.md). Prepare the draft from the latest exported revision. The editor can adjust results, media, chapters, and the ticket action and rebuild a private preview. Gameday Photos, Season Honors, and Game Day Heroes are on hold. Aether can refresh the archived box-score import when a game or score changes.

## Hosted review

Run `npm run deploy:usu` to build and publish the full local review packet. To publish the versioned Maverik Stadium sample, use `npm run deploy:usu -- --sample`. Both use the same school domain and [private release storage](../../README.md#byu-football-wrapped).

After the [gated rollout](../../README.md#private-team-demos), share `https://usuwrapped.builtbyaether.com/` with reviewers and give them the four-digit Utah State code. Use `npm run demo:code -- usu --show` on the machine that created the current code. Successful entry establishes a browser session for the recap and its media. The previous `?preview=` invite is retired by this rollout.

## Sources and preview choices

| Chapter | Utah State demo |
| --- | --- |
| Opening, branding and finale | Licensed Maverik Stadium archive photo and a short H.264 move with an animated WebP fallback. The light U-State mark comes from Athletics’ dark-background site artwork and the navy mark is used on the white helmet. [Venue photo and attribution](https://commons.wikimedia.org/wiki/File:Merlin_Olsen_Field_at_Maverik_Stadium.jpg) · [Brand guide](https://www.usu.edu/brand/standards/logos/sub-brands/files/USU_Athletics_VIG.pdf) |
| Opening film | The private recap starts with field-level footage of Utah State flags and fire jets at Maverik Stadium, followed by Kaina Watson’s catch. A single cut follows each of “The Games”, “The Moments” and “The Memories.” James Jennette’s fumble recovery leads into the closing titles and kickoff. The two main plays run 1.25 seconds each. [Stadium footage](https://x.com/USUFootball/status/2110143649350885605) · [Opening edit](../../tools/football-intros/utah-state-2026-opening.json) · [Source timecodes](../../tools/football-intros/utah-state-2026.json) |
| Chapter cuts and Fan Cave | The five team-shot cuts also play one at a time between Points You Saw and Trading Cards, Jersey and Loadout, Loadout and Featured Win, Featured Win and Fan Type, and Fan Type and Post of the Season. The Fan Cave television loops the same five plays in a silent widescreen edit. [Utah State Football Senior Day edit](https://x.com/USUFootball/status/2128228613816487938) |
| Attendance and featured win | The six home-game rows use official opponent marks, and the 37–31 Senior Day chapter uses the Texas State mark. The score scene works with the video unavailable. [Schedule and opponent marks](https://utahstateaggies.com/sports/football/schedule/2026) · [Game recap](https://utahstateaggies.com/news/2026/11/29/aggie-football-celebrates-senior-day-with-offensive-explosion-in-37-31-win-over-texas-state.aspx) |
| Trading cards | Six cards use official season totals. James Jennette’s card uses Scott Eklund’s field-level photo from the Washington game, with his jersey name and number visible. [Athlete and product sources](sources.json) · [Washington game gallery](https://gohuskies.com/galleries?gallery=6524) · [Box-score mapping](box-scores.json) |
| Gameday Loadout | Dirty Soda, a transparent cutout from Utah State’s photograph of a blue scoop in a branded Aggie Ice Cream cup, and Chester’s product photograph of bone-in fried chicken. The stadium guide confirms Swig and Chester’s as vendors. [Gameday guide](https://utahstateaggies.com/sports/2025/8/18/football-ticket-information.aspx) · [Utah State photo via Utah Public Radio](https://www.upr.org/utah-news/2022-06-22/aggie-ice-cream-day-celebrates-100-years-of-business-for-usu-based-creamery) · [Chester’s photo](https://e6vgawiyfca.exactdn.com/wp-content/uploads/bone-in-chicken.webp?strip=all) |
| Post of the Season | The first Pac-12 win graphic, with 430 likes and 14 replies from the same December 8, 2026 snapshot. [Original post](https://x.com/USUFootball/status/2108780820416917794) · [Official embed metadata](https://cdn.syndication.twimg.com/tweet-result?id=2108780820416917794&token=54xhpmyaqt) |
| Coach and merchandise | Bronco Mendenhall’s official headshot appears in the labeled silent sample and on the incoming call. The circle centers on the middle of his mouth using the `51% 37%` focus setting. The demo links to a Nike autograph football, a Nike ripstop cap, and a cow-print blanket. [Coach profile](https://utahstateaggies.com/staff-directory/bronco-mendenhall/685) · [Official shop](https://shop.utahstateaggies.com/) |
| Fight song | “Hail the Utah Aggies,” sourced from the video Utah State Athletics embeds on its traditions page. The stereo MP3 crossfades into the opening drums one beat after the final hit. The player loops from 1.27 to 63.374 seconds. [Utah State traditions](https://utahstateaggies.com/sports/2018/6/19/aggie-traditions.aspx) · [Source recording](https://www.youtube.com/watch?v=LTarexsffbw) |

For release, Utah State can confirm or replace the chosen assets, ticket destination, and chapter choices in the workspace. A real coach message needs the school’s recording and captions. The stadium opener is available as an alternative to the game film. Sponsor placements are optional. Real recipient records use the [separate recipient handoff](../../docs/team-intake.md#separate-recipient-and-activity-handoff).
