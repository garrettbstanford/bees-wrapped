# Local football logo library

Run `python3 tools/football/cache-school-logos.py` from the repository. The command reads the Division I football prospect list, fetches the ESPN team index and caches PNG or WebP marks under `.football-intake/d1-logo-library`. Subsequent runs reuse intact image files for the same source. With a previously saved team index, use `--team-index /path/to/teams.json`. Internet access is needed for uncached sources.

Read `manifest.json` in the library directory and look up the school in `schools[school_id]` using the prospect list's exact ID. Each record gives the school display name, football subdivision, and cache status. A ready record has a `primary` image and may have a distinct `dark` variant. Each image records its path relative to the library, official page or ESPN team page, direct source URL, dimensions, SHA-256 digest, and private review status.

For a school demo, run `node tools/football/fill-demo-logos.mjs .football-intake/<campaign-id>/packet.json`. It copies selected marks to the packet’s `media/` directory and fills empty slots for the school, opponents, and featured matchup through the existing Media table. It reports opponent names that need manual review. For an uncached mark, supply the approved artwork or use the text fallback.

The library uses the existing school marks referenced in the Utah State example whenever available. ESPN is the default for schools without a verified local candidate. The script uses exact names and an explicit ESPN ID for the ambiguous or abbreviated schools. It checks the image format, structure, dimensions, and transparency metadata and flags identical primary files assigned to different schools. Review a mark against the active school brand guide before fan release. The campaign team can replace cached artwork with the supplied, approved file through the same Media slot.

Run `python3 tools/football/cache-school-logos.py --verify` to verify the existing roster mapping, local image metadata and hashes without downloading assets.
