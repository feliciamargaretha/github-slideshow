"""Fetch real context data for the context events test versions.

Run from port-prototype/:  python3 -I scripts/fetch_context.py
Writes public/data/context.json. Nothing here is invented: every record comes
from one of the two public sources below and keeps a link back to it.

1. Weather alerts issued by the National Weather Service Los Angeles office,
   from the Iowa Environmental Mesonet archive of alert records (VTEC).
   Kept only for the harbour's marine zone and the Los Angeles County Beaches zone.
2. Daily weather at Long Beach Daugherty Airport from NOAA NCEI daily summaries.
"""
import json, os, urllib.request, datetime as dt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
START, END = "2025-01-01", "2025-10-31"
ZONES = {
    "PZZ655": "Inner waters from Point Mugu to San Mateo Pt. CA including Santa Catalina and Anacapa Islands",
    "CAZ366": "Los Angeles County Beaches",
}
# Alert types that could plausibly matter to port operations (wind, sea state, fog, surf, flooding).
TYPES = {
    ("SC", "Y"): "Small Craft Advisory", ("GL", "W"): "Gale Warning", ("SR", "W"): "Storm Warning",
    ("HF", "W"): "Hurricane Force Wind Warning", ("MA", "W"): "Special Marine Warning",
    ("MF", "Y"): "Dense Fog Advisory (marine)", ("FG", "Y"): "Dense Fog Advisory",
    ("SU", "Y"): "High Surf Advisory", ("SU", "W"): "High Surf Warning", ("CF", "Y"): "Coastal Flood Advisory",
    ("CF", "W"): "Coastal Flood Warning", ("HW", "W"): "High Wind Warning", ("WI", "Y"): "Wind Advisory",
}

def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "port-review-prototype"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.load(r)

def alerts():
    seen = {}
    for year in (2024, 2025):  # events issued late 2024 can run into 2025
        for e in get_json(f"https://mesonet.agron.iastate.edu/json/vtec_events_bywfo.py?wfo=LOX&year={year}")["events"]:
            name = TYPES.get((e["phenomena"], e["significance"]))
            if not name or e["ugc"] not in ZONES:
                continue
            start, end = e["issue"][:10], e["expire"][:10]
            if end < START or start > END:
                continue
            key = (e["phenomena"], e["significance"], e["eventid"], start[:4])
            rec = seen.setdefault(key, {"id": f"nws-{e['phenomena']}{e['significance']}-{e['eventid']}-{start[:4]}", "type": name,
                                        "start": start, "end": end, "zones": [], "source": "National Weather Service, Los Angeles office",
                                        "url": e["url"]})
            if ZONES[e["ugc"]] not in rec["zones"]:
                rec["zones"].append(ZONES[e["ugc"]])
            rec["start"] = min(rec["start"], start); rec["end"] = max(rec["end"], end)
    return sorted(seen.values(), key=lambda r: r["start"])

def daily_weather():
    url = ("https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&stations=USW00023129"
           f"&startDate={START}&endDate={END}&dataTypes=PRCP,WSF2,AWND&format=json&units=metric&includeStationName=true")
    rows = get_json(url)
    num = lambda v: float(v) if v not in (None, "") and v.strip() else None
    return {
        "station": rows[0].get("NAME", "USW00023129").strip() if rows else "USW00023129",
        "source": "NOAA NCEI daily summaries", "url": "https://www.ncei.noaa.gov/cdo-web/",
        "units": {"rain": "mm", "gust": "m/s (fastest 2 minute wind)"},
        "days": [{"date": r["DATE"], "rain": num(r.get("PRCP")), "gust": num(r.get("WSF2"))} for r in rows],
    }

def main():
    out = {
        "fetched": dt.date.today().isoformat(),
        "note": "Real records from public sources. Not linked to any change in the images.",
        "alerts": alerts(),
        "weather": daily_weather(),
        "alert_source_url": "https://mesonet.agron.iastate.edu/vtec/",
    }
    path = os.path.join(ROOT, "public", "data", "context.json")
    json.dump(out, open(path, "w"), indent=1)
    print(len(out["alerts"]), "alerts,", len(out["weather"]["days"]), "weather days ->", path)

if __name__ == "__main__":
    main()
