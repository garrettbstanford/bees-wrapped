# Donor clubhouse artwork

The clubhouse uses one generated architectural photograph for every school. Changing schools uses the same photograph, camera move and lighting. The renderer applies the approved artwork at runtime. [Source photograph](../public/college-football/art/donor/clubhouse.webp) · [Material and lettering coordinates](../public/college-football/donor-room.js)

The 1536 × 1024 photograph anchors the bench dye mask, helmet shell and decal, plaque lettering, TV glass and lighting. A replacement base needs all of those surfaces registered again. For a school’s own complete photograph use the custom room slot in the [team intake checklist](team-intake.md#coach-message-finale-and-launch-approval).

Trace objects in the original photograph. The renderer applies the same shallow cylindrical projection to the room, helmet decal, wall crest, gift positions, light and dust. The helmet and plaque use small, high-density canvases so their edges stay sharp on phones. [Room projection](../public/college-football/clubhouse-projection.js)

The rear shafts pass behind the shelf, helmet, bench and credenza. The closest light crosses the bench and passes behind the chair, books and table. Separate shapes catch light on the upholstery, shelf lips and tabletop. Trace those outlines again if the furniture or camera angle changes. [Daylight and dust masks](../public/college-football/clubhouse-light.js)

## ImageGen prompts

The built-in image generator produced the neutral photograph in two passes. A later edit used a crop of the left locker bay so the helmet, lighting and furniture stayed registered.

<details><summary>Shelf edit</summary>

Remove both folded towels from the middle cubby. Fill their space with the existing dark wood back and bare wooden shelf, matching the grain, lighting and perspective. Keep the exact crop and all shelf edges aligned.

</details>

<details><summary>Base photograph</summary>

Create a single premium, photoreal editorial architecture photograph, wide landscape 3:2 composition, for a phone-pannable college football donors' clubhouse. Show a believable intimate American college football club lounge that connects to equipment lockers. Sophisticated modern campus facility, modest scale, not a pro stadium palace. Straight verticals, almost frontal architectural view of the long feature wall with subtle depth to both sides, about eye level. Design for three adjoining vertical crops, no collage. LEFT THIRD: a tall open oak equipment locker bay, one detailed graphite football helmet seen slightly sideways, a couple folded neutral towels and simple black metal mesh. CENTER: a broad, flat unmarked charcoal graphite/slate architectural wall panel, facing the camera squarely centered at x50%. Quiet, clean blank display area around x39–61% and y32–50% of the image for later digitally mounting a school crest and club letters. Below it, a low built-in bench with a continuous pale gray textured upholstered front/seat, running horizontally along the wall. Keep this bench visible from the middle crop. RIGHT THIRD: lounge seating, unobstructed flat dark framed display screen on the back wall over a low oak credenza and a grounded modern armchair. FOREGROUND: subtle woven rug, a corner of a lounge table. Choose a restrained palette of oiled walnut, gray leather, matte graphite, concrete and brushed metal. Neutral-white architectural linear lights at the shelf lips and underneath the bench that graze and bounce off physical surfaces. Relaxed pregame evening clubhouse, tactile surfaces, imperfect grain, precise seams, realistic reflections and shadows. Make the central panel slightly lighter than black and anchor the room with dramatic but naturally readable sidelight. Keep upper 20% architecturally quieter for overlaid heading. No text or numbers anywhere, no logos, no people, no pennants, no signage, no plants, no bright saturated colors. The helmet, bench, wall and TV should feel photographed in place. Fill the entire image, no margin, no UI, no letterboxing.

</details>

<details><summary>Final plaque and foreground</summary>

Refine this same photoreal college football donor lounge photograph for an architectural magazine. Keep the EXACT wide 1536-by-1024 composition, camera, helmet and locker at left, TV on right, and position/outline of the ENTIRE gray upholstered bench at the back. The central vertical third is the first phone crop, make it feel like an expensive real room with depth even when no side areas are visible. Change only these elements: 1) On the broad empty graphite wall, insert a slightly raised landscape architectural plaque of dark textured charcoal stone, precisely centered horizontally above the middle of the bench. Plaque about 395 pixels wide and 330 pixels tall centered at about x738 y424. Thin architectural detail: fine shadow gap, a tiny bronze fixing on each corner, and a real warm rim catching light. Remaining wall around the plaque has narrow, dark smoked-oak vertical fluting with beautifully raking side light and physical depth. Leave the plaque TOTALLY BLANK for a school emblem and plaque lettering added in software. 2) Bring a low oval, polished dark walnut lounge coffee table into the immediate foreground, extending from slightly left of center (x520) to x940 and cut off naturally at the bottom of the image. It only overlaps the RUG starting near y908, no overlap with bench or floor light. Two neatly stacked cream and dark clothbound athletics annuals on its near edge, entirely plain bindings, small brushed brass catchall, no words. Keep it an asymmetric editorial crop, grounded perspective, interesting grain. Keep practical lights warm-white, not orange. Increase shadow detail enough to show material. Do not add any people, writing, numbers, logos, drinks, food or other objects. Seamless photograph, unchanged aspect and exactly registered furniture. The result must stand on its own as a striking Gameday interior in the central phone crop.

</details>
