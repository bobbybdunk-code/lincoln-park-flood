# lincoln-park-flood

Unofficial flood dashboard for Lincoln Park, NJ (07035). Shows official NWS warnings, measured and forecast levels for the Pompton and Passaic rivers, and when nearby roads are expected to flood. Uses public NOAA, NWS and USGS data.

**It does not replace official warnings.** In danger, call 911. Lincoln Park emergency line: 973-694-5533. Non-emergency: 973-694-0401.

## What it shows

- Active flood warnings, in the National Weather Service's own words
- Measured level, trend and forecast peak at three gauges
- Roads and areas in the order they're expected to flood
- A clear notice when readings are old, a gauge stops reporting, or a river runs ahead of its forecast

## Gauges

| Gauge | NOAA ID | USGS ID | Action / minor / moderate / major (ft) |
|---|---|---|---|
| Pompton River at Pompton Plains | PPPN4 | 01388500 | 13 / 16 / 18 / 19 |
| Passaic River at Singac | SIGN4 | 01389010 | 7 / 8.5 / 10 / 12 |
| Passaic River at Pine Brook | PINN4 | 01381900 | 18 / 19 / 20 / 21 |

## Where the data comes from

| Data | Source |
|---|---|
| Measured levels | USGS Water Data API |
| River forecasts | NOAA National Water Prediction Service API |
| Warnings | National Weather Service API |
| Road triggers | NWS flood impact statements for each gauge |

Road times are estimates read between the forecast's six-hour steps. They are not NWS statements.

## How it updates

The page reads USGS, NOAA and the National Weather Service directly each time it's opened, and again every five minutes. There's no server.

If a source fails, its last good values stay with their original timestamps, and the page marks them as old.

GitHub Actions also saves a copy to `data.json` about once an hour. That's a backup, and its history is the record for checking forecasts against what happened. GitHub can start these runs late or skip them, which doesn't affect the live page.

## Setup

1. **Settings > Pages:** choose either **GitHub Actions**, or **Deploy from a branch** with `main` and the root folder. Both work.
2. Optional: **Settings > Secrets and variables > Actions:** add a secret named `CONTACT_EMAIL`. It is sent to the data providers with the hourly copy.

## Known gaps

- Beaver Dam Brook, storm drains and street flooding have no official forecast and aren't covered.
- Dam releases and rainfall aren't tracked.
- Road triggers haven't been checked by residents or the borough yet.

## Files

- `index.html`: the page
- `feeds.js`: reads the three agencies
- `data.json`: the saved copy
- `scripts/update-data.mjs`: writes the saved copy. Node 20 or later, no packages
- `.github/workflows/update.yml`: the schedule
