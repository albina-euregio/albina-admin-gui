#!/usr/bin/env python3
"""Fetch FLOC observations from the Atesmaps partner API (https://api.atesmaps.org/docs)
and write them as a list of GenericObservation, like the snobs file.

Environment:
  ALBINA_FLOC_API_KEY  partner API key (secret, keep out of git)
  ALBINA_FLOC_OUTPUT   output file, `$date` is replaced by the end date (default: floc/$date_floc.json)
"""

from __future__ import annotations  # Python 3.9

import argparse
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path

API = "https://api.atesmaps.org/partners/observations"
ANONYMOUS = "annonymous"  # sic, the Atesmaps placeholder for observations without an author
FORMS = {
    "quick": "Quick",
    "avalanche": "Avalanche",
    "accident": "Accident",
    "snowpack": "Snowpack",
    "weather": "Weather",
}
# orientation keys are Spanish
ASPECTS = {"N": "N", "NE": "NE", "E": "E", "SE": "SE", "S": "S", "SO": "SW", "O": "W", "NO": "NW"}


def fetch_features(api_key: str, start_date: date, end_date: date) -> list[dict]:
    features = []
    page_token = None
    while True:
        params = {
            "startDate": start_date.isoformat(),
            "endDate": f"{end_date.isoformat()}T23:59:59Z",
            "limit": 100,
        }
        if page_token:
            params["pageToken"] = page_token
        request = urllib.request.Request(
            f"{API}?{urllib.parse.urlencode(params)}",
            headers={"x-api-key": api_key, "Accept": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=30) as response:
            page = json.load(response)
        features += page.get("features") or []
        page_token = page.get("nextPageToken")
        if not page_token:
            return features


def checked(group) -> list[str]:
    """Keys of a `{key: true | false | null}` checkbox group that are checked."""
    return [key for key, value in group.items() if value is True] if isinstance(group, dict) else []


def to_observation(feature: dict) -> dict | None:
    p = feature.get("properties") or {}
    if not p.get("date"):
        return None
    types = p.get("observationTypes") or {}
    forms = [form for form in FORMS if (types.get(form) or {}).get("status")]
    values = {form: (types[form].get("values") or {}) for form in forms}
    quick = values.get("quick", {})
    snowpack = values.get("snowpack", {})

    if "avalanche" in forms or "accident" in forms:
        type_ = "Avalanche"
    elif "snowpack" in forms:
        type_ = "Profile"
    else:
        type_ = "SimpleObservation"

    aspects = []
    for form in forms:
        for key in checked(values[form].get("orientation")):
            if key in ASPECTS and ASPECTS[key] not in aspects:
                aspects.append(ASPECTS[key])

    try:
        elevation = float(snowpack.get("altitude"))
    except (TypeError, ValueError):
        elevation = None

    comments = [c.strip() for c in (values[form].get("comments") for form in forms) if isinstance(c, str) and c.strip()]
    username = ((p.get("user") or {}).get("username") or "").strip()

    rows = [
        ("Forms", ", ".join(FORMS[form] for form in forms)),
        ("Snow conditions", ", ".join(checked(quick.get("snowConditions")))),
        ("Weather", ", ".join(checked(quick.get("dayType")))),
        ("Snow depth", f"{snowpack['depth']} cm" if snowpack.get("depth") else ""),
    ]
    longitude, latitude = feature["geometry"]["coordinates"][:2]

    observation = {
        "$id": feature["id"],
        "$source": "Floc",
        "$type": type_,
        "$externalImgs": p.get("imageUrls") or None,
        "$extraDialogRows": [{"label": label, "value": value} for label, value in rows if value],
        "aspects": aspects or None,
        "authorName": username if username and username != ANONYMOUS else None,
        "content": "\n\n".join(comments) or None,
        "elevation": elevation if elevation and elevation > 0 else None,
        "eventDate": p["date"],
        "latitude": latitude,
        "locationName": p.get("title"),
        "longitude": longitude,
    }
    return {key: value for key, value in observation.items() if value is not None}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--start-date", type=date.fromisoformat, help="default: end date - 7 days")
    parser.add_argument("--end-date", type=date.fromisoformat, default=date.today(), help="default: today")
    args = parser.parse_args()
    start_date = args.start_date or args.end_date - timedelta(days=7)

    api_key = os.environ.get("ALBINA_FLOC_API_KEY")
    if not api_key:
        sys.exit("ALBINA_FLOC_API_KEY is not set")

    features = fetch_features(api_key, start_date, args.end_date)
    observations = [o for o in map(to_observation, features) if o]

    output = Path(os.environ.get("ALBINA_FLOC_OUTPUT", "floc/$date_floc.json").replace("$date", args.end_date.isoformat()))
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(observations, ensure_ascii=False), encoding="utf-8")
    print(f"Writing {len(observations)} observations to {output}")


if __name__ == "__main__":
    main()
