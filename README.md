# Salt Lake Bees Wrapped

Internal proof of concept: a story-style "Wrapped" recap of a fan's season. All content is sample data.

The [team intake checklist](docs/team-intake.md) contains the form questions, ready-to-use asset requirements, and separate recipient data handoff. Update it with every change to the information or assets a team supplies.

## Run it

The Wrapped dev server needs Node 20 or newer and has no runtime dependencies.
The separate tote studio uses Node 22.12+ and `npm ci`; see [tote/README.md](tote/README.md).

```sh
npm run dev        # http://localhost:3000
npm run dev:lan    # same thing, also reachable from a phone on your Wi-Fi
```

Saving any file in `public/` reloads the page. If port 3000 is taken, the server tries the next free port. Set `PORT=4000` to pick one.

## College football preview

For signed-school onboarding, use the [single-prompt football campaign flow](docs/football-campaign-flow.md) and the [private football workspace](tools/workspace/README.md). It saves campaign drafts, collects approved media, and gives Aether separate review and fan delivery links.

Open `http://localhost:3000/college-football/` for the Southern Utah concept. School demos open with a fictional club member so the thank-you and clubhouse play after the coach message. Use `#demo=fan` to preview a fan without membership.
[southern-utah.js](public/college-football/southern-utah.js) holds the SUU demo identity, palette, ticket link, schedule, and sample fan data. The recap derives its totals from that data.

