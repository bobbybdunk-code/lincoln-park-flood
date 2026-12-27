# Turn on local reports

**Reports were turned on December 26, 2026.** The address is in `config.js`. To turn them off, make `REPORTS_URL` empty again.

Use a web browser on a computer, signed in to Google. The Google Sheets phone app can't do this part. The script makes a private Google Sheet to store the reports.

1. Open [`Code.gs`](Code.gs) and press the copy icon at the top right of the code box.
2. Open **script.new**. Delete what's there, paste, and save.
3. Press **Deploy** (top right), then **New deployment**. Press the gear and pick **Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Press **Deploy**.
4. Google asks for permission. Because it's your own script, Google says it isn't verified: choose **Advanced**, then **Go to project**, then **Allow**.
5. Copy the web app address. It ends in `/exec`. Put it in `config.js`, or send it to Claude.

The first visit to that address makes a sheet called "Flood reports" in your Google Drive.

## Running it

Both tabs work from the Google Sheets phone app.

- **Local reports:** neighbors' reports, shown in purple for 6 hours. Tick **Hide** to take one off the map.
- **Official closures:** shown in solid red. Add a row only for a closure that police, the borough, the county or NJDOT has announced. Fill in the road, status, who announced it, a link, and the time. Tick **Reopened** when it opens. A row without a road, a source and a time is ignored. Write the full name, such as "Lincoln Boulevard". If two towns share a road name, both light up.

Changes reach the page within about 3 minutes.

If you edit `Code.gs` later, use **Deploy > Manage deployments > Edit > New version**, so the address stays the same. Pasting alone changes nothing on the page until you do that.

## Limits built in

- Senders can't type anything. They tap a road, or use their location, and pick one of three choices, and the road name comes from the Census. If the Census doesn't answer within a few seconds, the report is saved as a pin marked "Road name unavailable", with no road line.
- 60 reports every 10 minutes from everyone, and 40 an hour from one browser.
- The script first published on December 26, 2026 allows five for each sender code. The page works around that by changing the code every 30 seconds, so the 40 an hour only counts once the newer `Code.gs` is published in Google.
- No names or contact details are collected. The sheet keeps a random code for each browser.
- Nobody can report a road as open.
