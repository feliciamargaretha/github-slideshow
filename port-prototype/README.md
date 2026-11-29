# Long Beach Port Review prototype

Desktop prototype for usability testing. An analyst reviews radar images of the Port of Long Beach and Port of Los Angeles (9 Jan to 29 Oct 2025) to find what changed.

## Run it

```bash
npm install
npm run dev
```

Open the address it prints (normally http://localhost:5173) in a desktop browser at 1280 px wide or more.

## Rebuild the images (optional)

The processed images are already in `public/images`. To rebuild them from the public Umbra bucket:

```bash
pip install rasterio scikit-image shapely pillow numpy
python3 -I scripts/prepare_images.py
```

* `data/captures.json` sets which captures are used and which are excluded.
* The original files are never downloaded in full or changed. Reduced copies are cached in `data/raw/`, which git ignores.
* Output: `public/images/*.webp` and `public/data/captures.json` (dates, viewing geometry, alignment shift, match score, brightness gain, source links).

## Candidate changes

`public/data/candidates.json` holds the candidate changes, the analysis area and the suggested first review. They were prepared by eye and are labelled "Manually prepared example, not verified". Edit this file to change them. Boxes are in image pixels on the 3912 by 3912 grid (1.25 m per pixel).

## Data source and licence

Umbra Synthetic Aperture Radar (SAR) Open Data was accessed on 2026-11-29 from https://registry.opendata.aws/umbra-open-data.

Imagery by Umbra Lab, Inc., licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Images were cropped, aligned, rescaled and speckle filtered for this prototype.

## Context events test branch

This branch adds three test versions of context events, switched with "Test version" above the timeline:

* A. Automatic: weather alerts appear on the timeline by themselves.
* B. Suggested: weather alerts in a change's window are offered; the analyst adds or dismisses them.
* C. Analyst added: the analyst records events with a required source.

`python3 -I scripts/fetch_context.py` rebuilds `public/data/context.json` from two public sources:
National Weather Service Los Angeles office alerts (via the Iowa Environmental Mesonet archive), kept for the
harbour marine zone PZZ655 and Los Angeles County Beaches CAZ366, and NOAA NCEI daily summaries for
Long Beach Daugherty Airport. Both are US government data. Context is never linked to changes.
