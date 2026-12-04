# Season Wrapped team intake

Use one submission per team, sport, and season. Reuse an approved school brand kit across sports and supply sport-specific schedules, uniforms, players, and footage. The team submission contains the facts, copy, links, and finished media shared by everyone receiving that recap. Recipient records and activity exports go through a separate restricted handoff.

The main questionnaire covers the college football recap, using Southern Utah as the reference implementation. The supplemental sections cover the Salt Lake Bees recap, BYU donor and partner recap, and Bees Tote Studio in this repository.

## Google Form setup

Use the bold prompts as question titles. Mark core items required and ask teams to select which optional chapters and campaign services they want. Collect repeating records in a single workbook linked from the response, with separate tabs for Games, Athletes, Media, and Partners as applicable. A team can answer in one submission and link to one folder containing the workbook and final assets. Give each workbook row or file a stable ID and reference that ID in the response. Confirm the Aether project contact can open every linked item.

Suggested form description:

> Submit your team’s approved season information, finished artwork and media, and campaign preferences. Use one response per sport and season. Share a folder containing the files and a workbook for schedules, athletes, and other repeating entries. Keep individual fan, ticketing, transaction, and donor records in the separate data handoff arranged with your project contact.

| Form section | Question type | When to collect |
| --- | --- | --- |
| Team and campaign | Short answers, a feature checklist, and a folder link | Every submission |
| Branding and venues | Short answers, multiple choice, and the Media tab | Every submission |
| Schedule and results | Games tab link or confirmation that the tab is in the folder | Every attendance recap |
| Opening, highlight, cards, jersey, coach message, and finale | Feature choices and conditional prompts, with files referenced by name | For selected chapters |
| Partners, outreach, and approvals | Short answers, checkboxes, and optional workbook tabs | For selected features, with final approval for every submission |
| Baseball, donor, or tote supplement | Product choice and the applicable extra fields | For those products |

Each optional group should allow a decision of **Use team files**, **Use the approved shared template**, or **Omit**, where the current implementation supports that choice. Record a specific decision for missing assets. The same media file may fill several slots if each crop and use is approved.

## Team and campaign

| Prompt | What the team supplies | Use |
| --- | --- | --- |
| **Which team and season is this for?** | Approved full display name, short name or acronym, mascot nickname, sport, and four-digit season year. Include exact spelling, punctuation, and capitalization. | Football `team`, `shortTeam`, `mascot`, `season`. Sport determines template. |
| **What team identifier should we use?** | Existing team ID or an approved lowercase, hyphenated slug. Keep it stable across seasons. | `slug` for naming exported files and seeding card selection. Pair with sport and season for handoffs. |
| **Where does the team play?** | Display name of the home stadium and city/region. Identify any other home or neutral venue in the schedule. | `venue`, `city` in the jersey chapter and share card. |
| **Who owns the submission and gives final approval?** | Name, role, work email, review contact, and the approvers for brand, media rights, athletes, sponsorship, and ticketing as applicable. | Campaign coordination. |
| **Which experiences should we include?** | Recap, opening film, attendance, athlete cards, jersey, featured win and video, fan type, coach message, standard or custom finale, and any partner placement. Confirm approved template use for each. | Scope and asset requirements. Several flags and per-chapter switches would need implementation. |
| **When and where should it launch?** | Target date and time zone, planned audience size/range and segments, distribution owner, host preference, and review deadline. For a custom domain, provide the hostname and DNS contact. For an app placement, provide app/platform, target screen or deep link, and integration contact. | Operational inputs for the options on the school and pricing pages. |
| **Where should fans go next?** | Final HTTPS tickets, renewal, or season-pass URL and exact CTA label, next-season display year, and approved availability copy with applicable dates. Add any requested alternate links or per-segment routing instructions. | `ticketsUrl` on the football recap. The shared finale derives year from season plus one. Standalone custom finale copy and advanced routing need separate wiring. |
| **How should we deliver and share it?** | Confirm sharing and allowed public content. For delivery support, supply channel (email, SMS, app, QR, or other), approved sender name and final message/creative, target date, public link/QR destination, and tracking requirements. | Campaign setup. Contact lists and recipient permissions belong in the separate handoff. |
| **Which data categories are available?** | Select fan profiles, tickets, passes, purchases, and/or web activity, and report whether they arrive ready in one file, in several files, or need matching. Supply data owner, supported join IDs, coverage dates, and export timing. | Scope only. The estimator lists these categories, and the football preview consumes a prepared demo recipient record. |

