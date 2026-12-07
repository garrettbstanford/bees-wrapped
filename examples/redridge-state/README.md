# Redridge State Copperheads

Redridge State University is the fictional school for Season Wrapped marketing. Use **Redridge State** as the short school name, **RSU** for the monogram, **Copperheads** as the mascot and sports name, and **Copperhead Field** for the home venue. The example game results and fan are fictional.

[View the brand sheet](redridge-brand-sheet.png).

| File | Use |
| --- | --- |
| [Primary mascot PNG](media/copperheads-mark.png) and [web export](media/copperheads-mark.webp) | Transparent stand-alone emblem for helmets, jersey branding, app headers, and small placements. |
| [Athletics lockup](media/copperheads-lockup.png) and [web export](media/copperheads-lockup.webp) | Transparent school and mascot wordmark for dark backgrounds. |
| [Lockup for light backgrounds](copperheads-lockup-light.png) | Transparent wordmark for light surfaces and slides. |
| [RSU monogram](rsu-monogram.png) | Compact brand tile for mockups, headers, and small profile graphics. |
| [Copperhead Field](media/copperhead-field.webp) | Portrait stadium artwork for the fictional recap, venue backgrounds, and phone mockups. |

| Color | Hex |
| --- | --- |
| Crimson | `#A51E37` |
| Ember | `#E64D4F` |
| Oxblood | `#440E23` |
| Night | `#150D18` |
| Bone | `#FFF1DE` |

Use Barlow Black Italic for the mascot wordmark and Barlow ExtraBold for the school name. Use Bone lettering over Crimson, Oxblood, or Night. Use Ember for accents and Night lettering over Ember.

The built-in image generation tool created the original copperhead emblem and the fictional venue. The emblem brief called for a right-facing, angular copperhead with an S-shaped neck, red diamond markings, a cream fang and keyline, and a transparent background. The venue brief called for an empty, unbranded college football stadium at night, with red rock on the horizon, cream stadium lighting, and a dark sky with room for text.

## Local football demo

```sh
npm run football:build -- examples/redridge-state/packet.json
PORT=3482 npm run dev -- --site=football:redridge-state-2026
```

The [sample packet](packet.json) uses existing template slots for artwork, colors, uniforms, the venue, and six example home games. The builder generates a fictional fan separately. The tickets URL in the packet serves as a placeholder for the example screen.
