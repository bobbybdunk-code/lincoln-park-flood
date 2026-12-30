# lincoln-park-flood

Unofficial flood dashboard for Lincoln Park, NJ (07035). Shows official NWS warnings, measured and forecast levels for the Pompton and Passaic rivers, and when nearby roads are expected to flood. Uses public NOAA, NWS and USGS data.

**It does not replace official warnings.** In danger, call 911. Lincoln Park emergency line: 973-694-5533. Non-emergency: 973-694-0401.

## What it shows

- One overall status: red, orange, yellow, green, or gray when it can't be confirmed
- Active flood warnings, in the National Weather Service's own words
- Measured level, flow, trend and forecast peak at four gauges, an early look at the Ramapo River upstream, and an option to see the flow below three upstream dams
- A flood map: NWS flood maps for the current or peak level, gauges, roads at risk of closing, closures and neighbors' reports, each on its own switch
- Weather now, rain in the past 72 hours, rain forecast and radar
- Rain and all four river levels on one timeline, and a card for each of the next three days
- Roads and areas in the order they're expected to flood
- A Future assumptions table: if this happens, then what, and why
- A Community tab: neighbors' reports, official alert sign-ups, local links, the neighborhood Facebook group, and past flood studies (`#studies` opens that list directly)
- A clear notice when readings are old, a gauge stops reporting, or a river runs ahead of its forecast

## Gauges

| Gauge | NOAA ID | USGS ID | Action / minor / moderate / major (ft) |
|---|---|---|---|
| Pompton River at Pompton Plains | PPPN4 | 01388500 | 13 / 16 / 18 / 19 |
| Passaic River at Little Falls | LTFN4 | 01389500 | 6.5 / 7 / 8 / 9 |
| Passaic River at Pine Brook | PINN4 | 01381900 | 18 / 19 / 20 / 21 |
| Passaic River at Singac | SIGN4 | 01389010 | 7 / 8.5 / 10 / 12 |

Little Falls is downstream of Lincoln Park. It counts toward the overall status like the others, and the status names it when it's the only Passaic gauge at that level. Its flood warning is listed only under Passaic County, so the page reads that county too, and keeps just the warnings for its own gauges. Of the National Weather Service's impacts for this gauge, the page leaves out the ones for Paterson and Hawthorne, and nuisance flooding at Hoffman Grove from 6 ft. Its flood map covers the river from Beatties Dam to Paterson.

## Where the data comes from

| Data | Source |
|---|---|
| Measured levels and flow | USGS Water Data API, one request for both |
| River forecasts | NOAA National Water Prediction Service API |
| Warnings | National Weather Service API |
| Road triggers | NWS flood impact statements for each gauge |
| Rain that fell | USGS rain gauges in Lincoln Park and upstream |
| Weather now | National Weather Service station at Caldwell airport (KCDW), about 3.5 miles away |
| Rain, temperature and wind forecast | National Weather Service, for the grid square over Lincoln Park |
| Radar | NOAA/NWS |
| Flow below upstream dams | USGS 01382385 (Charlotteburg), 01388000 (Pompton Lakes) and 01387000 (Wanaque) |
| Flood shading | NWS flood inundation maps for the four gauges |
| Aerial photos | State of New Jersey, Office of GIS: 2020 (1 foot to a pixel), and 2025 (6 inches) at the two closest zooms. USGS photos if those fail |
| Street map | USGS The National Map |
| River cameras | USGS, six cameras, one photo an hour |
| Road names and lines | US Census TIGERweb |
| Official closures and local reports | Your own Google Sheet, once [set up](backend/SETUP.md) |

Road times are estimates read between the forecast's six-hour steps. They are not NWS statements.

## How it updates

The page reads USGS, NOAA and the National Weather Service directly each time it's opened, and again every five minutes. There's no server.

If a source fails, its last good values stay with their original timestamps, and the page marks them as old.

A rain reading that can't be real (over 4 inches in 15 minutes, or below zero) is left out, and the weather card says so. On Dec 27, 2026 the Lincoln Park gauge sent 1,454.6 inches for one reading.

GitHub Actions also saves a copy to `data.json` about once an hour. That's a backup, and its history is the record for checking forecasts against what happened. GitHub can start these runs late or skip them, which doesn't affect the live page.

## Setup

1. **Settings > Pages:** choose either **GitHub Actions**, or **Deploy from a branch** with `main` and the root folder. Both work.
2. Optional: **Settings > Secrets and variables > Actions:** add a secret named `CONTACT_EMAIL`. It is sent to the data providers with the hourly copy.

## Overall status

The first rule that applies wins.