Sources: [football season configuration](../public/college-football/southern-utah.js), [school overview](../public/college-football/for-schools.html), [pricing choices](../public/college-football/pricing.html).

## Branding and venue art

| Prompt | What the team supplies | Use |
| --- | --- | --- |
| **What colors should the recap use?** | Approved web palette in hex with a bright UI accent, primary team color, deep shade, main background, and readable light ink. Optional approved fireworks colors in RGB. | `colors.accent`, `colors.red`, `colors.deep`, `colors.background`, `colors.paper`, `colors.fireworks`. The red slot is the primary color regardless of hue. Fireworks use RGB strings. |
| **Which marks should appear in the recap?** | Transparent primary emblem, horizontal wordmark, square icon/favicon, and optional alternate opening emblem. Supply approved light and dark variants, clear-space guidance, alt text, and any use restrictions. | `artwork.emblem`, `artwork.wordmark`, `artwork.openingEmblem`. The badge can fall back to the acronym in supported slots. The favicon and loading-screen art use separate fixed references today. |
| **What should the opening and attendance screens show?** | Approved vertical opening stadium image and optional separate vertical field crop for kickoff and attendance, with a safe area for titles and overlays. | `artwork.openingStadium`, `artwork.recapField`. The attendance backdrop has a bundled fallback. |
| **What venue art should we use for the standard finale?** | Approved nighttime panorama or vertical composition for the stadium background and, if layering fireworks behind the stands, an exactly aligned transparent foreground with the sky removed. | `artwork.stadium`, `artwork.stadiumForeground`. The stadium can also serve as the opening fallback. |
| **Are any shared visual elements changing?** | If requested, supply finished replacements for football art, scoreboard background and matching crowd masks, rivalry field plate and paired helmet masks, jersey wall and case, pack opening elements, or fan-type background, medallion, pointer, and icons. Include exact crop, transparent masks, and stacking instructions where needed. | `artwork.football` has a slot. Most other scene replacements are fixed template assets today. The built-in fan type labels and rules use existing art unless customized. |
| **Do you require custom typography or audio?** | Approved font files, weights, web use permission and fallback choice, or approval of bundled fonts. For custom audio, provide the finished loop-ready MP3, cue time, loop in/out times in seconds, fade preference, credits, and rights for recap and public sharing. Supply finished custom sound effects by cue if commissioned. | Intro music starts at `introMusicCue` when provided. The music path and loop settings, fonts, and effect library are shared runtime settings today. |

### Media tab

Use one row per asset or variant. Columns for the team are **Asset ID**, **Screen or placement**, **Final filename or download link**, **Variant or crop**, **Focal point if needed**, **Alt text or caption if needed**, **Credit**, **Source or rights holder**, **Approved uses**, and **Restrictions or expiry**.

Supply final sizes and crops for their intended screen. Use transparent PNG or WebP for marks and cutouts, WebP or JPEG for photography, and ready-to-play MP4 for standard clips. When a slot requires multiple formats or fallbacks, provide those finished files in the same folder. For canvas exports such as cards, jersey images, and share cards, site-local media is the reliable delivery format. Drive links serve as transfer links and are mapped to local filenames during setup. Record whether approvals cover private recaps, public share pages, downloadable images, distribution messages, and sponsor use. Supply approved captions or transcripts for spoken videos when applicable. Caption-display support is a separate implementation item where the player has no caption track.

## Schedule and results

**Upload the final schedule and scores.** Supply one Games row per played home game, with additional away or neutral games if eligible for the featured moment. Add any postponed, cancelled, or unplayed records with their final status for reconciliation. Keep unplayed records outside the published completed-season home list unless recap handling for those rows has been verified. The attendance denominator today includes every configured home row.

