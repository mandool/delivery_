import urllib.request
import urllib.parse
import json
import math
import os

# Exact bounding box matching the uploaded Gangnam map image:
# Top-Left: Sinsa Station / Jamwon IC / Hakdong Park (37.5175, 127.0115)
# Bottom-Right: Hanti Station / Raemian Daechi Palace / Seocho Cathedral (37.4908, 127.0635)
MIN_LAT = 37.4908
MAX_LAT = 37.5175
MIN_LON = 127.0115
MAX_LON = 127.0635

CENTER_LAT = (MIN_LAT + MAX_LAT) / 2.0
CENTER_LON = (MIN_LON + MAX_LON) / 2.0

# Scale: 1 unit in 3D = 1 meter (or scaled nicely; let's check real meters: ~4600m x 2970m)
# Wait: if 1 unit = 1 meter, deliverybot2.glb (which is ~0.7m wide in real life, or scaled to ~1.4m for clear visibility at street level and halo marker when zoomed out) fits naturally!
# Even better: let's keep real metric coordinates centered at Gangnam Station (37.49795, 127.0276) or map center, OR center at Map Center so the entire map is centered at (0, 0)!
LAT_TO_M = 111132.0
LON_TO_M = 111320.0 * math.cos(math.radians(CENTER_LAT))

def to_xz(lat, lon):
    x = (lon - CENTER_LON) * LON_TO_M
    z = -(lat - CENTER_LAT) * LAT_TO_M  # North is -Z, South is +Z, East is +X, West is -X
    return round(x, 2), round(z, 2)

bbox = f"{MIN_LAT},{MIN_LON},{MAX_LAT},{MAX_LON}"
query = f"""
[out:json][timeout:60];
(
  way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|residential|living_street|unclassified)$"]({bbox});
  node["railway"="station"]({bbox});
  way["leisure"~"^(park|pitch|garden)$"]({bbox});
  way["landuse"~"^(forest|grass|recreation_ground|cemetery)$"]({bbox});
  relation["leisure"="park"]({bbox});
  relation["landuse"~"^(forest|grass)$"]({bbox});
);
out body;
>;
out skel qt;
"""

print("Querying Overpass API for Gangnam road network...")
endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"
]

data = None
for url in endpoints:
    try:
        req = urllib.request.Request(
            url,
            data=urllib.parse.urlencode({"data": query}).encode("utf-8"),
            headers={"User-Agent": "GangnamDeliveryRobotSim/1.0", "Accept": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            print(f"Success from {url}!")
            break
    except Exception as e:
        print(f"Failed {url}: {e}")

if not data:
    raise RuntimeError("Could not reach Overpass API")

nodes = {}
for el in data["elements"]:
    if el["type"] == "node":
        nodes[el["id"]] = (el["lat"], el["lon"], el.get("tags", {}))

# Deduplicate bidirectional carriageways or keep all real roads!
# Keeping real roads gives authentic divided boulevards AND every single residential alley block in Gangnam!
roads = []
parks = []
stations = []

seen_station_names = set()
for nid, (lat, lon, tags) in nodes.items():
    if tags.get("railway") == "station":
        name = tags.get("name:ko") or tags.get("name") or ""
        if name and MIN_LAT <= lat <= MAX_LAT and MIN_LON <= lon <= MAX_LON:
            clean_name = name if name.endswith("역") else (name + "역")
            if clean_name not in seen_station_names:
                seen_station_names.add(clean_name)
                x, z = to_xz(lat, lon)
                stations.append({
                    "name": clean_name,
                    "x": x,
                    "z": z,
                    "lat": lat,
                    "lon": lon,
                    "line": tags.get("line", "")
                })

ROAD_RANK = {
    "motorway": "highway",
    "motorway_link": "highway_link",
    "trunk": "highway",
    "trunk_link": "highway_link",
    "primary": "boulevard",
    "primary_link": "secondary",
    "secondary": "avenue",
    "secondary_link": "street",
    "tertiary": "street",
    "residential": "local",
    "living_street": "local",
    "unclassified": "local",
}

for el in data["elements"]:
    if el["type"] == "way" and "tags" in el:
        tags = el["tags"]
        hw = tags.get("highway")
        if hw in ROAD_RANK:
            pts = []
            node_ids = []
            for nid in el.get("nodes", []):
                if nid in nodes:
                    lat, lon, _ = nodes[nid]
                    # Clip slightly outside bbox so edges look clean
                    if (MIN_LAT - 0.002) <= lat <= (MAX_LAT + 0.002) and (MIN_LON - 0.002) <= lon <= (MAX_LON + 0.002):
                        x, z = to_xz(lat, lon)
                        if not pts or (abs(pts[-1][0] - x) > 0.5 or abs(pts[-1][1] - z) > 0.5):
                            pts.append([x, z])
                            node_ids.append(nid)
            if len(pts) >= 2:
                roads.append({
                    "id": el["id"],
                    "kind": ROAD_RANK[hw],
                    "hw": hw,
                    "name": tags.get("name:ko") or tags.get("name") or "",
                    "lanes": int(tags["lanes"]) if str(tags.get("lanes", "")).isdigit() else 0,
                    "oneway": tags.get("oneway") == "yes",
                    "pts": pts,
                    "nids": node_ids
                })
        elif "leisure" in tags or "landuse" in tags:
            pts = []
            for nid in el.get("nodes", []):
                if nid in nodes:
                    lat, lon, _ = nodes[nid]
                    x, z = to_xz(lat, lon)
                    pts.append([x, z])
            if len(pts) >= 3:
                parks.append({
                    "name": tags.get("name:ko") or tags.get("name") or "",
                    "pts": pts
                })

map_w = round((MAX_LON - MIN_LON) * LON_TO_M, 1)
map_h = round((MAX_LAT - MIN_LAT) * LAT_TO_M, 1)

os.makedirs("public/data", exist_ok=True)
out = {
    "bounds": {
        "minLat": MIN_LAT, "maxLat": MAX_LAT,
        "minLon": MIN_LON, "maxLon": MAX_LON,
        "centerLat": CENTER_LAT, "centerLon": CENTER_LON,
        "width": map_w, "height": map_h
    },
    "stations": stations,
    "roads": roads,
    "parks": parks
}

with open("public/data/gangnam_map.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))

size_kb = os.path.getsize("public/data/gangnam_map.json") / 1024
by_kind = {}
for r in roads:
    by_kind[r["kind"]] = by_kind.get(r["kind"], 0) + 1

print(f"Saved public/data/gangnam_map.json ({size_kb:.1f} KB)")
print(f"Map dimensions: {map_w}m x {map_h}m")
print(f"Roads ({len(roads)}): {by_kind}")
print(f"Stations ({len(stations)}): {[s['name'] for s in stations]}")
print(f"Parks ({len(parks)})")
