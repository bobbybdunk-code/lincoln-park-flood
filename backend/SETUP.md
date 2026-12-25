# Turn on local reports

You need a computer and a Google account. A Google Sheet stores the reports. It stays private to you.

1. Open **sheets.new** and name the sheet "Flood reports".
2. Choose **Extensions > Apps Script**. Delete what's there and paste in everything from [`Code.gs`](Code.gs). Save.
3. In the toolbar, pick **setup** and press **Run**. Google asks for permission. Because it's your own script, Google says it isn't verified: choose **Advanced**, then **Go to project**.
4. Choose **Deploy > New deployment**. Pick type **Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Press **Deploy**.
5. Copy the web app address. It ends in `/exec`. Put it in `config.js`, or send it to Claude.

## Running it

Both tabs work from the Google Sheets phone app.

- **Local reports:** neighbors' reports, shown in yellow for 6 hours. Tick **Hide** to take one off the map.
- **Official closures:** shown in solid red. Add a row only for a closure that police, the borough, the county or NJDOT has announced. Fill in the road, status, who announced it, a link, and the time. Tick **Reopened** when it opens. A row without a road, a source and a time is ignored. Write the full name, such as "Lincoln Boulevard". If two towns share a road name, both light up.

Changes reach the page within about 3 minutes.

If you edit `Code.gs` later, use **Deploy > Manage deployments > Edit > New version**, so the address stays the same.

## Limits built in

- Senders can't type anything. They pick a spot and one of three choices, and the road name comes from the Census.
- Five reports an hour from one browser, and 60 every 10 minutes in all.
- No names or contact details are collected. The sheet keeps a random code for each browser.
- Nobody can report a road as open.