| Games column | Format or rule | Football setting |
| --- | --- | --- |
| Game ID | Stable, unique ID matching the ticketing/export key. Provide separate IDs for games on the same date. Date-only matching is a demo fallback. | `homeGames[].id` or `otherGames[].id` |
| Event date | Local game date as YYYY-MM-DD. A time or venue can be supplied for operations when required. | `homeGames[].date` or `otherGames[].date` |
| Opponent | Official display name. | `homeGames[].opponent` or `otherGames[].opponent` |
| Location | Home, away, or neutral, with venue if different from the default. Agree whether any neutral-site game counts as home. | Home rows populate `homeGames`. Eligible away and neutral rows populate `otherGames`. |
| Team and opponent score | Final numeric points in that order, including overtime. | `homeGames[].points`, `homeGames[].allowed`, `otherGames[].points`, `otherGames[].allowed` |
| Game status | Completed, postponed, cancelled, or unplayed, with explanation for revisions. Map completion to a Boolean for rows included in runtime. | `homeGames[].completed` or `otherGames[].completed` |
| Game tags and title | Mark rivalry, bowl, or major win where applicable. Supply official event or trophy title. | `homeGames[].rivalry`, `homeGames[].bowl`, `homeGames[].majorWin`, `homeGames[].title`, or `otherGames[].rivalry`, `otherGames[].bowl`, `otherGames[].majorWin`, `otherGames[].title` |
| Highlight media | Opponent helmet color and transparent logo, approved embeddable YouTube URL, and cropped poster asset ID if that game can be selected. | `homeGames[].opponentHelmet.color`, `homeGames[].opponentHelmet.logo`, `homeGames[].highlightsUrl`, `homeGames[].highlightsPoster` or `otherGames[].opponentHelmet.color`, `otherGames[].opponentHelmet.logo`, `otherGames[].highlightsUrl`, `otherGames[].highlightsPoster` |

Once the Games tab is joined with attendance IDs, the site computes games attended, attendance percentage, wins seen, points seen, and a quarters figure of four per attended game. Fan type is assigned using completed games, attendance, score margins, and featured/rivalry flags. The chapter is removed if no type qualifies. To customize fan types, supply names, final descriptions, icons, rule thresholds, tie-break order, missing-data behavior, and a share-use decision. Those rules currently live in the renderer.

## Opening film and featured win

- **Opening film.** Supply the approved finished vertical MP4 (`introVideo`), matching motion WebP fallback if used (`introMotionImage`), and an optional exact music entry time in seconds (`introMusicCue`). Supply audio and caption decisions with the final edit. A folder of raw shots still requires assembly. The template can open at kickoff when a film is omitted.
- **Featured win.** Supply a game ID (`highlight.id`, preferred) or date (`highlight.date`), the official title (`highlight.title`), and optional approved description (`highlight.detail`, present in the demo config and currently unused). The game must be a completed win with final scores. The runtime otherwise picks the latest rivalry win, then the latest bowl or major win, and removes the chapter if none qualifies.
- **Helmet branding and highlight video.** Supply the team helmet shell color and transparent decal (`helmet.color`, `helmet.logo`), the opponent’s equivalents, and the public, embeddable YouTube highlight and poster in the Games tab. Confirm the embed plays on the site. The score view can stand on its own. The college football renderer accepts supported YouTube URLs for this slot.
- **Optional chapter transitions.** For the featured win, provide finished incoming and outgoing vertical MP4 clips, matching still posters and finished frame sheets for playback fallback where used. Match the end frames to the chapters being joined. Map entry to `highlightTransition.video`, `highlightTransition.poster`, `highlightTransition.frames` and exit to `highlightExitTransition.video`, `highlightExitTransition.poster`, `highlightExitTransition.frames`. These are tied to the selected featured win and adjacent chapters in the current story.

## Athlete cards and jersey

