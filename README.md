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

GitHub Actions runs `scripts/update-data.mjs` about every 15 minutes and saves the result to `data.json`, then publishes the page. The page reads that file. Scheduled runs can start late when GitHub is busy.

If a source fails, its last good values stay with their original timestamps, and the page marks them as old. The saved history of `data.json` is also the record for checking forecasts against what happened.

## Setup

1. **Settings > Pages:** under Source, choose **GitHub Actions**. Don't choose "Deploy from a branch": GitHub doesn't republish a branch when an automated run saves to it, so the page would go stale.
2. **Settings > Secrets and variables > Actions:** add a secret named `CONTACT_EMAIL`. It is sent to the data providers to identify this app.
3. **Actions > Update river data > Run workflow:** do the first update.

## Known gaps

- Beaver Dam Brook, storm drains and street flooding have no official forecast and aren't covered.
- Dam releases and rainfall aren't tracked.
- Road triggers haven't been checked by residents or the borough yet.

## Files

- `index.html`: the page
- `data.json`: the latest readings, forecasts and warnings
- `scripts/update-data.mjs`: the updater. Node 20 or later, no packages
- `.github/workflows/update.yml`: the schedule
