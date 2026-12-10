# Football campaign setup for Aether

Use this flow for a signed football program's first recap or its next season. The school submits or confirms its branding, campaign and ticket details in the [private workspace](../tools/workspace/README.md). Aether supplies the research and production work. Keep the [team intake checklist](team-intake.md) as the source for field formats and the separate recipient handoff.

## Prospect demo

> Time to build our next demo.

Follow the [Division I football prospect queue](launch/d1-football-prospect-queue.md) when the prompt omits a school. A named school takes priority. Use the newest completed regular season unless the request names a season, verify the next ticket action, and keep the recap in private review.

Leave Gameday Photos, Season Honors, and Game Day Heroes out of new demos while those chapters are on hold. Set `chapters.eventPhotos` and `chapters.gamedayHeroes` to No, and leave Honors empty. The attendance list and Points You Saw stay in the recap.

1. **Research and source.** Use the official schedule and box scores, current athletics identity, stadium name for the season, athlete roster and stats, gameday traditions, one completed win, and the next official ticket or interest destination. Use the source collector for athlete imagery and merch. Save source, credit and release status with the assets. Use the [Utah State test run](../examples/utah-state-football/README.md) as an example.
2. **Build the fictional fan’s story.** Fill the existing tables using plain text and the workbook headers. Use the venue motion or text opening and the labeled silent coach sample while the school’s recording and footage are pending. Use verified social counts, approved partner placements, and game-level stats when available for the relevant chapter. Build from the packet and prepare a private workspace draft if edits are in scope.
3. **Prepare the athletics overview.** Pair the fan demo with the customer-facing page that explains how an athletics department can get Season Wrapped for its own program. Use the [prospect overview checklist](#prospect-overview) to prepare the page and quote link.
4. **Verify and hand over.** Check the phone-sized cover, opponent marks on every attendance row and on the featured matchup, and the action photograph on each trading card. Open the Loadout on a cold visit and check the school food photos and branded Tailgate before revealing the picker. Verify space between the story header and Post of the Season title, and look for the real coach headshot before and after accepting the sample call. Start the recap and listen for the school fight song. Check the live ticket and shop destinations. For a workspace draft, save a representative edit, rebuild, and verify the updated preview. Return the working recap, athletics overview and quote link, source packet, and what the school needs to confirm. Mark the queue row built once both the recap and the overview paths work.

### Prospect overview

Start from the [SUU athletics overview](../public/college-football/for-schools.html). It shows the recap from a buyer’s perspective and leads to **Get a quote**. Use the [team-neutral Season Wrapped page](../public/season-wrapped/index.html) as the companion page when a school-branded overview is outside the demo scope.

- **Make it specific to the program.** For a school-branded overview, use the demo’s approved school name, mark, colors and stadium art. Show two or three finished scenes from that demo, such as the attendee’s season, a featured play, and the next ticket action. Explain what a fan sees and what the athletics department can customize.
- **Show how the school gets it.** Explain that Aether prepares the first draft, the school reviews the look and chapters, and the final recap uses the program’s approved fan data and ticket destination. Point **Get a quote** to the [shared quote form](../public/college-football/pricing.html), where the school can choose screens and describe requests.
- **Pair and test the links.** Open the recap and overview on a phone. Check that a school-specific **View demo** opens the correct recap and **Get a quote** opens the form. Include both customer-facing links in the handoff. Keep private demo invitations in the direct handoff or behind the same access as the recap. Confirm school branding if the requested scope includes a branded overview. [Team branding intake](team-intake.md#coach-message-finale-and-launch-approval)

Save the overview draft alongside its captured WebP screens in the private review folder. Use an `overview.json` with an `intro` paragraph and a `scenes` array with two or three entries. Each entry needs an `image` filename, a short `label`, and descriptive `alt` text. Capture the screens from the built demo with a fictional fan. Run `npm run football:build -- <packet.json> --overview <overview.json>` to build the recap and `/college-football/for-schools.html` together. The **?** on the recap opens the overview. For the BYU media review, pass the same `--overview` option to `node tools/football/build-byu-review.mjs`.

The current BYU review uses `.intro-media/byu-2026/overview/overview.json`. The Utah State review uses `.football-intake/utah-state-2026/overview/overview.json` with the packet in the parent directory.

## Paste this prompt

> We signed **[school name] football** for **[season]**. Use the intake for **[campaign ID or packet path]** and follow `docs/football-campaign-flow.md`. Keep the school's confirmed inputs. Research, select and build the athlete cards, Gameday Loadout, merch, opening and featured win. Add a labeled coach-call sample if the coach upload is still pending. Inspect the working mobile recap and return the review link, source references and the short list of items still needing school confirmation. Keep recipient records in the private handoff. Publish only to the destination I authorize.

## How to run it

1. **Start with the school packet.** Open the current workspace draft, or use the supplied packet and media. Confirm the school, sport, season cutoff, exact mark and color variants, ticket destination, and who signs off. Use the same approved primary mark in the header, opening, loading, favicon, helmet, jersey, gear, share art, and finale when those surfaces call for a school emblem. Use an approved horizontal or contrast variant if specified. Use the program's official schedule and cumulative stats to fill missing public results. Preserve the school's corrections. Keep postseason results separate until verified.
2. **Research the assets in the order below.** Save an official source URL, credits and permission status with each selected item. The school can supply a few approved highlight clips or a media-library link if available. Aether can do the initial selections independently.
3. **Run the source collector from reviewed pages.** Create a JSON array like [BYU's real example](../examples/byu-football/sources.json). An athlete entry uses `id`, `kind: "athlete"`, `name`, and `page`. Add `image` or `portrait` when you have verified better direct image links. A merch entry uses `id`, `kind: "merch"`, `page`, and an optional short `title`. Save the results outside the public directory. The tool checks HTTPS, metadata, athlete name and image responses, copies athlete photo candidates for local review, and reports links that need manual selection. The product result's `title`, `page` and `image` map to the Merch rows. The athlete result's `imageFile` and `portraitFile` map to local Media rows, then to the athlete's `action` and `portrait` Media IDs after review.
4. **Put the selections into the existing packet.** Use the Media, Athletes, Loadout, Merch and Settings tables. For the workspace, export the current packet, put new files under its `media/` directory, then import the revised packet. The import checks the draft revision, stores only team media and builds a private preview. An Aether operator can enrich a submitted packet while it is in review. Preserve the school-confirmed inputs and keep publication as a separate action. For a static concept, use the existing football build instead.
5. **Walk the recap on a phone.** Start from the cover, play the opening, open a card, step through all three snack options, play the win, answer the coach call, and open the final ticket and merch links. Check logo contrast, crops, image loading, play-through or fallback, sample wording, readable CTA labels, and top-level URLs. Test the official product pages again before launch. Return the preview, unresolved media rights or missing inputs, and launch status. The operator handles any required approval before a fan release.

Load Aether’s prepared cut in `introVideo` before handing off the preview. The team can use it or upload its own finished video under **Story chapters → Hype Intro**. Confirm the draft plays the team’s chosen opening after Start. For a prepared intro with several usable camera angles, split the film around the title cards. Reuse short cuts at breaks between unrelated chapters and prepare a widescreen loop for the Fan Cave TV. Check each selected forward transition and the TV in both the picker and the completed loadout. [Opening and chapter excerpts](team-intake.md#opening-film-and-featured-win)

```sh
npm run --silent workspace:admin -- export <campaign-id> .football-intake/<campaign-id>
node tools/football/source-media.mjs <sources.json> .intro-media/<campaign-id>/candidates
npm run --silent workspace:admin -- prepare <campaign-id> .football-intake/<campaign-id>/packet.json
npm run football:build -- <standalone-packet.json>
```

Run the source collector for research and either workspace prepare or the standalone build for delivery. Use the coordinator link already issued for the workspace.

| Chapter | Aether sources and prepares | Fallback |
| --- | --- | --- |
| Opponent marks | Fill the draft’s empty mark slots from the [local school logo cache](#school-logo-cache). Use the official athletics mark for every opponent in Games. Check contrast on the dark matchup scene. | Resolve unmatched names against the schedule, opponent site, or conference media guide. Initials cover an unavailable attendance mark. |
| Athlete cards | Select 4–8 athletes from the official season roster and stats. Match name, number, position, season and uniform. Find a sharp action photo and an official portrait from the school media library or a licensed photographer. Check that the athlete fills the 4:5 card crop at phone size. Attribute each file and verify both faces and jersey numbers by eye. | Choose another eligible athlete with a verified action photograph if the selected athlete’s photo is unavailable. |
| Gameday Loadout | Pick up to three concessions confirmed by the school's dining menu, stadium guide, store or original reporting. Source real food photographs and export a WebP or PNG, with transparency where the original or a photo cutout supports it. Choose the real stadium and use shared gear with the school mark. | Use an approved photographed shared item if an actual school or vendor photo is unavailable. |
| Merch | Find the school-run or officially linked store. Select up to three distinct current products and verify direct purchase links and image delivery. Existing merch paths can use a store collection or product pages without copying prices into the recap. | Link the school-approved official store while product picks are pending. Skip merch if the school has no appropriate store. |
| Opening and featured win | Start with the team’s postgame edits on X, Instagram and YouTube. Favor shots from the team’s field cameras and check whether the post uses a broadcast feed. Choose catches, runs, turnovers and immediate celebrations that stay sharp through a portrait crop. Use the [video workflow](../README.md#football-recap-video-production) to trim score graphics, text slates and effects. Save the source, credit and in/out time, and review the portrait export and fallback on a phone. Set the separate official featured-win embed. | Use a clean broadcast replay when it is the strongest angle available. Without usable game footage, render a short move from the approved stadium photo using `node tools/football/stadium-opener.mjs <photo> <output-folder>`. The featured-win score can carry the chapter without the embed. |
| Coach message | Source the current head coach’s official headshot, center the incoming-call circle on the middle of the mouth, and ask the school for a 9:16 recording. Use the approved coach name, poster and WebVTT captions. | Set `coachMessage.preview` to `animated` during review. The headshot appears on the incoming call and on the labeled sample. A real upload replaces the sample. |
| Fight song | Find the school’s published fight song or marching band recording. Use the best available source, trim lead and trailing silence, and register the stereo MP3 in `music.track` with recording credit, source and release status. Verify playback at the start and listen through the loop seam for a gap. | If no review recording is available, document the missing source and play the shared soundtrack until the school can provide one. |

## School logo cache

Run the collector against the [Division I football queue](launch/d1-football-prospect-queue.csv). It stores transparent PNG and WebP marks and a source manifest under `.football-intake/d1-logo-library/`. For each new demo, run the second command before building or preparing the packet.

```sh
python3 tools/football/cache-school-logos.py
node tools/football/fill-demo-logos.mjs .football-intake/<campaign-id>/packet.json
```

The fill command preserves existing selections, copies the marks used in the draft into its `media/` folder, and lists unmatched schools for review. Compare each cached mark with the current athletics brand kit. Replace any outdated or disputed mark and confirm approved usage through the existing Games, Settings and Media entries before fan release.

## BYU validation

The [BYU packet](../examples/byu-football/packet.json) demonstrates the live concept, with the Stretch Y, original snack illustrations, official-store merch, the text-only opening, the official Notre Dame embed, the coach sample, and real athlete photos. The local full review has the broadcast highlight edit and the actual snack photo cutouts. The BYU source manifest was run against eight athletes and three products. See the [BYU research packet](launch/byu-football-2026-research.md) for source and clearance details.