**Who should be in the athlete card pack?** Supply one Athletes row per approved athlete. Provide a stable string ID (`athletes[].id`), exact display name (`athletes[].name`), jersey number as text (`athletes[].number`), position (`athletes[].position`), and up to three approved value/label stat pairs in display order (`athletes[].stats`). Supply a final action crop (`athletes[].action`) and roster portrait (`athletes[].portrait`) with optional focal point as two fractions from 0 to 1 (`athletes[].focus`) and zoom (`athletes[].cardZoom`). Include approved roster/profile URL (`athletes[].profile`), photo credit or link (`athletes[].actionSource`), stats source and reporting period, and permission for roster images, downloadable cards, and public sharing. The profile and action source URLs are provenance in the current config.

**What should the card and wrapper look like?** Approve the shared card layout and pack assets, or provide the finished foil wrapper (`artwork.cardPack`) and any replacement card back, opening plate, opening clip, and poster. The current artwork slot changes the wrapper image. The other pack assets are fixed references. For a campaign that supplies finished front/back cards, request separate drop-in support for those exports. The current template composites the player photos, stats, typography, and brand on canvas. The chapter requires an athlete pool and hides if the pool is empty. It draws up to three distinct athletes and currently reveals the first.

**Which jersey should fans customize?** Supply a finished, transparent, rear-facing blank uniform, aligned to the case; or approve the shared blank jersey. Confirm whether to preserve the image colors, the main jersey color, lettering and outline colors, sleeve stripes in display order, the use of the team emblem at the neck, and the default shirt number. For custom artwork, mark the name and number vertical anchors as fractions of case height. Settings are `jersey.artwork`, `jersey.preserveArtworkColors`, `jersey.color`, `jersey.lettering`, `jersey.outline`, `jersey.sleeveStripes`, `jersey.backNeckMark`, `jersey.defaultNumber`, `jersey.nameY`, and `jersey.numberY`. Provide a finished matching display case and trophy-wall background only when replacing the shared artwork. The current editor composites personalized lettering and share files in the browser.

## Coach message, finale, and launch approval

- **Would you like a message from the head coach?** Supply the coach's approved display name (`coachMessage.name`) and a portrait-oriented WebP or JPEG headshot (`coachMessage.headshot`) with room for a centered circular crop on the incoming-call screen. The call also reuses the team's opening stadium photo (`artwork.openingStadium`, with `artwork.stadium` as a fallback) over a solid dark background. If the name or headshot is omitted, the call uses a generic coach label or the background alone. Supply the final vertical MP4 with approved audio and framing (`coachMessage.video`), a matching poster image (`coachMessage.poster`), and English captions as a finished WebVTT file (`coachMessage.captions`). Fans slide to accept the call before the video plays. Confirm the speaker, media rights and approved audience, and send final copy for any requested headline change. The heading currently reads “A message for you.” Omit the video to omit the chapter. The internal `coachMessage.preview` flag is for silent sample footage with a visible preview label. Use the approved production take with preview mode off.
- **Which finale are we using?** Choose the standard team-branded finish or a custom scene. For custom, supply the official next-season headline/year, closing copy, venue photo with alt text and crop position, approved primary and accent colors, ticket label and availability text, and intended replay destination. If using the flag animation, supply a team-approved flag and finished WebM, Apple-compatible HEVC MOV, still, motion WebP, and fallback sheets when supporting the same playback paths as the reference. Supply alternative credits or sound if requested. The `finalePage` slot points to a site-local page assembled by Aether. The current custom finale has its own config, fixed media paths and audio, and an independently coded fireworks scene.
- **Which partners can appear, and where?** Supply display names, approved transparent logo files for the chosen background, alt text if distinct from the names, rank/order, requested chapter or placement, and approval/expiry. Where an integration includes links or copy, supply exact URL, label, disclosure, and campaign text. The football sponsor JSON currently holds ordered name/logo pairs. Its footer is disabled in the SUU recap. Additional placements and links require wiring. For sponsorship performance, use the donor and partner supplement.
- **Which pages use team branding?** Confirm whether the scope includes the school overview and pricing pages. If those are team-branded, supply approved school mark, square favicon, landing-page background crop, and any school-specific public copy. For custom sports, recap paths, or Aether-branding changes, provide the approved chapter list/order, segment names, final copy, and finished art for affected screens. The school overview and estimator are Aether templates with hard-coded preview branding. Estimator selections describe scope only.
- **Is everything approved for launch?** Confirm schedule and score cutoff, approved assets and exact display copy, correct athlete/opponent media, working destination links, credit text, permitted sharing surfaces, and a named final approver. For each missing item state the approved shared asset, omission, or revised delivery date.

