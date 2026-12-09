#!/usr/bin/env python3
"""Cache candidate Division I football marks for local demo review."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
import hashlib
import json
from pathlib import Path
import re
from struct import unpack_from
from tempfile import NamedTemporaryFile
import unicodedata
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[2]
PROSPECTS = ROOT / "docs/launch/d1-football-prospect-queue.csv"
LIBRARY = ROOT / ".football-intake/d1-logo-library"
TEAM_INDEX = "https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams?limit=1000"
UTAH_STATE_SCHEDULE = "https://utahstateaggies.com/sports/football/schedule/2026"
UTAH_STATE_MEDIA = "examples/utah-state-football/media/"
UTAH_STATE_BOX = "https://utahstateaggies.com/images/logos/"
UTRGV_BOX = "https://goutrgv.com/sports/football/stats/2026/nicholls/boxscore/29445"
UTAH_STATE_DARK = (
    "https://dxbhsrqyrr690.cloudfront.net/sidearm.nextgen.sites/utahstateaggies.com/"
    "responsive_2021/images/svgs/logo_nav_on-dark.svg"
)

# Pin the ESPN ID when the school's exact name is abbreviated or ambiguous.
TEAM_IDS = {
    "appalachian-state": "2026",
    "central-connecticut-state": "2115",
    "charlotte": "2429",
    "grambling-state": "2755",
    "liu": "2341",
    "louisiana-monroe": "2433",
    "miami-fl": "2390",
    "southeastern-louisiana": "2545",
    "st-thomas-mn": "2900",
    "troy": "2653",
    "usf": "58",
}

# These marks already appear on Utah State's official season schedule.
OPPONENT_MARKS = {
    "boise-state": "Boise_State.png",
    "colorado-state": "CSU-Ram-357-617.png",
    "fresno-state": "fresnostate_200x200.png",
    "idaho-state": "Idaho-State.png",
    "oregon-state": "oregonstate_200x200.png",
    "san-diego-state": "SDSU.png",
    "texas-state": "u1.png",
    "troy": "Troy.png",
    "utah": "UtahUtesLogo.png",
    "washington": "Washington_2019.png",
    "washington-state": "WSU_Cougars_stoke.png",
}
SCHOOL_SITES = {
    "alcorn-state": "https://alcornsports.com",
    "davidson": "https://davidsonwildcats.com",
    "southern-utah": "https://suutbirds.com",
    "weber-state": "https://weberstatesports.com",
}


def fetch(url, max_size):
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Use a public HTTPS source URL.")
    request = Request(url, headers={"User-Agent": "Aether Season Wrapped demo asset review"})
    with urlopen(request, timeout=15) as response:
        if urlsplit(response.url).scheme != "https":
            raise ValueError("Image source redirected away from HTTPS.")
        data = response.read(max_size + 1)
    if len(data) > max_size:
        raise ValueError("Source exceeds the size limit.")
    return data


def normalize(value):
    ascii_name = unicodedata.normalize("NFKD", value.lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", ascii_name)


def match_teams(schools, teams):
    by_id = {team["id"]: team for team in teams}
    names = {}
    for team in teams:
        for field in ("location", "shortDisplayName", "displayName", "nickname"):
            name = normalize(team.get(field) or "")
            if name:
                names.setdefault(name, set()).add(team["id"])

    matches = {}
    for school in schools:
        school_id = school["school_id"]
        candidates = names.get(normalize(school["school"]), set())
        if school_id in TEAM_IDS:
            matches[school_id] = by_id.get(TEAM_IDS[school_id])
        elif len(candidates) == 1:
            matches[school_id] = by_id[next(iter(candidates))]
    return matches


def sources_for(school_id, team):
    sources = {"primary": [], "dark": []}

    def add(variant, source_url, source_page, provider, local=None):
        sources[variant].append({
            "sourceUrl": source_url, "sourcePage": source_page, "provider": provider, "local": local,
        })

    if school_id in OPPONENT_MARKS:
        add(
            "primary", UTAH_STATE_BOX + OPPONENT_MARKS[school_id],
            UTAH_STATE_SCHEDULE, "Utah State Athletics",
            UTAH_STATE_MEDIA + f"opponent-{school_id}.png",
        )
    elif school_id == "utah-state":
        add(
            "primary", "https://upload.wikimedia.org/wikipedia/commons/5/59/Utah_State_Aggies_logo.svg",
            "https://www.usu.edu/brand/standards/logos/sub-brands/files/USU_Athletics_VIG.pdf",
            "Utah State Athletics via Wikimedia Commons", UTAH_STATE_MEDIA + "utah-state-mark.png",
        )
        add("dark", UTAH_STATE_DARK, UTAH_STATE_SCHEDULE, "Utah State Athletics", UTAH_STATE_MEDIA + "utah-state-mark-light.png")
    elif school_id == "ut-rio-grande-valley":
        add("primary", "https://goutrgv.com/images/logos/site/site.png", UTRGV_BOX, "UTRGV Athletics")
    elif school_id in SCHOOL_SITES:
        site = SCHOOL_SITES[school_id]
        add("primary", site + "/images/logos/site/site.png", site, "School athletics site")

    if team:
        page = team["links"][0]["href"] if team.get("links") else TEAM_INDEX
        for variant, label in (("primary", "default"), ("dark", "dark")):
            image = next((logo for logo in team.get("logos", []) if label in logo["rel"]), {})
            if image.get("href"):
                add(variant, image["href"], page, "ESPN")
    return sources


def inspect_png(data):
    width, height, _, color_type = unpack_from(">IIBB", data, 16)
    alpha = color_type in (4, 6)
    position = 8
    while position + 12 <= len(data):
        length = unpack_from(">I", data, position)[0]
        chunk = data[position + 4 : position + 8]
        position += 12 + length
        if position > len(data):
            break
        alpha |= chunk == b"tRNS"
        if chunk == b"IEND":
            if not alpha:
                raise ValueError("Source is missing a transparency channel.")
            return width, height
    raise ValueError("Source PNG is incomplete.")


def inspect_logo(data):
    if len(data) >= 45 and data[:16] == b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR":
        extension = "png"
        width, height = inspect_png(data)
    elif len(data) >= 30 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        extension = "webp"
        if unpack_from("<I", data, 4)[0] + 8 != len(data):
            raise ValueError("Source WebP is incomplete.")
        if data[12:16] == b"VP8X" and data[20] & 0x10:
            width = int.from_bytes(data[24:27], "little") + 1
            height = int.from_bytes(data[27:30], "little") + 1
        elif data[12:16] == b"VP8L" and data[20] == 0x2F:
            flags = unpack_from("<I", data, 21)[0]
            if not flags & (1 << 28):
                raise ValueError("Source WebP has no transparency channel.")
            width = (flags & 0x3FFF) + 1
            height = ((flags >> 14) & 0x3FFF) + 1
        else:
            raise ValueError("Source WebP has no transparency channel.")
    else:
        raise ValueError("Source is not a PNG or WebP.")
    if min(width, height) < 32 or max(width, height) > 1600:
        raise ValueError("Source dimensions are outside 32–1600 pixels.")
    return extension, width, height


def atomic_write(path, data):
    with NamedTemporaryFile(dir=path.parent, delete=False) as pending:
        pending.write(data)
        temporary = Path(pending.name)
    temporary.replace(path)


def cache_variant(library, school_id, variant, candidates, previous):
    suffix = "" if variant == "primary" else "-dark"
    stem = f"marks/{school_id}{suffix}"
    cached_path = previous.get("file")
    cached = library / cached_path if cached_path in (stem + ".png", stem + ".webp") else None
    errors = []
    for source in candidates:
        source = source.copy()
        local = source.pop("local")
        try:
            data = None
            if local and (ROOT / local).is_file():
                data = (ROOT / local).read_bytes()
            elif previous.get("sourceUrl") == source["sourceUrl"] and cached and cached.is_file():
                existing = cached.read_bytes()
                if hashlib.sha256(existing).hexdigest() == previous.get("sha256"):
                    data = existing
            if data is None:
                data = fetch(source["sourceUrl"], 2_000_000)
            extension, width, height = inspect_logo(data)
            result = {
                **source, "file": f"{stem}.{extension}",
                "width": width, "height": height, "bytes": len(data),
                "sha256": hashlib.sha256(data).hexdigest(), "status": "private-review",
            }
            if local and (ROOT / local).is_file():
                result["sourceFile"] = local
            return result, data, errors
        except (OSError, ValueError) as error:
            errors.append(f"{source['provider']}: {error}")
    return None, None, errors


def cache_school(school, team, library, previous):
    school_id = school["school_id"]
    record = {"school_id": school_id, "school": school["school"], "subdivision": school["subdivision_2026"]}
    if team:
        record["espnTeamId"] = team["id"]
        record["espnTeamName"] = team["displayName"]
    sources = sources_for(school_id, team)
    primary, pixels, errors = cache_variant(library, school_id, "primary", sources["primary"], previous.get("primary", {}))
    if not primary:
        record.update(status="missing", reason="; ".join(errors) or "No unambiguous team logo source.")
        return record
    record.update(status="ready", primary=primary)
    primary_path = library / primary["file"]
    if not primary_path.is_file() or primary_path.read_bytes() != pixels:
        atomic_write(primary_path, pixels)

    dark, pixels, errors = cache_variant(library, school_id, "dark", sources["dark"], previous.get("dark", {}))
    if dark and dark["sha256"] != primary["sha256"]:
        record["dark"] = dark
        dark_path = library / dark["file"]
        if not dark_path.is_file() or dark_path.read_bytes() != pixels:
            atomic_write(dark_path, pixels)
    elif errors:
        record["darkReason"] = "; ".join(errors)
    return record


def verify_library(library, schools):
    manifest = json.loads((library / "manifest.json").read_bytes())
    records = manifest["schools"]
    if manifest["schemaVersion"] != 1 or set(records) != {school["school_id"] for school in schools}:
        raise ValueError("The logo manifest does not match the prospect list.")
    image_count = 0
    primary_hashes = set()
    for school in schools:
        id = school["school_id"]
        record = records[id]
        if (record["school_id"], record["school"], record["subdivision"], record["status"]) != (
            id, school["school"], school["subdivision_2026"], "ready"
        ):
            raise ValueError(f"{id}: the manifest contains an unresolved or mismatched school.")
        for variant in ("primary", "dark"):
            if variant == "dark" and variant not in record:
                continue
            asset = record[variant]
            stem = f"marks/{id}" + ("-dark" if variant == "dark" else "")
            if asset["file"] not in (f"{stem}.png", f"{stem}.webp"):
                raise ValueError(f"{id}: invalid logo filename.")
            data = (library / asset["file"]).read_bytes()
            extension, width, height = inspect_logo(data)
            digest = hashlib.sha256(data).hexdigest()
            if (asset["file"], asset["width"], asset["height"], asset["bytes"], asset["sha256"], asset["status"]) != (
                f"{stem}.{extension}", width, height, len(data), digest, "private-review"
            ):
                raise ValueError(f"{id}: cached image differs from the manifest.")
            if variant == "primary":
                if digest in primary_hashes:
                    raise ValueError(f"{id}: primary image belongs to another school.")
                primary_hashes.add(digest)
            image_count += 1
    print(f"Verified {len(schools)} schools and {image_count} local mark files")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--team-index", type=Path, help="Use a saved ESPN team index JSON.")
    parser.add_argument("--library", type=Path, default=LIBRARY, help="Local destination outside public assets.")
    parser.add_argument("--verify", action="store_true", help="Verify the local manifest and files without fetching sources.")
    args = parser.parse_args()
    library = args.library.resolve()
    with PROSPECTS.open(encoding="utf-8", newline="") as source:
        schools = list(csv.DictReader(source))
    school_ids = [row["school_id"] for row in schools]
    if (not schools or len(school_ids) != len(set(school_ids)) or
            any(not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", id) for id in school_ids)):
        raise ValueError("The prospect list needs unique school IDs.")
    if args.verify:
        return verify_library(library, schools)
    index = json.loads(args.team_index.read_bytes() if args.team_index else fetch(TEAM_INDEX, 6_000_000))
    teams = [entry["team"] for entry in index["sports"][0]["leagues"][0]["teams"]]
    matches = match_teams(schools, teams)
    if not teams:
        raise ValueError("The team index is empty.")
    (library / "marks").mkdir(parents=True, exist_ok=True)
    manifest = library / "manifest.json"
    previous = json.loads(manifest.read_bytes()).get("schools", {}) if manifest.exists() else {}

    with ThreadPoolExecutor(max_workers=8) as pool:
        records = list(pool.map(
            lambda school: cache_school(school, matches.get(school["school_id"]), library, previous.get(school["school_id"], {})),
            schools,
        ))

    by_image = {}
    for record in records:
        if record["status"] == "ready":
            by_image.setdefault(record["primary"]["sha256"], []).append(record)
    for duplicates in by_image.values():
        if len(duplicates) > 1:
            for record in duplicates:
                record.pop("primary")
                record.pop("dark", None)
                record.update(status="missing", reason="Same primary image as another program. Verify the exact school mark.")

    result = {"schemaVersion": 1, "teamIndexUrl": TEAM_INDEX, "schools": {record["school_id"]: record for record in records}}
    atomic_write(manifest, (json.dumps(result, indent=2, ensure_ascii=False) + "\n").encode())
    ready = sum(record["status"] == "ready" for record in records)
    print(f"{ready}/{len(records)} primary marks and {sum('dark' in record for record in records)} distinct dark marks at {library}")
    for record in records:
        if record["status"] == "missing":
            print(f"{record['school']}: {record['reason']}")
    return int(ready != len(records))


if __name__ == "__main__":
    raise SystemExit(main())