| Status | When |
|---|---|
| Red | An active NWS warning, or a river at or forecast to reach moderate flooding. It says "Flood warning in effect" only when NWS has issued one. |
| Orange | A river at or forecast to reach flood stage |
| Yellow | An active watch or advisory, or a river near flood stage |
| Gray | A river level, river forecast or warning list is missing or old |
| Green | Everything loaded, everything current, and no flooding forecast |

## Sudden gauge jumps

When a reading steps by 0.25 ft or more in one interval and the readings around it barely move, the page flags it, leaves it out of the trend, and says the true level is uncertain. A rise is flagged only once later readings settle, so a real fast rise is never played down.

## Labels

Every value says what kind it is: **Observed** (measured), **Forecast** (NWS), **Official** (announced by an agency), **Modeled** (NWS flood maps), **Calculated** (this page's road times), **Experimental** (this page's rough what-ifs) or **Community** (a neighbor's report).

## Map colors

- **Solid red:** closed, announced by police, the borough, the county or NJDOT, with a source.
- An official notice always comes first. See "Official notices and river gauges" below.
- **See-through yellow:** the river has reached the level where NWS lists the road as closed or flooding. Nobody has confirmed it. The line stays for up to two days after the river drops. The info button beside "Road closure risk" explains this.
- **Purple:** reported by a neighbor. Not confirmed. Clears after 6 hours.

The aerial photos are the State of New Jersey's and show the ground before the flood, not the flood. The 2020 set (1 foot to a pixel) comes as ready-made map tiles. The 2025 set (6 inches) is only offered as large uncompressed files, so `aerial.js` reads small pieces of them, and only at the two closest zooms. Each piece is half a megabyte: about 3 to 6 MB for a phone screen. The "2025 high-resolution photos" switch turns that off, and it starts off when the browser asks to save data. If the state's 2020 photos don't load, the coarser USGS ones take over. The credit at the bottom of the map gives the year of the photo on screen.

**River cameras** take one still photo an hour. They aren't video. Pompton Plains and Little Falls each have one pin for the gauge and its camera: the dot shows the flood category, and tapping it shows the level and the newest photo. The Little Falls camera is at Beatties Dam, about half a mile upstream, and the box says so. Singac and Pine Brook have no camera of their own, so each is a plain dot and doesn't mention one. Singac used to show the Beatties Dam photo too, but the same picture under two places was confusing. The other four cameras have their own white pins.

Each river card has a "River camera feed" button with the time of the newest photo. It opens the photo inside the card. A photo loads only when someone opens it. Its time comes from USGS, and a photo older than 2.5 hours is marked as old.

## Official notices and river gauges

Two sources can speak about a road: an official notice from the sheet, and the river gauge. `settle()` in `status.js` decides, and every list and the map use its answer.

1. **Official first.** The newest notice for a road decides. A closure shows in red, above everything else, with its source and time. The gauge estimate stays underneath as the second source, and the yellow line gives way to the red one.
2. **Gauge second.** With no notice, the road shows as at risk from the river level. "Closed" from the National Weather Service's list reads "Listed as closed at this river level".
3. **Reopened.** A notice with the status "Open" or "Reopened" takes the yellow line away and moves the road to the end of the list, with the gauge level still shown. It stops deciding if the river falls below the road's level and comes back up to it after the notice.
4. **Only as far as it goes.** A notice for one road doesn't speak for a row that lists several. A reopening for one direction or one stretch doesn't clear the whole road. "One lane open" counts as a restriction, not as open.

5. **Only in the right town.** Road names repeat: Montville has its own Two Bridges Road, and Pequannock its own Park Avenue. When Lincoln Park or its police announced a closure, `ours()` in `status.js` keeps only the parts of the road inside the borough, using the Census outline `TOWN` in `roads.js`. If none of the road is in the borough, as with Route 23, every match stays. Notices from anyone else keep every match, so check the map after adding one.

If the notices can't be loaded, the road lists say so.

## River flow and the Ramapo at Mahwah

Each river card shows the flow in cubic feet a second (`flowing()` in `status.js`) and how much it changed over the last hour. A change under 2% an hour reads "steady", because USGS rounds large flows. If the flow reading is more than 45 minutes apart from the level reading, the card gives its time. With no reading it says "no data". When the flow is falling and the level isn't, the card says so, because backed-up water can cut the flow while the river stays high.

"Upstream early look" is the Ramapo River at Mahwah (NOAA MAWN4, USGS 01387500; action 7.5, minor 8, moderate 9, major 12 ft). It's in `UPRIVER` in `gauges.js`, apart from `GAUGES`, so it never changes the flood status, roads, warnings, chart or map. The page makes no prediction for Lincoln Park from it.

The dam section's share of the Pompton's water uses the measured flow at Pompton Plains, and the flow scale on the NWS forecast chart when that reading is missing or old.

## Beaver Dam Brook

One line under the river cards shows the level at Beaver Dam Brook at Lincoln Park (USGS 01388700, NOAA LNPN4), whether it's rising, and its time. It's `BROOK` in `gauges.js`. Nobody has set a flood stage for it, so it has no color or category and never changes the flood status. Readings above 20 ft are sensor faults and are left out (the record since 2011 is 10.65 ft).

It isn't an early warning. Against the 22 Pompton Plains crests of 12 ft or more from October 2020 to December 2026, the brook crested at about the same time (a median half hour earlier, and earlier in 11 of 22). Mahwah began rising a median 2 hours before the Pompton (21 of 22) and crested a median 8 hours before it (16 of 22). The brook is here because it's the only gauge on the brook, and it can crest before the rivers get high: in 3 of its 17 crests of 6 ft or more, it crested 12 to 30 hours before any of the four river gauges came near flood stage. 6 ft is a cutoff picked for the comparison, not a flood level. `test/brook.html`, `brook2.html` and `brook3.html` on the `imagery-compare` branch run the comparison.

## Upstream dam gauges

"View upstream dam gauges", under the December 2023 switch, shows how much water is passing just below three dams on the rivers that feed the Pompton. It's off when the page opens, unless outflow is climbing fast (see below). `DAMS` in `gauges.js` lists them:

| Dam | Gauge | December 2023 peak | Share of the Pompton's peak |
| --- | --- | --- | --- |
| Charlotteburg Dam, Pequannock River | USGS 01382385 | 2,550 cu ft/s | 16% |
| Pompton Lakes Dam, Ramapo River | USGS 01388000 | 7,990 cu ft/s | 49% |
| Wanaque Reservoir (Raymond Dam), Wanaque River | USGS 01387000 | 957 cu ft/s | 6% |

The Pompton at Pompton Plains peaked at 16,200. All are marked Approved by USGS. The rivers peak at different times, so the shares are a comparison of size, not exact parts of one total.

The gauges can't show why a flow changed: a full reservoir spilling over looks the same as an opened gate. So the section says its data is not an official announcement of a dam release, and never says that a release happened. The dams don't affect the overall status, the chart or the road list. The live share uses the same level-to-flow table as the If/Then rows. `track()` in `history.js` remembers each dam's highest flow in this flood.

**Fast climbs.** The section opens by itself, with a yellow note, when outflow climbs fast below any of the three dams. `climbing()` in `status.js` needs all of these:

- Outflow is up by at least 300 cu ft/s in 3 hours below Charlotteburg or Wanaque, or 1,000 below Pompton Lakes (`fast` in `DAMS`).
- It's also up by at least 25%.
- Every reading in the past half hour passes both. That keeps out one bad reading, and the short pulses below Pompton Lakes Dam.
- The newest reading is less than 3 hours old.

If someone closes the section, the same climb doesn't open it again. The yellow note stays until the climb ends. The numbers are this page's choice, not an official threshold. They were picked by replaying USGS records from October 2023 to December 27, 2026. The rule would have opened the section in 8 storms. The Pompton reached flood stage in 3 of them, on December 18, 2023, January 10, 2024 and December 24, 2026, and those were its only 3 floods in that time. The first climb came 4.0, 4.5 and 8.3 hours before flood stage. USGS posts readings late, sometimes by an hour, so the live page has less notice than that. A quiet section doesn't mean the river won't flood.

**The footnote** under the section says past floods show a correlation between high outflow and how severe flooding is downstream. That was checked on December 27, 2026 against every rise since October 2023 that took the Pompton to 10 ft or more at Pompton Plains, 31 in all. Peak outflow below each dam in the 36 hours before the crest was compared with the height of the crest:

| Dam | Correlation (1 is perfect) |
| --- | --- |
| Charlotteburg | 0.96 |
| Pompton Lakes | 0.96 |
| Wanaque | 0.75 |
| All three added together | 0.99 |

A close match is expected, because this water flows into the Pompton and the same rain feeds all of it. It shows that outflow and crests rise together. It doesn't show that a release caused a flood, or that any release was badly timed. The footnote says "outflows" and not "releases" for that reason. Newark runs only Charlotteburg. The North Jersey District Water Supply Commission runs Wanaque, and the state controls the Pompton Lakes gates.

## Detailed view and simplified view

A switch at the top of the page turns the detailed view (the one everyone sees first) into a simplified one: at least 20px type, one column, and only the flood status, official warnings, the rivers in plain words, closed roads and who to call. It leaves out the map, charts, dam gauges, cameras and neighbor reports. It never leaves out a warning, a note that the data is old, or a note that something didn't load.

- Tapping a river opens the numbers from each of its gauges: level, trend, forecast high, and where flooding and major flooding start.
- Both views use the same data and the same rules in `status.js`. `simple.js` only writes the words.
- The choice is remembered in that browser. To send someone straight to it, add `?view=simple` to the page's address.
- In the simplified view the page doesn't load the charts, cameras or radar, so it uses less data on a weak signal.

## Light and dark colors

The Light and Dark buttons sit beside the view switch. The page picks in this order: what someone chose in that browser, then light for the simplified view, then the setting on their phone or computer. The script at the top of `index.html` does this before anything is drawn. Every color comes from the two lists at the top of `styles.css`, and `tests/theme.test.mjs` checks that text is readable in both. The map's own colors don't change, because they sit on an aerial photo.

## Disclaimers

Disclaimers are in italics, with the class `dis`: what the page isn't, and what nobody has confirmed. Safety instructions, warnings and notes about old or missing data stay upright. There are no numbered footnotes, because each disclaimer sits next to what it's about.

## Welcome box

The page opens with a short introduction the first time someone visits in a browser. It's the `<dialog id="about">` block in `index.html`. The current flood status is always its top bar. **About this page**, at the bottom of every view, opens it again.

Its "What's new" list is written by hand. When you change it, also change `NEWS` in `config.js`, so the box opens once more for people who have already closed it.

## Police updates

The status box and the welcome box link to the newest storm or road post from Lincoln Park Police. Nothing reads Facebook automatically. For a new post, change `POLICE` in `config.js`: the title, the link, when it was posted, and when the page should stop showing it. After that time, both places link to the department's page.

## Sections switched off

Two sections are hidden but still in the code: "What this page can't tell you" (`#limits`) and "Future assumptions" (`#future`). To bring one back, remove the word `hidden` from its `<section>` in `index.html`. For Future assumptions, also remove it from the "What-ifs" line in the welcome box. Their code still runs and is still tested, so they'll be up to date.

## When a file doesn't load

A weak signal can drop one of the page's files. The page is split so that a missing one costs as little as possible.

- **Core:** river levels, warnings and roads need only `dashboard.js` and the seven files it imports. `index.html` asks for those first. If one doesn't arrive, a short script at the top of `index.html` says so, links to the official sources, keeps trying, and starts the page over once every file has come through. It starts over three times at most, then offers a "Try again" button.
- **Extras:** the map with official closures, weather, the chart, cameras and the December 2023 comparison each load by themselves after the core. A missing file gets three more tries over about 13 seconds. If a part still can't load, the yellow bar names it and offers "Try again". The page also tries again every 5 minutes and when the connection comes back.
- Official closures and reports are read before the map software loads, so a slow map doesn't hold them up. If they still aren't in after 4 seconds, the road lists say so, because an empty list could look like good news.
- The web font loads on the side. As an ordinary style sheet, a stalled font service left the page blank.

`tests/loading.test.mjs` keeps it this way: it fails if the core starts to need another file, if a part leaves one off its list, or if a script has a typo. A new part goes in `PARTS` in `dashboard.js` and in the import map in `index.html`.

## Changing the page

Browsers keep old copies of files. When you change any `.js` or `.css` file, change every `?v=` tag in `index.html` to a new value.

Run the tests with `node --test`. They need Node 20 or later and no packages. GitHub also runs them on every push.

## How the If/Then table works

- **Forecast rain falls:** the official NWS river forecasts, which already include 72 hours of expected rain.
- **River goes higher than forecast:** the next road level on the NWS list, minus the forecast peak.
- **1 inch more rain:** this storm's expected rise in flow, divided by its rain upstream, applied to one more inch. Feet come from flows and levels in past floods. The range allows 30% either way. It's a rough estimate and hasn't been tested against past floods yet.
- **Dam release:** the extra flow as a share of the Pompton's peak, turned into feet the same way. It assumes the water arrives at the peak.

A row disappears when its data is missing or old.

## Comparing with December 2023

The rain and river chart and the river cards each have a "Compare to recent major flood events (December 2023)" switch. Both are off when the page opens.

- **Levels:** USGS readings marked Approved for all four gauges, one an hour from noon on Dec 17 to 9 PM on Dec 27, 2023. They're final, so they're stored in `history.js` and nothing extra is downloaded. The peaks are the highest 15-minute readings: 21.21 ft at Pompton Plains, 12.43 ft at Singac, 21.52 ft at Pine Brook and 10.29 ft at Little Falls. The National Weather Service lists the same peaks, except 12.44 ft at Singac.
- **Upstream dams:** peak flows are in "Upstream dam gauges" above. Whether any dam was opened isn't known. Once release records are in hand, fill in `PAST.release` in `history.js` and the dam section shows them with a source.
- **Rain:** hourly totals from the National Weather Service station at Caldwell airport (4.64 inches), read from Iowa State University's archive. The Lincoln Park rain gauge has no 2023 readings, so this is a different gauge from the one used for today's rain.
- **Lining up:** both floods start when the Pompton first reaches flood stage, 16 ft: 7 AM on Dec 18, 2023, and 2:30 PM on Dec 24, 2026. For a new flood the page finds that time in the readings, or in the forecast before it happens. With neither, only the 2023 peaks are shown.
- **Memory:** the page reads 72 hours of levels, so `scripts/update-data.mjs` keeps this flood's start and highest levels in `data.json` for 10 days. `SEED` in `history.js` holds the start of the December 2026 flood until the first save.
- A switch to another past flood, such as January 2024, needs that flood's readings added to `history.js`.

## Known gaps

- There's no public feed of dam release notices. The page can show the flow just below three upstream dams, but that can't tell a release from a full reservoir spilling over.
- Official closures and reopenings are entered by hand, so the page only knows the ones someone has typed in. The state's 511NJ feed blocks automated access.
- Beaver Dam Brook has no official flood stage or forecast, so the page shows only its level. Storm drains and street flooding aren't covered.
- Road triggers haven't been checked by residents or the borough yet.

## Google search

The page's title, description and the line above "About this page" say "Lincoln Park, NJ" in plain text, because most of the page only appears after its data loads. The `google-site-verification` tag in `index.html` confirms the owner in Google Search Console, so keep it. The `canonical` line tells search engines which address is the real one, so copies and previews don't compete with it.

If the page moves to its own domain, change the address in the `canonical` and `og:image` lines, `LIVE` in `stats.js`, `tests/stats.test.mjs`, `tests/listing.test.mjs` and the check in `.github/workflows/publish.yml`, and add the new address to Search Console.

## Visit counts

On since December 28, 2026, with the [GoatCounter](https://www.goatcounter.com) code in `STATS` in `config.js`. Emptying `STATS` turns it off. `stats.js` counts visits to the live page, first visits from each browser, and how often people open the flood map, Outlook, Community, the full road list, a river camera or the police update, or send a report. It uses no cookies, and the "About this page" box says the page counts visits. GoatCounter counts someone again after 8 hours.

Previews and tests never count. Open the live page once with `?skipcount` at the end of the address to leave out your own browser. If GoatCounter is down or blocked, the page works the same and that visit isn't counted.

The privacy note at the bottom of every view (`#privacy` in `index.html`) covers cookies and visit counts. It doesn't cover flood reports. A report saves what the person submits (the spot, its road and what they saw), the time, and a random code kept in their browser that limits how many reports it can send. If the site starts using cookies or counting something else, change the note.

## Files

- `index.html`, `styles.css`: the page and its look
- `dashboard.js`: loads the data and fills in the page
- `status.js`: the rules for trends, categories, old data, road times and the overall status
- `gauges.js`: gauge IDs, locations and official stages
- `feeds.js`: reads the three agencies
- `map.js`: the flood map and report box
- `aerial.js`: the 2025 close-up photos
- `cameras.js`: the river cameras, their photo times and the photo box that the map and the river cards share
- `outlook.js`: rain, the three-day cards, radar and the If/Then table
- `chart.js`: the rain and river timeline
- `history.js`: the December 2023 flood, and how it's lined up with the one happening now
- `simple.js`: the closed roads, places and river words in the simplified view
- `views.js`: the view and color switches, the four phone views (Dashboard, Flood map, Outlook, Community), the full road list that opens from the dashboard, and the bar at the bottom
- `stats.js`: counts visits, once it's turned on
- `util.js`: dates, icons and labels
- `roads.js`: road triggers and road lines
- `config.js`: the address of the report storage
- `backend/`: the report storage script and its setup steps
- `data.json`: the saved copy
- `scripts/update-data.mjs`: writes the saved copy. Node 20 or later, no packages
- `tests/`: the tests and a saved copy of the Dec 25, 2026 flood
- `.github/workflows/`: the hourly copy, the tests, and the check that the live page updated