Sources: [recap logic](../public/college-football/season.js), [loading assets](../public/college-football/loading-assets.js), [athlete pack](../public/college-football/athlete-pack.js), [jersey](../public/college-football/jersey.js), [custom finale](../public/college-football/finale/Back_In_2027.html), [partner manifest](../public/college-football/art/sponsors/partners.json).

## Separate recipient and activity handoff

The team form and its workbook can contain game IDs, event IDs, athlete IDs, fund IDs, aggregate results, and other season facts. Keep private records in an access-controlled recipient export or CRM/ticketing feed, alongside documentation for its join keys. Join on team, sport, season and stable entity IDs as applicable. Keep production recipient data out of the repository and static public site bundle.

| Experience | Recipient-side data and join |
| --- | --- |
| Football core | Opaque recipient ID (`fan.id`), optional display name (`fan.name`) and last name (`fan.lastName`), and deduplicated successful-entry game IDs (`fan.attended`). Join to the Games tab by game ID. Count entry for the attendee rather than treating purchases or duplicate scans as attendance. Optional approved athlete assignment joins `fan.cardId` to an Athletes row. Fan jersey edits are made in the player. |
| Baseball | Recipient ID, eligible attendance scans by game ID, season plan or pass and the displayed section/row/seat, entitlement or upgrade/redemption records by game and club, receipt/item/quantity if showing individual purchases, and explicitly collected player preference, survey answers, or confirmed MVP assignment if used. For any recap metric finalized upstream, also supply its verified value and definition. |
| Donor and partner | Authorized CRM recipient or household ID; approved salutation, display name, relationship/start year, supported fund and sport IDs, partnership ID, event attendance IDs, interests and confirmed motivation weights, former-athlete or legacy details, individual recognition and sharing preferences, assigned contact, thank-you message, and recipient-specific next step. Split household, contact, gift, or contract records according to access permissions. |
| Delivery | Recipient routing, delivery addresses or phone numbers if used, opt-in and suppression status, mailing segment, and private recap link mapping. Store separately from the team media packet. |

The current football and Bees sites are static previews using sample recipient content. The BYU demo also ships fictional CRM-like data to the browser. Production recipient storage, ingestion, and private link authorization remain implementation work. Keep sensitive records behind access controls independently of the story’s share settings.

## Salt Lake Bees baseball supplement

Request these items when reproducing the baseball experience. The Bees preview has season facts, fan examples, and share copy embedded in markup and JavaScript. A new season needs those bindings migrated to a data source to support repeatable intake.

