import urllib.request
import urllib.parse
import json
import math

with open("public/data/gangnam_map.json", "r", encoding="utf-8") as f:
    map_data = json.load(f)

b = map_data["bounds"]
bbox = f"{b['minLat']},{b['minLon']},{b['maxLat']},{b['maxLon']}"
LAT_TO_M = 111132.0
LON_TO_M = 111320.0 * math.cos(math.radians(b["centerLat"]))

def to_xz(lat, lon):
    return round((lon - b["centerLon"]) * LON_TO_M, 2), round(-(lat - b["centerLat"]) * LAT_TO_M, 2)

query = f"""
[out:json][timeout:45];
(
  node["railway"="subway_entrance"]({bbox});
  node["highway"="crossing"]({bbox});
);
out body;
"""

endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

raw = None
for url in endpoints:
    try:
        req = urllib.request.Request(
            url,
            data=urllib.parse.urlencode({"data": query}).encode("utf-8"),
            headers={"User-Agent": "GangnamDeliveryRobotSim/1.0", "Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
            print(f"Fetched from {url}")
            break
    except Exception as e:
        print(f"Failed {url}: {e}")

if not raw:
    raise RuntimeError("Overpass fetch failed")

stations = map_data.get("stations", [])

def nearest_station(x, z):
    best = None
    best_d = 99999
    for s in stations:
        d = math.hypot(s["x"] - x, s["z"] - z)
        if d < best_d:
            best_d = d
            best = s
    return best["name"] if best and best_d < 420 else "강남역"

exits = []
crossings = []

for el in raw["elements"]:
    tags = el.get("tags", {})
    x, z = to_xz(el["lat"], el["lon"])
    if tags.get("railway") == "subway_entrance":
        ref = str(tags.get("ref") or "").strip()
        raw_name = tags.get("name:ko") or tags.get("name") or ""
        st_name = nearest_station(x, z)
        # Extract exit number if embedded in name
        if not ref and raw_name:
            import re
            m = re.search(r"(\d+)", raw_name)
            if m:
                ref = m.group(1)
        exits.append({
            "x": x,
            "z": z,
            "exit": ref or "1",
            "station": st_name,
            "name": raw_name or (f"{st_name} {ref}번출구" if ref else st_name),
        })
    elif tags.get("highway") == "crossing":
        crossings.append({"x": x, "z": z})

map_data["subwayExits"] = exits
map_data["crossings"] = crossings

with open("public/data/gangnam_map.json", "w", encoding="utf-8") as f:
    json.dump(map_data, f, ensure_ascii=False, separators=(",", ":"))

gangnam_exits = [e for e in exits if e["station"] == "강남역"]
print(f"Saved {len(exits)} real subway exits and {len(crossings)} real crosswalks!")
print("Gangnam Station real exits:", sorted([(e["exit"], e["x"], e["z"]) for e in gangnam_exits], key=lambda t: int(t[0]) if t[0].isdigit() else 99))
