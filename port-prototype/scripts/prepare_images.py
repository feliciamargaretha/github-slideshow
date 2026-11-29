"""Prepare Umbra SAR captures of one port for the web prototype.

Repeatable: run `python3 -I scripts/prepare_images.py` from port-prototype/.
- Reads only the needed overview level of each original GeoTIFF straight from the
  public Umbra bucket. Originals are never modified or stored in git.
- A downsampled cache of each read goes in data/raw/ (ignored by git).
- Crops every capture to the area all footprints share, on one map grid.
- Aligns each capture to the reference capture (sub pixel shift search) and
  reports the shift and a match score.
- Applies one brightness mapping to all captures after matching their median
  brightness on land.
- Writes WebP images to public/images/ and metadata to public/data/captures.json.
"""
import json, os, sys, urllib.parse, urllib.request, datetime as dt
import numpy as np
os.environ.setdefault("CURL_CA_BUNDLE", "/root/.ccr/ca-bundle.crt")
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
import rasterio
from rasterio.warp import reproject, Resampling, transform_geom
from rasterio.transform import from_origin
from shapely.geometry import shape, mapping
from skimage.registration import phase_cross_correlation
from scipy.ndimage import uniform_filter
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = json.load(open(os.path.join(ROOT, "data", "captures.json")))
RAW = os.path.join(ROOT, "data", "raw")
OUT_IMG = os.path.join(ROOT, "public", "images")
OUT_META = os.path.join(ROOT, "public", "data")
SAMPLES = os.path.join(ROOT, "data", "samples")
for d in (RAW, OUT_IMG, OUT_META, SAMPLES): os.makedirs(d, exist_ok=True)

DST_CRS = "EPSG:32611"   # UTM zone 11 north, metres
PIXEL = 1.25             # output pixel size in metres
OVR_LEVEL = 1            # overview index 1 = 1/4 of full detail (about 0.8 m)
BUCKET = CFG["bucket"]

def http_json(url):
    with urllib.request.urlopen(url, timeout=60) as r: return json.load(r)

def list_keys(prefix):
    import re, html
    keys, tok = [], None
    while True:
        q = BUCKET + "?list-type=2&prefix=" + urllib.parse.quote(prefix)
        if tok: q += "&continuation-token=" + urllib.parse.quote(tok)
        x = urllib.request.urlopen(q, timeout=60).read().decode()
        keys += [html.unescape(k) for k in re.findall(r"<Key>([^<]*)</Key>", x)]
        m = re.search(r"<NextContinuationToken>([^<]*)<", x)
        if not m: return keys
        tok = html.unescape(m.group(1))

def in_rule(p, rule):
    az = p.get("view:azimuth", -1); inc = p.get("view:incidence_angle", -1)
    return (p.get("sat:orbit_state") == rule["orbit"] and p.get("sar:observation_direction") == rule["look"]
            and rule["incidence_min"] <= inc <= rule["incidence_max"] and rule["azimuth_min"] <= az <= rule["azimuth_max"])

def select_captures():
    caps = []
    for k in list_keys(CFG["source_task_folder"]):
        if not k.endswith(".stac.v2.json"): continue
        st = http_json(BUCKET + urllib.parse.quote(k)); p = st["properties"]
        day = p["datetime"][:10]
        if not (CFG["period_start"] <= day <= CFG["period_end"]): continue
        matched = in_rule(p, CFG["matched_geometry"])
        other = in_rule(p, CFG["include_other_geometry"])
        if not (matched or other): continue
        caps.append(dict(stac_key=k, gec_key=k.replace(".stac.v2.json", "_GEC.tif"), datetime=p["datetime"], date=day,
                         platform=p.get("platform"), orbit=p["sat:orbit_state"], look=p["sar:observation_direction"],
                         incidence=round(p["view:incidence_angle"], 1), azimuth=round(p["view:azimuth"], 1),
                         mode=p.get("sar:instrument_mode"), polarization=p.get("sar:polarizations"),
                         resolution_range_m=round(p.get("sar:resolution_range", 0), 2),
                         resolution_azimuth_m=round(p.get("sar:resolution_azimuth", 0), 2),
                         matched_geometry=matched, footprint=st["geometry"]))
    caps.sort(key=lambda c: c["datetime"])
    excl = CFG.get("exclude", {})
    excluded = [dict(date=c["date"], datetime=c["datetime"], reason=excl[c["date"]], source_url=BUCKET + urllib.parse.quote(c["gec_key"]),
                     matched_geometry=c["matched_geometry"], incidence=c["incidence"], azimuth=c["azimuth"], orbit=c["orbit"], look=c["look"])
                for c in caps if c["date"] in excl]
    return [c for c in caps if c["date"] not in excl], excluded

def common_grid(caps):
    inter = None
    for c in caps:
        g = c["footprint"]; g = {"type": "Polygon", "coordinates": [[pt[:2] for pt in g["coordinates"][0]]]}
        s = shape(transform_geom("EPSG:4326", DST_CRS, g))
        inter = s if inter is None else inter.intersection(s)
    inter = inter.buffer(-60)  # stay clear of footprint edges
    minx, miny, maxx, maxy = inter.bounds
    minx, miny = np.floor(minx / 10) * 10, np.floor(miny / 10) * 10
    maxx, maxy = np.ceil(maxx / 10) * 10, np.ceil(maxy / 10) * 10
    w, h = int((maxx - minx) / PIXEL), int((maxy - miny) / PIXEL)
    return from_origin(minx, maxy, PIXEL, PIXEL), w, h, inter