| Chapter | Team inputs |
| --- | --- |
| Intro and brand | Team name, short name, season label, official wordmark, round logo/favicon, repeating light brand tile, mascot cutout, finished muted hit clip, venue/city, and approved music loop and cue points if changing the audio. |
| Season ticket and calendar | Plan and premium-area labels, approved ticket display rules, complete home-event calendar with stable game ID, date, opponent, game number when there are doubleheaders, and game status. Supply a crosswalk for promotional and ticketing event IDs. Ticket seat values and attended dates are recipient-side. |
| Attendance and seventh-inning scoreboard | Per-game home-team result and score, innings, playing time, home runs, runs, strikeouts, and units and counting rules. Approve copy and calculation rules for games, percentage, busiest month, wins seen, and extra or shortened games. |
| MVP | Approved athlete ID, name, jersey number, position, card front and back artwork or templates, approved action/roster image and credits if used, and exact heading/caption. Define eligibility and supply an approved player-selection rule or put the actual fan assignment in the recipient file. |
| Swig or concessions | Approved sponsor name and mark, promotional calendar and eligible game IDs, total per-game product volume in ounces and what counts toward it, and game IDs/counts for any near-target home-run claim. Identify the sponsor’s approved copy and credit. If keeping the animated product scene, supply the final transparent cup shell, front/back liquid or foam layers and matching ice media prepared to the scene’s alignment, or approve the existing assets. The large sales figure sums venue-wide sales at the games that fan attended. |
| Bobbleheads and giveaways | Promotion names, dates and game IDs, item/character names, approved captions, aligned transparent figure/body and separate head pieces, pivot position if animated, and any product/athlete/sponsor approvals. Confirm whether copy means attended a giveaway game or redeemed an item. |
| Diamond Club or hospitality | Official club/tier/product names, mapping from ticketing product IDs, eligible dates, and the definition of a paid, gifted, or upgraded visit. Recipient-level entitlement or entry belongs in the separate file. |
| Favorite moment | Approved Instagram reel embed URL and title, with embedding enabled. For a different video integration, supply a finished clip, poster, accessible title, and approved destination where used. |
| Fan type | Approved labels, descriptions, metric names, scoring rules and units, required evidence, tie-breaks/fallback, and any finished pennant or alternate design. Supply logo and approved sharing copy. The prototype's sample ratings should only be populated from verified or explicitly collected values if used with real fans. |
| Next season and sharing | Closing copy, next-season tickets link, approved stats to show publicly, the finished transparent-sky stadium composite and all four aligned blur layers if replacing the finale photo, and team/share branding. The current player animates fireworks and assembles the share image. |

Sources: [Bees story](../public/index.html), [calendar and finale](../public/slides.js), [Swig scene](../public/swig.js), [Swig assets and scene setup](../public/swig-data.js), [music setup](../public/sound.js).

## BYU donor and partner supplement

Use shared program and fund information from athletics/development, plus the separate recipient CRM handoff. Provide approved records tied to a season, sport, fund, project, partnership or event ID, so a recipient story can select matching content.

| Intake section | Team, athletics, or partner inputs |
| --- | --- |
| Program identity and media | Approved department/sport names and abbreviations, venues, wordmark, emblem, favicon, start/finale backgrounds, approved audio, and final photos for campus, venues, athletes, games, events, facilities, and recognitions that appear in the chosen chapters. For the media catalog include stable ID, filename, description or alt text, creator, source, license/permission, and credit. The current photo assignments and season text are partly fixed to BYU. |
| Scholarship funds | Stable fund ID, sport ID, type, exact name/short/plain name, reporting season, established year, honoree and lifetime years where applicable, eligible program description, athletes funded, graduates, GPA where approved, cumulative awards, and approved caveat about how pooled awards are made. |
| Capital projects | Project/fund and sport IDs, display names, percent funded and its as-of date, current phase, whether delivered/open, approved facilities and benefits, and each milestone title/date/status. Mark the next milestone and invitation eligibility. Include current project imagery and accurate language for goals and future work. |
| Athlete, recipient, and coach stories | Stable content ID and season/sport/fund IDs, content topic and format, approved attribution and quote, athlete or recipient name/year/major/hometown where cleared, supporting facts, coach name/role and goals, source, and permission for donor viewing and public sharing. Supply accompanying photos/credits and any restrictions on named-recipient stories. |
| Season and fund updates | Season highlights with dates and exact headlines by sport; approved program/fund progress facts, historic comparisons if supported, and matching imagery. Use documented funding and outcome language. |
| Paid partnership and activations | Partnership ID, company display name and logo, since year and reporting season, sports, contracted assets, verified numeric metrics and labels/denominators in priority order (the current metrics page shows the first three), activation titles/details/status, and next review/event date/title/body/photo. Include rights and reporting owner. |
| Events and contacts | Public/shared event catalog with stable IDs, dates, venues and approved descriptions/photos. Provide approved staff identity/signature and role for the contact catalog and a real portal or contact destination if wanted. The current send-note action is a placeholder. |
| Recognition, close and sharing | Approved shared copy, imagery, and recognition categories. Supply per-recipient recognition consent, individualized messages and next steps through the CRM handoff. Confirm public share permissions for individual content, event/recipient details, and partner imagery. The story engine filters shared pages using the demo preferences and per-content flags. |

