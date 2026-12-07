# Football campaign setup for Aether

Use this flow for a signed football program's first recap or its next season. The school submits or confirms its branding, campaign and ticket details in the [private workspace](../tools/workspace/README.md). Aether supplies the research and production work. Keep the [team intake checklist](team-intake.md) as the source for field formats and the separate recipient handoff.

## Paste this prompt

> We signed **[school name] football** for **[season]**. Use the intake for **[campaign ID or packet path]** and follow `docs/football-campaign-flow.md`. Keep the school's confirmed inputs. Research, select and build the athlete cards, Gameday Loadout, merch, opening and featured win. Add a labeled coach-call sample if the coach upload is still pending. Inspect the working mobile recap and return the review link, source references and the short list of items still needing school confirmation. Keep recipient records in the private handoff. Publish only to the destination I authorize.

## How to run it

1. **Start with the school packet.** Open the current workspace draft, or use the supplied packet and media. Confirm the school, sport, season cutoff, exact mark and color variants, ticket destination, and who signs off. Use the same approved primary mark in the header, opening, loading, favicon, helmet, jersey, gear, share art, and finale when those surfaces call for a school emblem. Use an approved horizontal or contrast variant if specified. Use the program's official schedule and cumulative stats to fill missing public results. Preserve the school's corrections. Keep postseason results separate until verified.
2. **Research the assets in the order below.** Save an official source URL, credits and permission status with each selected item. The school can supply a few approved highlight clips or a media-library link if available. Aether can do the initial selections independently.
3. **Run the source collector from reviewed pages.** Create a JSON array like [BYU's real example](../examples/byu-football/sources.json). An athlete entry uses `id`, `kind: "athlete"`, `name`, and `page`. Add `image` or `portrait` when you have verified better direct image links. A merch entry uses `id`, `kind: "merch"`, `page`, and an optional short `title`. Save the results outside the public directory. The tool checks HTTPS, metadata, athlete name and image responses, copies athlete photo candidates for local review, and reports links that need manual selection. The product result's `title`, `page` and `image` map to the Merch rows. The athlete result's `imageFile` and `portraitFile` map to local Media rows, then to the athlete's `action` and `portrait` Media IDs after review.
4. **Put the selections into the existing packet.** Use the Media, Athletes, Loadout, Merch and Settings tables. For the workspace, export the current packet, put new files under its `media/` directory, then import the revised packet. The import checks the draft revision, stores only team media and builds a private preview. An Aether operator can enrich a submitted packet while it is in review. Preserve the school-confirmed inputs and keep publication as a separate action. For a static concept, use the existing football build instead.
5. **Walk the recap on a phone.** Start from the cover, play the opening, open a card, step through all three snack options, play the win, answer the coach call, and open the final ticket and merch links. Check logo contrast, crops, image loading, play-through or fallback, sample wording, readable CTA labels, and top-level URLs. Test the official product pages again before launch. Return the preview, unresolved media rights or missing inputs, and launch status. The operator handles any required approval before a fan release.

```sh
npm run --silent workspace:admin -- export <campaign-id> .football-intake/<campaign-id>
node tools/football/source-media.mjs <sources.json> .intro-media/<campaign-id>/candidates
npm run --silent workspace:admin -- prepare <campaign-id> .football-intake/<campaign-id>/packet.json
npm run football:build -- <standalone-packet.json>
```

Run the source collector for research and either workspace prepare or the standalone build for delivery. Use the coordinator link already issued for the workspace.

| Chapter | Aether sources and prepares | Fallback |
| --- | --- | --- |
| Athlete cards | Select 4–8 athletes from the official season roster and stats. Match name, number, position, season and uniform. Find a clear 4:5 action crop and an official portrait from the school media library or a licensed photographer. Attribute each file and verify both faces and jersey numbers by eye. | Use a confirmed portrait as the main image. Use school-color number art while actual images are in review. Never generate a likeness of a real athlete to fill a missing photo. |
| Gameday Loadout | Pick up to three concessions confirmed by the school's dining menu, stadium guide, store or original reporting. Look for a real item photo or commission an original illustration. Export a transparent WebP or PNG showing one whole snack without hands or background. Choose the real stadium and use shared gear with the school mark. | Use the school-color label for a known snack without an image or a shared item when no local option can be verified. |
| Merch | Find the school-run or officially linked store. Select up to three distinct current products and verify direct purchase links and image delivery. Existing merch paths can use a store collection or product pages without copying prices into the recap. | Link the school-approved official store while product picks are pending. Skip merch if the school has no appropriate store. |
| Opening and featured win | Use the [video workflow](../README.md#football-recap-video-production) and a school-cleared catch, run, crowd shot and celebration. Verify the cut around the ball in the portrait crop. Set the separate official featured-win embed. | Render a short move from the approved stadium photo using `node tools/football/stadium-opener.mjs <photo> <output-folder>` and fill the opening video and motion slots. The featured-win score can carry the chapter without the embed. |
| Coach message | Ask the school for a 9:16 recording from the coach. Use the school's approved spelling, an approved headshot or a still from the supplied video, and prepare the poster and WebVTT captions. | Set `coachMessage.preview` to `animated` during review. A real upload replaces it. The workspace drops the labeled coach sample on fan release if no recording exists. |

## BYU validation

The [BYU packet](../examples/byu-football/packet.json) demonstrates the live concept, with the Stretch Y, original snack illustrations, official-store merch, the text-only opening, the official Notre Dame embed, the coach sample, and real athlete photos. The local full review has the broadcast highlight edit and the actual snack photo cutouts. The BYU source manifest was run against eight athletes and three products. See the [BYU research packet](launch/byu-football-2026-research.md) for source and clearance details.