def read_cached(c):
    path = os.path.join(RAW, c["date"] + "_" + os.path.basename(c["gec_key"]).replace(".tif", f"_ovr{OVR_LEVEL}.tif"))
    if not os.path.exists(path):
        url = "/vsicurl/" + BUCKET + urllib.parse.quote(c["gec_key"])
        with rasterio.open(url, overview_level=OVR_LEVEL) as s:
            a = s.read(1); prof = s.profile.copy()
            prof.update(driver="GTiff", height=a.shape[0], width=a.shape[1], transform=s.transform, compress="deflate", tiled=True)
        with rasterio.open(path, "w", **prof) as d: d.write(a, 1)
    return path

def warp(path, transform, w, h, dx=0.0, dy=0.0):
    out = np.zeros((h, w), np.float32)
    t = transform * rasterio.Affine.translation(dx, dy)  # shift in output pixels
    with rasterio.open(path) as s:
        src = s.read(1).astype(np.float32)
        reproject(src, out, src_transform=s.transform, src_crs=s.crs, dst_transform=t, dst_crs=DST_CRS,
                  resampling=Resampling.average, src_nodata=0, dst_nodata=0)
    return out

def lee_filter(img, size=5):
    """Standard Lee speckle filter. Same settings for every capture."""
    m = uniform_filter(img, size); m2 = uniform_filter(img * img, size)
    v = np.maximum(m2 - m * m, 0); w = v / (v + np.mean(v) + 1e-6)
    return m + w * (img - m)

def main():
    caps, excluded = select_captures()
    print(f"{len(caps)} captures selected ({sum(c['matched_geometry'] for c in caps)} matched geometry)")
    transform, w, h, inter = common_grid(caps)
    print(f"grid {w} x {h} px at {PIXEL} m")
    ref = next(c for c in caps if c["date"] == CFG["reference_date"])
    for c in caps: c["raw"] = read_cached(c); print("read", c["date"])
    ref_img = warp(ref["raw"], transform, w, h)
    ref_log = np.log1p(ref_img)
    land = ref_img > np.percentile(ref_img[ref_img > 0], 60)  # brighter half: land and structures
    imgs = {}
    for c in caps:
        img = warp(c["raw"], transform, w, h)
        shift_px, err, _ = phase_cross_correlation(ref_log, np.log1p(img), upsample_factor=10, normalization=None)
        dy, dx = float(shift_px[0]), float(shift_px[1])
        img = warp(c["raw"], transform, w, h, dx=-dx, dy=-dy)
        valid = (img > 0) & (ref_img > 0)
        a, b = np.log1p(img[valid]), ref_log[valid]
        score = float(np.corrcoef(a, b)[0, 1])
        c.update(shift_m=[round(dx * PIXEL, 2), round(-dy * PIXEL, 2)], match_score=round(score, 3),
                 valid_fraction=round(float(((img > 0)).mean()), 3))
        imgs[c["date"] + c["datetime"][11:19]] = (c, img)
        print(f"{c['date']} shift east {dx*PIXEL:+.1f} m north {-dy*PIXEL:+.1f} m  match {score:.3f}")
    # One brightness mapping for all: match land median to reference, then one fixed stretch
    ref_med = float(np.median(ref_img[land & (ref_img > 0)]))
    lo, hi = np.percentile(ref_img[ref_img > 0], [1, 99.5])
    for key, (c, img) in imgs.items():
        m = land & (img > 0); gain = ref_med / float(np.median(img[m]))
        v = np.clip((img * gain - lo) / (hi - lo), 0, 1) ** 0.6
        out = np.clip(lee_filter(v * 255), 0, 255).astype(np.uint8); out[img == 0] = 0
        c["brightness_gain"] = round(gain, 3)
        fname = f"{c['date']}_{c['datetime'][11:13]}{c['datetime'][14:16]}.webp"
        Image.fromarray(out).save(os.path.join(OUT_IMG, fname), "WEBP", quality=60, method=6)
        Image.fromarray(out).resize((w // 4, h // 4), Image.LANCZOS).save(os.path.join(SAMPLES, fname.replace(".webp", "_small.png")))
        c["image"] = "images/" + fname
    now = dt.date.today().isoformat()
    meta = dict(
        port=CFG["port"], sensor="Umbra spotlight SAR, X band, VV polarisation", product="GEC (geocoded, ellipsoid corrected)",
        accessed=now, reference_date=CFG["reference_date"],
        grid=dict(crs=DST_CRS, pixel_m=PIXEL, width=w, height=h, origin_x=transform.c, origin_y=transform.f),
        processing=dict(overview_level=OVR_LEVEL, source_pixel_m="about 0.2", read_pixel_m="about 0.8",
                        alignment="whole image shift search against the reference capture", brightness="land median matched to reference, then one fixed stretch and gamma 0.6 for all, then a 5 by 5 Lee speckle filter"),
        attribution="Umbra Synthetic Aperture Radar (SAR) Open Data was accessed on " + now + " from https://registry.opendata.aws/umbra-open-data.",
        licence="CC BY 4.0", licence_url="https://creativecommons.org/licenses/by/4.0/", producer="Umbra Lab, Inc.",
        excluded=excluded,
        captures=[{k: v for k, v in c.items() if k not in ("raw", "footprint")} | {"source_url": BUCKET + urllib.parse.quote(c["gec_key"])} for c in caps])
    json.dump(meta, open(os.path.join(OUT_META, "captures.json"), "w"), indent=1)
    print("wrote", os.path.join(OUT_META, "captures.json"))

if __name__ == "__main__":
    main()
