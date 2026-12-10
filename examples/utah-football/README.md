# Utah Football Wrapped

This University of Utah prospect demo covers the 2026 regular season. The fictional fan, Alex Taylor, saw five of the seven home games, all wins, and 220 Utah points. The featured game is Utah’s 28–20 win over BYU at Rice-Eccles Stadium. The finale opens Utah’s 2027 football season ticket renewal page. [Schedule](https://utahutes.com/sports/football/schedule/2026) · [BYU game recap](https://utahutes.com/news/2026/11/7/football-no-3-utah-moves-to-9-0-with-rivalry-win-over-no-9-byu) · [2027 renewals](https://app.utahutes.com/2027FBRenewals)

## Open the local review

```sh
npm run football:build -- examples/utah-football/packet.json --overview examples/utah-football/overview/overview.json
PORT=3483 npm run dev -- --site=football:utah-2026
```

- [Fan recap](http://localhost:3483/college-football/)
- [Athletics overview](http://localhost:3483/college-football/for-schools.html)
- [Quote form](https://suu.builtbyaether.com/college-football/pricing.html)
- [Editable workbook-format packet](packet.json)

## Sources and release decisions

| Scene | Review selection |
| --- | --- |
| Identity and venue | Utah’s Circle & Feather secondary mark appears throughout the preview, with the outlined version on dark backgrounds and the helmet. Rice-Eccles archive photos anchor the cover, Loadout and finale. [Utah Athletics brand guide](https://s3.us-east-2.amazonaws.com/sidearm.nextgen.sites/utahutes.com/documents/2026/6/5/ATH_2024-25_Branding_Guide.pdf#page=7) · [Rice-Eccles Stadium photographs](https://utahutes.com/facilities/rice-eccles-stadium/3) |
| Opening and chapter cuts | Utah Football’s BYU film provides the Rice-Eccles aerial, team entrance, Braden Pegan’s go-ahead catch, the late crowd reaction, and Devon Dampier’s fourth-quarter touchdown. The TCU team film supplies an additional defensive angle. The Fan Cave TV plays a separate silent 16:9 edit. [BYU team film](https://www.youtube.com/watch?v=fYysU8Hrk1Q) · [TCU team film](https://x.com/Utah_Football/status/2125424240015085852) |
| Audio | The Utah Fight Song plays under the recap. ABC’s call of Pegan’s touchdown starts over “The Moments,” and the call of Dampier’s run begins when the film resumes. [Fight song recording](https://www.youtube.com/watch?v=4sev2cBlMwQ) · [ABC calls via Big 12 Conference](https://www.youtube.com/watch?v=Fkp7TM1YuFw) |
| Athlete cards | Devon Dampier, Wayshawn Parker, Braden Pegan, and Jackson Bennee use official roster imagery and statistics through November 27. The Jackson Bennee action photo is from 2025 and is identified in the media credits. [Regular-season statistics](https://utahutes.com/documents/download/2026/11/28/_12__Utah_Season_Stats_11.27.26.pdf) |
| Gameday Loadout | J. Dawg with Special Sauce, Snowie Shaved Ice, and a FatBoy Ice Cream Sandwich with vendor imagery. The Rice-Eccles map lists J. Dawgs and Snowie, and a separate stadium guide lists FatBoy. Confirm which products are offered at the intended game or campaign date. [Rice-Eccles concessions map](https://utahutes.com/documents/download/2024/8/21/2024_Concessions_Locations_and_Water_Bottle_Filling_Locations_RES.pdf#page=1) · [Stadium food guide](https://thestadiumreviews.com/resources/food/rice-eccles-stadium/) · [J. Dawgs](https://www.jdawgs.com/) · [Snowie image](https://www.shavedice.university/blank) · [FatBoy](https://fatboyicecream.com/fatboy-vanilla-ice-cream-sandwich/) |
| Featured win | The 28–20 score, BYU’s royal-blue alternate helmet with a white oval Stretch Y, and Big 12 Conference highlights of Dampier’s four-touchdown game. The royal shell is the preview choice. [BYU alternate helmets](https://byucougars.com/news/2021/03/1/byu-football-announces-two-new-helmet-designs) · [Big 12 highlights](https://www.youtube.com/watch?v=Fkp7TM1YuFw) |
| Post of the Season | Utah Football’s November 28 post celebrating 12–0, using the cover image and the same December 10, 2026 embed snapshot for both counts (1,856 likes and 16 replies). [Original post](https://x.com/Utah_Football/status/2126559131612086580) |
| Coach and shop | Morgan Scalley’s official headshot appears on the incoming call and in the labeled silent sample. The school can replace it with a vertical message and captions. The gear screen offers a pennant, hoodie, and cap from the official shop. [Coach profile](https://utahutes.com/staff-directory/morgan-scalley/147) · [Utah Red Zone football shop](https://www.uredzone.com/search?shop-collection=Football) |

The demo is for local review. Gameday Photos, Season Honors, and Game Day Heroes are on hold for prospect demos. Before fan release, confirm marks, media and sponsor permissions, coach recording, final ticket destination and audience with Utah Athletics. The [team intake checklist](../../docs/team-intake.md#utah-football-prospect-demo) identifies the existing fields. The [recipient handoff](../../docs/team-intake.md#separate-recipient-and-activity-handoff) applies to real attendance data.

## Edit the film

The [Utah edit manifest](../../tools/football-intros/utah-2026.json) records the source links, in and out times, and portrait framing. Save the BYU and TCU team masters as `utah-byu-team.mp4` and `utah-tcu-team.mp4` under `.intro-media/utah-2026/sources/`, then run:

```sh
node tools/football-intro.mjs preview tools/football-intros/utah-2026.json
```

The film opens on 65 frames before the title break and 42 frames after it. The workbook uses the generated MP4, WebP motion fallback and frame sheets. The 31-frame chapter cuts can share the same files as the opening and featured-win inserts. The two call MP3s use source ranges 02:03.650–02:09.600 and 03:28.960–03:33.960 from the linked highlights, with fades after the calls. Confirm the footage and recording permissions before substituting approved masters and using `assemble`.