Sources: [funds and partnerships](../byu/public/data/funds.js), [approved content](../byu/public/data/content.js), [media credits](../byu/public/data/media.js), [story templates](../byu/public/sections.js), [demo recipient records](../byu/public/data/donors.js). The earlier BYU football fan prototype is retained as reference and is outside the current BYU deployment.

## Tote Studio supplement

- **Bag model.** Supply final GLB with embedded textures, finished material maps including normal/bump detail if required, and the front oriented toward +Z or documented rotation. Identify body meshes, body/strap materials and desired colors, and whether recoloring is permitted. If the supplied model includes a base print, specify how it relates to the permanent rendered logo to avoid duplication.
- **Permanent branding.** Supply transparent center wordmark, favicon or round mark, and a finished repeating tile or full-bleed background. Specify approved printed size and position, usable blank patch area, and any no-placement areas.
- **Patch catalog.** One row per patch with stable ID, exact display label, transparent final PNG filename/link, list order, and brand permission. Confirm default selection and any required per-patch size, orientation, or placement exceptions. The current default is Terrace Club. The studio lays out selected patches using its existing decal logic.
- **Production substitution.** The bundled bag is a placeholder GLB and the app can generate a fallback bag and a fabric bump texture. Use approved final assets for a launch that requires a faithful product model. The tote config, patch selection default, and placement may need adjustment on model replacement. The studio currently takes patch selections interactively and consumes no fan export.

Sources: [Tote Studio setup](../tote/README.md), [patch catalog](../tote/src/data/patches.js), [tote configuration](../tote/src/config/toteConfig.js).

## Readiness for repeatable setup

A complete intake packet means the answers and approved files are ready for direct use. The goal is to fill the existing template by mapping fields and placing files, with common animation, layout, sharing, and deterministic stats running in the template. If a chapter’s graphics must be supplied fully rendered, collect those exports and give that chapter a direct asset slot before committing to it. Document whether to accept template behavior or omit the chapter whenever a ready-to-use asset is unavailable.

| Surface | Work needed for a configuration-only handoff |
| --- | --- |
| College football | Move team-specific loading/preload paths, favicon, school pages, and custom finale defaults into configuration. Generalize per-chapter choices if the campaign needs them. Handle fully rendered card assets or personalized jersey outputs through explicit asset slots if the campaign requires them. Existing jersey and athlete compositing, scoreboard effects, and fireworks are procedural runtime behavior. |
| Baseball | Bind team/season assets, fixture data, per-fan values, promotions, and share copy to the intake data. Custom Swig or other sponsor effects need compatible supplied layers or a direct slot for finished media. |
| BYU donor and partner | Connect shared approved media/program content and the private CRM feed. Parameterize institution/year, fixed photo placements, portals and links for wider reuse. |
| Tote | Confirm material and placement compatibility with the final GLB and catalog. Existing decal layout is calculated in the app. |
| All recipient recaps | Provide private recipient-data ingestion and link authorization before using real customer records. The form is for the team packet. |

Before calling a team packet complete, confirm each selected feature has its required rows and finished assets, each referenced file and link opens, the stable IDs join, copy and permissions match distribution, and every gap has a recorded template/omission decision or a named owner. During preview review, check opening, each selected chapter, finale and ticket destination, applicable device fallbacks, and the approved public share output using sample recipient data.

## Maintaining this checklist

Update this file in the same change that adds, changes, or removes a team-facing field, data source, media slot, configurable chapter or partner placement, or handoff requirement. Include a team-friendly question, when it is required, its format, what consumes it, and the omission/default behavior. Cover hard-coded asset replacements and metadata as well as fields in configuration files. For new recipient data, update the separate handoff section. If a Google Form exists, mirror the corresponding question, instructions, or workbook columns before releasing the feature and note the update in the change description.

`npm test` checks that every field present in the SUU team configuration is listed here. The root agent instructions require checking the other experiences, optional fields absent from that example, and team-specific values embedded in renderer or asset files during their respective changes.