For another school, follow the [football Form questions and workbook formats](docs/team-intake.md#football-form-question-titles-and-formats). Build the preview from the exported Drive packet link or a local packet JSON. The build provides a preview command for that school and season.

```sh
npm run football:build -- --template .football-intake/workbook
npm run football:build -- .football-intake/north-summit/packet.json
npm run dev -- --site=football:north-summit-2028
```

The attendance checklist lists home games in date order. For a real attendance feed, set a unique `id` on each game and supply the fan’s attended game IDs in `footballFan.attended`. The sample uses ISO dates for games without an ID. Set `artwork.recapField` to customize the backdrop shared by Kickoff and Games Attended.

The jersey chapter uses the same display case for every school. Set `jersey.color`, `jersey.lettering`, `jersey.outline`, and an optional `jersey.sleeveStripes` array of colors to style the blank jersey. For a different uniform design, set `jersey.artwork` to a transparent rear-view image and use `jersey.preserveArtworkColors` if the image already has its team colors. Adjust `jersey.nameY` and `jersey.numberY` (fractions of the case height) if needed. The editor takes its name from `footballFan.lastName` or the last word of `footballFan.name`, then falls back to the mascot if neither is available.

Add an `athletes` pool to enable the pack chapter. Each record has an `id`, `name`, `number`, `position`, `stats` as value/label pairs, and local `action` and `portrait` image paths. Use `focus: [x, y]` between zero and one to position the action photo and `cardZoom` to tune its crop. The pack uses the school's palette and emblem. Set `artwork.cardPack` for a different foil wrapper. The pack randomly draws up to three distinct athletes from the full pool. The school, season and `footballFan.id` keep the same fan’s draw stable across visits. Previews use a random value stored in the viewer’s browser. Fans can tap to flip a card and swipe to see the next card.

Add finished artwork under `public/college-football/` and set the corresponding filename in `artwork`. A stadium image is used on the start screen and the finale. An optional matching transparent foreground lets the fireworks sit behind the stands. The football, rivalry image, wordmark, and share-card emblem are also optional.

### Football recap video production

Start with the [BYU highlight edit](tools/football-intros/byu-2026.json) or the [SUU opening shot list](tools/football-intros/southern-utah-2026.json). Give each campaign a unique manifest ID. The `shots` array edits the opening. Optional `entryShots` and `exitShots` edit the featured-win transitions. For each shot, `id` names the cut, `source` names the MP4 without its extension (defaults to `id`), `start` is the source time in seconds, and `seconds` is the final screen time. Set `speed` to `0.8` for modest slow motion on 60 fps footage. Use `track` with ordered `{ at, x }` points to keep the ball centered on action shots. Set `at` to source seconds after the trim starts and `x` to the ball's position across the original frame from 0 to 1. Use `focus` and `endFocus` for a simple pan on non-action shots. Each transition totals 31 frames at 24 fps. Set `titleAfter` to the number of opening shots before the first athlete shot.

```sh
node tools/football-intro.mjs plan tools/football-intros/byu-2026.json
node tools/football-intro.mjs preview tools/football-intros/byu-2026.json
node tools/football-intro.mjs assemble tools/football-intros/byu-2026.json
```

Install FFmpeg with FFprobe and libx264. For WebP, use an FFmpeg build with libwebp and libwebp_anim or install `cwebp` and `img2webp`. For local review, put source MP4s in `.intro-media/<campaign-id>/sources/`. The `preview` command writes to the private `preview/` subfolder. For approved work, place the cleared source files in `approved/` and run `assemble`. If approved masters differ from the review copies, check their timecodes and reframing before rendering. Set `coach: true` when the school records a message and include `coach.mp4` with its audio and matching `coach.vtt` captions.

Ask schools for short approved original clips with the action in frame and any credits. Request 1080p or higher and 60 fps when available for slow motion. An edited opening is also welcome.

The editor produces silent 1080 × 1920 H.264 game footage at 24 fps, transition posters and frame sheets, and an animated fallback for the opening. The optional coach export keeps the recording's audio and captions. Use the filenames and cues in `video-settings.json` to fill the campaign's Media IDs and Settings in the [team intake workbook](docs/team-intake.md#opening-film-and-featured-win). The featured-win player has its own approved YouTube embed. The shared stopwatch and pack clips come with the recap. A custom finale flag has its own animation and approval requirements.

The [Utah State opening edit](tools/football-intros/utah-state-2026-opening.json) pauses after the venue and first play so the title cards can alternate with short game clips. Append `preview-opening` to its `preview` command to render separately from the standalone reel. Register those short clips and their fallbacks through the existing Media and Settings tables. The chapter transitions can reuse the same short clips, and the Fan Cave TV uses a separate widescreen loop.

## BYU Football Wrapped

The [BYU Football packet](examples/byu-football/packet.json) builds the 2026 regular-season concept for `byuwrapped.builtbyaether.com`. The hosted demo is available on the [BYU Football Wrapped site](https://byuwrapped.builtbyaether.com/). It includes fictional fan activity, the Stretch Y, illustrated snacks, a six-shot BYU football opening, real athlete card photos, a coach-call sample, official-store products and BYU Athletics’ highlights player. The local review also includes edited broadcast footage and the snack photo cutouts.

```sh
npm run football:build -- examples/byu-football/packet.json --demo-name "John Doe"
npm run dev -- --site=football:byu-2026
npm run deploy:byu:football
```

School demo domains forward through the `football-school-domains` HTTPS endpoint to the existing `byu-wrapped` distribution. Each maps to its own release in private S3 storage. The donor domain still serves the public donor site. See [Private team demos](#private-team-demos) for deployment and reviewer access.

To build the local review with real athlete photos, the video and the snack cutouts, generate the BYU video preview and run the source collector against the BYU sources manifest first. Then run `node tools/football/build-byu-review.mjs` and serve it with `npm run dev -- --site=football:byu-review-2026`. See the [BYU research packet](docs/launch/byu-football-2026-research.md) for references and media status.

## BYU Athletics Wrapped (donor prototype)

A second site in this repo, at https://byuathletics.builtbyaether.com, retells the Wrapped idea for people who
support BYU Athletics. It lives in `byu/public/` and shares nothing at runtime with the Bees site (its own
stack, `byu-wrapped`, from `infra/byu-hosting.json`). All people, gifts, quotes, metrics and projects are
fictional sample data.

```sh
npm run dev:byu        # http://localhost:3000, serving byu/public/
npm run dev:byu:lan    # also reachable from a phone on your Wi-Fi
npm run deploy:byu     # publish to the byu-wrapped stack in the production account
npm test               # includes tools/story.test.mjs, the story engine's rules
```

How it fits together (`byu/public/`):

```
index.html + picker.js/.css   the first screen: one tile per donor motivation (Mission & Success, Connection,
                              Benefits, Influence; after Ko et al., 2014), each opening a demo donor's Wrapped
story.html                    the player shell: the welcome, the chrome, the night-sky finale, the start screen
story.js                      reads ?d=<donor>, builds that donor's pages into the shell before the player starts
select.js                     picks and orders the pages (pure; tested in Node)
sections.js                   the page templates: relevance, availability and markup for each kind of page
data/                         mock records, kept apart from presentation: donors, archetypes, funds and
                              partnerships, approved content, people and events
app.js, slides.js, sound.js   the Bees player, with the share image, replay and page buttons added
styles.css, slides.css        the frame and chrome; the pages' look and motion
```

A story is chosen like this. Each section scores itself from the donor's archetype weights (`profile` on the
donor record) and says whether the data to fill it exists; sections under the threshold or without data are
skipped. The best match opens the story, its companion follows (an athlete, then her era and today's; a project,
then the coach who'll use it; partnership results, then the activations), the rest keep the usual order, and the
closing three are always a personal thank-you, a next step if there is one, and the end page with the portal
placeholder. A shared link (`story.html?d=<donor>&s=<page>`) rebuilds the story without the private thank-you
and, unless the donor allows personal details, without the personal pages; the share image carries only the
facts pages marked as shareable, never amounts.

Wording rules live in the templates: a gift "supported the fund" and the fund's results are the fund's; a
project's funding progress is reported apart from delivery; team results are the program's; a partnership is a
paid agreement and never described as a gift. `tools/story.test.mjs` checks these, along with the four demo
profiles opening differently.

The photos behind the pages (`byu/public/img/`) come from Wikimedia Commons under free licenses; `data/media.js`
holds each one's credit and `credits.html` lists them. They stand in for approved program and personal photos.

The earlier football-fan version of the site is kept for reference in `byu/fan-prototype/` (not deployed).

## Football season honors

Use the optional **Honors** workbook tab or set `footballSeason.championship.honors` directly. Each honor takes a `type` (`rank`, `national`, `conference`, or `bowl`), `name`, and `title`, plus an optional `detail`. A team can attach one shared celebration cutout or a different cutout per honor. Export transparent photos as WebP or PNG and include their photo credits. Use `championship.record` to show an approved overall record. Without any honors, the recap skips the chapter.

The Indiana proof of concept opens at `/college-football/?s=championship&preview=indiana`. It shows the final ranking and results from the [2025 Indiana schedule](https://iuhoosiers.com/sports/football/schedule/2025) and the [final AP poll](https://mississippitoday.org/2026/01/20/season-final-football-poll/). The [trophy-ceremony photograph](https://commons.wikimedia.org/wiki/File:2026-0119_NCG_postgame_trophy_ceremony.jpeg) by Bobak Ha’Eri is licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) and adapted as a cropped crowd background and an AI-assisted cutout.

## Post-finale merchandise

Set `merch.storeUrl` to the approved store or collection. For a store that exposes products in public HTML or Product/ItemList markup, import up to three products into a static catalog:

```sh
python3 tools/import-merch.py '<public HTTPS store URL>' public/college-football/art/merch/<team-slug>.json
```

Point `merch.catalog` to the generated JSON relative to `public/college-football/`. The importer looks for a linked bestseller collection and uses the listing order. Use `--match '<product name pattern>'` to select a subset. Review the photo rights, links, and item selection before publishing. Refresh the snapshot by rerunning the importer. For stores that do not expose usable product data, set `merch.items` with approved `name`, `url`, and `image` values, or let the chapter display the store link by itself.

## Live deployment

The Season Wrapped marketing tour uses the [Redridge State Copperheads kit](examples/redridge-state/README.md),
including an original fictional school identity, venue art, and a buildable sample football packet.

The team-neutral Season Wrapped landing page lives in `public/season-wrapped/`. Build and preview the
standalone site with `npm run build:season-wrapped` and `npm run dev -- --site=season-wrapped`.
The build pairs the Redridge State walkthrough with a same-site quote form generated from the
shared calculator. The landing page uses sample fan data. The quote form collects the project scope
and contact details through the existing quote service.

The page is written for athletics departments and reuses the components of the SUU overview
(`college-football/for-schools.html`): the hand-held phone hero, benefit cards, research cards, the
how-it-works timeline, and the Aether section. It deploys on its own, so its artwork, fonts, and
logos are copies under `public/season-wrapped/assets/`. Use Redridge State Copperheads branding and
sample recap screens on the landing and quote pages. The SUU athletics overview is at
https://suu.builtbyaether.com/college-football/for-schools.html.
`motion.js` runs the scroll reveals, the timeline line, the stadium fade, and the hero clips, and
respects reduced-motion settings.

Run `npm run deploy:season-wrapped:preview` to update the interim public page at
https://suu.builtbyaether.com/season-wrapped/. To move the same site to
`seasonwrapped.builtbyaether.com`, use `npm run deploy:season-wrapped` with access to create the
`season-wrapped-site` stack, provision its S3 and CloudFront resources, and manage the Aether Route 53 zone.

The new 3D tote page has a separate app and deployment at `totebag.builtbyaether.com`.
Run `npm run dev:tote` locally or `npm run deploy:tote` to publish it. Patch artwork,
model replacement, and placement settings are documented in [tote/README.md](tote/README.md).

Production: https://bees.builtbyaether.com

### Private team demos

| Demo | Reviewer link | Code label |
| --- | --- | --- |
| Southern Utah | [suu.builtbyaether.com](https://suu.builtbyaether.com/) | `suu` |
| BYU Football | [byuwrapped.builtbyaether.com](https://byuwrapped.builtbyaether.com/) | `byu` |
| Utah State | [usuwrapped.builtbyaether.com](https://usuwrapped.builtbyaether.com/) | `usu` |

The shared access screen uses each school's recap palette, name, and approved mark. Send the clean link and four-digit code to the invited reviewer. One successful entry opens the recap and its media on that browser for seven days. Direct chapter links still take the reviewer to their destination after entry. Rate limits apply to unlock attempts. Keep real recipient records out of these sales demos.

Generate the three codes privately with `npm run demo:code -- suu`, `npm run demo:code -- byu`, and `npm run demo:code -- usu`. Add `--show` to retrieve a code on the issuing machine. Add `--rotate` to replace it, then redeploy that school to revoke its previous code and sessions. A deploy from another machine without the ignored `.deploy/demo-codes/` folder preserves the existing credentials.

Use `npm run deploy:team-demos` for the first rollout. It migrates SUU from GitHub Pages, retires the old public Pages copies, and closes the legacy football paths on the Bees domain. This requires AWS and GitHub publishing access and the full local Utah State packet. Use `-- --sample` only if deliberately replacing Utah State's full review with the versioned stadium sample. Subsequent updates can use `npm run deploy:suu`, `npm run deploy:byu:football`, or `npm run deploy:usu`. The legacy SUU `/byu-preview/` link goes to the gated BYU domain. The SUU quote, athletics overview, and interim product pages stay public.

Use the all-school command for shared player and template changes. A partial deployment is allowed for school content updates, but it stops if this would leave schools on different player versions. Use `-- --sample` also when explicitly retaining an already-live Utah State stadium sample. The [chapter release checks](docs/football-campaign-flow.md#default-chapter-order) run for each selected build before upload, and publishing checks the authenticated live player and campaign against the staged files.

Make shared interaction and layout changes in `public/college-football/`; the entry template lives in `tools/football/demo-gate/`. Use school configuration and approved media for branding, content, and optional chapters.

```sh
aws sso login --profile aether-prod   # when the AWS session expires
npm run deploy
```

The deployment uses Aether's production account (`200159632733`) and the `bees-wrapped` CloudFormation stack in `us-east-1`. `infra/hosting.json` manages a private, versioned S3 bucket, CloudFront, an automatically validated ACM certificate, and the `bees` A/AAAA records in the existing `builtbyaether.com` Route 53 zone. HTTP redirects to HTTPS.

The Bees files are uploaded from `public/`, excluding the football demo paths. The development server, local certificates, and original artwork stay local. The command bundles the CloudFront access function, updates hosting, uploads the site, and waits for CloudFront's cache invalidation to finish. Browsers revalidate files and CloudFront caches them for five minutes between deployments. Existing S3 object versions are retained for 30 days; uploads do not delete old files. No application server is needed.

The default AWS profile is `aether-prod`; `AWS_PROFILE` can select another profile, but the deployment refuses to run against a different AWS account. AWS hosting usage is billed to the production account.

### Access

The Bees Wrapped, tote, and BYU Athletics donor sites are public; there is
no password. A CloudFront viewer-request function (`infra/access.js`) runs before the
cache on each site. It accepts only that site's own host and GET/HEAD requests, and
returns 404 for `implementation.html` (the staff implementation notes, which the deploy
scripts also leave out). Old links to the retired `/gate.html` password screen go to the
site they were for. `tools/build-hosting.mjs` builds the `.deploy/hosting.json`,
`.deploy/tote-hosting.json` and `.deploy/byu-hosting.json` bundles with the appropriate
site setting, so use the deployment commands, not the unbundled infrastructure templates.
Run `npm test` to check the function on all three sites.

### Shared links

The Share button shares a link to the slide being viewed: `/?s=<slide>`. Opening one shows only that slide, held in place, with a "Someone else's Wrapped" pill. Links made while the site had a password (`/?s=<slide>.<expiry>.<signature>`) still open their slide. The rest of the story is public too, so a shared link only chooses what the recipient sees first.

## Layout

```
public/
  index.html   slide markup
  styles.css   frame, intro, chrome and start screen
  slides.css   story slides 2+ and their motion system
  app.js       slide player, intro animation, start-screen honeycomb
  slides.js    number reels, season calendar, final-slide fireworks
  sound.js     background music and sound effects
  music.mp3    the music, built from "background music.mp3" by tools/build-music.js
server.js      dev server (static files, live reload, video byte ranges)
```

To add video to a slide, put the file in `public/` and add `<video src="clip.mp4" playsinline preload="auto"></video>` inside that slide's `<section>`. The progress bar follows the video's length, and the video plays with its sound while the music ducks under it (add `muted` for a silent clip).

## Story slides

After the intro come twelve story slides: season tickets, games attended, attendance stats, the MVP card, the Swig report, bobbleheads, Diamond Club, the oddly specific numbers, a favorite moment (a Bees reel, embedded from Instagram), fan type, "See you next season", and a last page with the ticket and share buttons.

The favorite moment is Instagram's own embed, so this page can't see its video play or pause it. Tapping into the embed counts as watching: the slide's timer stops and the music pauses until the viewer taps back on the story or swipes on, and coming back reloads the embed to stop its video. Swipes that start on the embed go to Instagram, so the story moves on from the title area, the arrow keys or the scroll wheel.

The last two slides share one backdrop (`.finale-bg`): a coded night sky, fireworks, and the ballpark photo (`revised-bees-background.png`, whose sky is transparent so rockets rise from behind the stadium). It stays put while you move between them. On the last page it softens: one value eases from sharp to soft over about a second and drives everything with canvas drawing and opacity only, so it looks the same in every browser (Safari doesn't render the CSS backdrop blur here). The photo crossfades through four pre-blurred copies in `public/blur/`, the fireworks crossfade from a sharp canvas to a low-res, blurred one, and a black veil darkens it all. If you replace the photo, regenerate the blurred copies (works in bash and zsh):

```sh
cd public
for spec in 1:4:2 2:9:2 3:16:3 4:26:3; do   # level:blur:downscale
  n=${spec%%:*}; rest=${spec#*:}; sigma=${rest%%:*}; div=${rest#*:}; pad=$((sigma * 4 + 8))
  ffmpeg -v error -i revised-bees-background.png -vf "format=rgba,premultiply=inplace=1,pad=iw+2*${pad}:ih+2*${pad}:${pad}:${pad},fillborders=left=${pad}:right=${pad}:top=${pad}:bottom=${pad}:mode=smear,gblur=sigma=${sigma},crop=iw-2*${pad}:ih-2*${pad}:${pad}:${pad},unpremultiply=inplace=1,scale=iw/${div}:-1:flags=lanczos,format=rgba" /tmp/blur${n}.png -y
  cwebp -quiet -q 82 -alpha_q 90 -m 6 /tmp/blur${n}.png -o blur/ballpark-blur-${n}.webp
done
```

A slide with `data-hold`, like the last page, stays up until the viewer leaves: it has no timer and no progress bar, and tapping doesn't pause it.

Every element animates in three phases. Give it `class="fx"` plus one class from each column, and set `--d` to delay its entrance:

| Phase | When | Classes |
| --- | --- | --- |
| Spawn | the slide opens | `rise`, `pop`, `zoom`, `drop`, `slide-l`, `slide-r` (default: fade) |
| Idle | while the slide shows | `float`, `sway`, `breathe` (default: a slow drift) |
| Despawn | the slide is left | cascades automatically; override with `--despawn` |

Keep idles smooth: an idle animates only `transform`, while spawns use `translate`, `scale`, `rotate` and `opacity`. If a spawn and an idle animate the same property, Chrome runs both on the main thread instead of the GPU, and they stutter whenever the page is busy. For the same reason, give an element a static tilt with `rotate`, not `transform`.

Numbers use reels adapted from the Adobe Bricks score wheel: `<span class="wheel" data-value="1504" style="--d:1.2s"></span>`. Each place rolls on its own reel, the reels stop left to right with a small overshoot, and the number pulses as it lands. `data-pace` slows a roll down and `data-slots` pads it with empty scoreboard plates.

Pausing the story (tap or space bar) freezes all of this, including the reels, and reduced-motion settings show each slide in its finished state.

## Sound

Nothing plays on the start screen. The music starts on the tap that starts the story, and the mute button is the one control that stays up through the intro. The music fades in from a section break about halfway through `background music.mp3` and then loops a 24-bar stretch of it whose two ends match, so the loop is seamless. `public/music.mp3` is that part of the song, prepared for looping. If you change the song, the start and loop points in `tools/build-music.js` have to be found again for the new track; for this one, `node tools/build-music.js` rebuilds the file (needs ffmpeg).

The football recap plays [CC0 recordings with source credits](public/college-football/sfx/CREDITS.md). Its cue timing and levels live in `public/college-football/recorded-sounds.js`. The baseball recap uses the sound kit in `public/sound.js`. Both use the slides' animations to time effects and follow the recap's pause and mute controls. Run `sound.preview('card')` to hear a cue, `sound.names` to list cues, and `sound.log = true` to see which cues play.

### Coach message

Set `coachMessage` in `public/college-football/southern-utah.js` to the coach's display name, approved headshot, vertical video, poster, and optional English WebVTT captions. Remove `coachMessage.preview` when the approved recording is ready to play with its own audio. The demo portrait is from [DeLane Fitzgerald’s SUU Athletics profile](https://suutbirds.com/staff-directory/delane-fitzgerald/1406).

Set `coachMessage.preview` to `"animated"` to show the shared silhouette and animated copy in the team’s existing colors. The silent sample MP4 supplies the playback timing through the same video slot used by the approved recording.

Pausing the story pauses the music. The mute button covers both, and a slide's video sound too. With reduced-motion settings the music still plays, but the effects are off, since everything on a slide would appear, and sound, at once. On iPhone the sound plays even with the ringer switch off, like a video.

## Testing on a phone

`npm run dev:lan` prints an `https://` `Network:` URL. Open it on a phone on the same Wi-Fi. The first time, macOS may ask whether Node can accept incoming connections; allow it.

It's https because phones only allow sharing on secure pages. The server makes its own certificate (kept in `.certs/`, remade if your network address changes), so the phone warns about it on the first visit: on iPhone tap **Show Details**, then **visit this website**; on Android tap **Advanced**, then **Proceed**.

For a reset investigation, run `npm run dev:lan -- --no-reload` to avoid reloading an open recap when local files change. Add `?recaptrace` to the recap URL before any `#demo=…` fragment. In Safari Web Inspector, read `window.recapTrace` after the swipe or restart. A new timestamp in the `document` field identifies a new browser document. The trace keeps the last 80 events in that tab.

The Share button sends a story-sized "Season Wrapped" image (made from the slides' own numbers), which is what puts Instagram, Messages and Photos in the share sheet. Where a device can't share images it shares the link, or copies it.

### Drawing levels

The football recap draws at one of three levels so that it stays smooth on slow phones and in battery-saving modes. `high` is the full picture. `mid` draws soft light and slow ambient motion at lower resolution and 30 frames a second and leaves out the frosted glass behind buttons. `low` also leaves out blurs, blends, dust, flares and extra particles. Every level keeps each chapter's content, copy, interactions and timing.

[`perf.js`](public/college-football/perf.js) picks the starting level from what the device reports (memory, processor cores, Data Saver) and a short processor check during the loading screen. It then watches a few seconds of frames as each chapter opens and steps down a level when frames keep arriving late. It never steps back up during a visit, and the browser tab keeps the level it reached. A page or chapter script reads the level from `<html data-perf>` in CSS and from `window.storyPerf` in JavaScript. `storyPerf` also supplies a canvas pixel ratio (`ratio`) and a particle count (`count`) that follow the level. A script that animates a canvas draws through `storyPerf.loop(rate)`, which asks the page only for the frames it draws, at the level's rate for `'action'`, `'ambient'` or a number of frames a second: `next(callback)` draws on the next frame due, `stop()` calls it off, `pending` says a frame is on its way and `due(now)` says whether a frame the script got another way is due. `storyPerf.loop(rate, { even: false })` is for decoration such as the jersey dust: it never asks for every frame while timers run late, and it sets its timer earlier by however late the last two timers ran. `storyPerf.frameAt(time, callback, from)` calls `callback(now, due)` once, on the screen's first frame at or after `time`, and returns a function that calls it off. `from` is the script's last drawn frame: the frame asked for is counted in refreshes from it, or from the last frame the page saw when `from` is left out. The callback can come on an earlier frame with `due` false, as it does while timers run late: the script then calls `frameAt` again with the same `time` and `from`. `storyPerf.pacer(rate)` gates a loop that already asks for every frame.

Add `?perf=high`, `?perf=mid` or `?perf=low` to hold one level, and `?perfhud` to show the level and frame rate in the corner. Check a change on a phone at all three levels.

`node tools/profile-story.mjs` plays the recap chapter by chapter in headless Chrome with a slowed processor and prints each chapter's frame rate and main-thread load. It takes `--perf`, `--cpu`, `--only` and `--url`. Set `CHROME_BIN` outside macOS. The numbers compare one build with another. They don't predict a particular phone.
