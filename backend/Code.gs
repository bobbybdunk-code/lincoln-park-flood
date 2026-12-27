/**
 * Local flood reports for the Lincoln Park flood dashboard.
 * Runs in your own Google account and keeps reports in your own Google Sheet. The sheet stays private: the page only gets the fields sent by doGet.
 * Setup steps: see SETUP.md.
 */
const SHOW_HOURS = 6;            // How long a neighbor's report stays on the map.
const MAX_PER_PERSON_HOUR = 40;
const MAX_TOTAL_10_MIN = 60;     // Stops a flood of fake reports.
const BOX = {s: 40.885, n: 40.975, w: -74.345, e: -74.245};
const KINDS = {water: 'Water on the road', deep: 'Too deep to drive', blocked: 'Barricaded or blocked'};
const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/';
const LOOKUP_SECONDS = 6;        // The page waits 25 seconds for an answer, and this can run twice for one report.
const NO_NAME = 'Road name unavailable';   // Shown in place of the road when the Census doesn't answer.
const REPORTS = 'Local reports', OFFICIAL = 'Official closures';

/** Makes the "Flood reports" sheet and its two tabs. It runs by itself on the first visit, and running it again is harmless. */
function setup() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('SHEET_ID');
  let ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActive();   // getActive finds the sheet if the script was opened from one.
  if (!ss) {
    ss = SpreadsheetApp.create('Flood reports');
    ss.setSpreadsheetTimeZone('America/New_York');
  }
  props.setProperty('SHEET_ID', ss.getId());
  if (!ss.getSheetByName(REPORTS)) {
    const s = ss.insertSheet(REPORTS);
    s.appendRow(['Hide', 'Time', 'Road', 'What they saw', 'Latitude', 'Longitude', 'Line (automatic)', 'Sender code (automatic)']);
    s.setFrozenRows(1);
  }
  if (!ss.getSheetByName(OFFICIAL)) {
    const s = ss.insertSheet(OFFICIAL);
    s.appendRow(['Reopened', 'Road', 'Status', 'Announced by', 'Link to the announcement', 'Time announced', 'Line (automatic)']);
    s.getRange('A2:A200').insertCheckboxes();
    s.setFrozenRows(1);
  }
  Logger.log('Done. Your sheet: ' + ss.getUrl());
}

/** Opens the sheet. The first visit makes it if setup() was never run. */
function book_() {
  const id = () => PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id()) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try { if (!id()) setup(); } finally { lock.releaseLock(); }   // Checked twice, so two visitors at once can't make two sheets.
  }
  return SpreadsheetApp.openById(id());
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** The page asks for current closures and reports. */
function doGet() {
  const cache = CacheService.getScriptCache(), saved = cache.get('feed');
  if (saved) return ContentService.createTextOutput(saved).setMimeType(ContentService.MimeType.JSON);
  const out = JSON.stringify({official: official_(), reports: reports_()});
  try { cache.put('feed', out, 45); } catch (e) {}
  return ContentService.createTextOutput(out).setMimeType(ContentService.MimeType.JSON);
}

function rows_(name) {
  const s = book_().getSheetByName(name), n = s.getLastRow();
  return n < 2 ? [] : s.getRange(2, 1, n - 1, s.getLastColumn()).getValues();
}

function reports_() {
  const since = Date.now() - SHOW_HOURS * 36e5;
  return rows_(REPORTS).filter(r => r[0] !== true && r[1] && KINDS[r[3]] && new Date(r[1]).getTime() > since).slice(-150)
    .map(r => ({t: new Date(r[1]).getTime(), road: String(r[2]), kind: r[3], lat: Number(r[4]), lon: Number(r[5]), line: parse_(r[6])}));
}

/** Only rows with a road, a source and a time count as official. The road line is looked up once and saved. */
function official_() {
  const s = book_().getSheetByName(OFFICIAL), out = [];
  rows_(OFFICIAL).forEach((r, i) => {
    if (r[0] === true || !r[1] || !r[3] || !r[5]) return;
    let lines = parse_(r[6]);
    if (!lines) {
      try { lines = roadByName_(String(r[1])); s.getRange(i + 2, 7).setValue(JSON.stringify(lines)); } catch (e) { lines = []; }
    }
    const link = String(r[4] || '');
    out.push({road: String(r[1]), status: String(r[2] || 'Closed'), source: String(r[3]), link: /^https:\/\//.test(link) ? link : '', t: new Date(r[5]).getTime(), lines: lines});
  });
  return out.filter(o => o.t > 0);
}
function parse_(v) { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } }

/** A neighbor sends a spot and what they saw. The road name comes from the Census, never from the sender.
 * If the Census doesn't answer, the report is saved as a spot with no road name or line, so an outage there never turns a report away. */
function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return json_({ok: false, error: 'The report could not be read.'}); }
  const lat = Number(b.lat), lon = Number(b.lon), kind = String(b.kind);
  if (!(lat > BOX.s && lat < BOX.n && lon > BOX.w && lon < BOX.e)) return json_({ok: false, error: 'That spot is outside the area this map covers.'});
  if (!Object.prototype.hasOwnProperty.call(KINDS, kind)) return json_({ok: false, error: 'Choose what you can see.'});
  const who = String(b.who || 'none').replace(/[^a-z0-9-]/gi, '').slice(0, 36) || 'none';   // 36 keeps the browser's code and drops the number the page adds.
  const cache = CacheService.getScriptCache(), now = Date.now();
  // The names include the hour and the 10 minutes they count, so a steady run of reports can't keep a limit from resetting.
  const mine = 'w_' + who + '_' + Math.floor(now / 36e5), all = 'all_' + Math.floor(now / 6e5);
  let road;
  if (Number(cache.get(all)) >= MAX_TOTAL_10_MIN) return json_({ok: false, error: 'Too many reports at once. Try again in 10 minutes.'});
  if (Number(cache.get(mine)) >= MAX_PER_PERSON_HOUR) return json_({ok: false, error: 'You have sent several reports. Try again in an hour.'});
  try { road = roadAt_(lat, lon); } catch (x) { console.warn('Road lookup failed: ' + x); road = {name: NO_NAME, line: null}; }
  if (!road) return json_({ok: false, error: 'Tap closer to a road.'});   // The Census answered, and there's no road there.
  book_();   // Makes the sheet if needed, before taking the lock below.
  const lock = LockService.getScriptLock();
  try { lock.waitLock(10000); } catch (x) { return json_({ok: false, error: 'The server is busy. Try again in a minute.'}); }
  try {
    const t = Date.now();
    const s = book_().getSheetByName(REPORTS);
    s.appendRow([false, new Date(t), road.name, kind, lat, lon, road.line ? JSON.stringify(road.line) : '', who]);
    s.getRange(s.getLastRow(), 1).insertCheckboxes();   // One at a time: a whole column of checkboxes counts as filled rows.
    cache.put(all, String(Number(cache.get(all) || 0) + 1), 600);
    cache.put(mine, String(Number(cache.get(mine) || 0) + 1), 3600);
    cache.remove('feed');
    return json_({ok: true, report: {t: t, road: road.name, kind: kind, lat: lat, lon: lon, line: road.line}});
  } finally { lock.releaseLock(); }
}

function ask_(layer, query) {
  const r = UrlFetchApp.fetch(TIGER + layer + '/query?' + query + '&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=NAME&geometryPrecision=5&f=json', {muteHttpExceptions: true, timeoutSeconds: LOOKUP_SECONDS});
  if (r.getResponseCode() !== 200) throw new Error('lookup failed');
  const j = JSON.parse(r.getContentText());
  if (!j.features) throw new Error('lookup failed');
  return j.features;
}
function paths_(f) { return ((f.geometry || {}).paths || []).map(p => p.map(c => [c[1], c[0]])); }

function roadAt_(lat, lon) {
  let best = null;
  [8, 6].forEach(layer => ask_(layer, 'geometry=' + lon + ',' + lat + '&geometryType=esriGeometryPoint&distance=45&units=esriSRUnit_Meter').forEach(f =>
    paths_(f).forEach(p => {
      const n = near_(p, [lat, lon], 300);
      if (f.attributes.NAME && (!best || n.d < best.d)) best = {name: f.attributes.NAME, d: n.d, line: n.part};
    })));
  return best;
}

/** "Two Bridges Road" or "Route 23" to every matching line inside the map area. */
function roadByName_(text) {
  let q = text.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const route = /^(?:ROUTE|RT|RTE|NJ|US|STATE ROUTE|US ROUTE|STATE RTE|US HWY|I|INTERSTATE)\s*(\d+)/.exec(q);
  let where;
  if (route) where = "UPPER(NAME) LIKE '%HWY " + route[1] + "' OR UPPER(NAME) LIKE '%RTE " + route[1] + "' OR UPPER(NAME) LIKE 'I- " + route[1] + "'";
  else {
    const SHORT = {ROAD: 'RD', STREET: 'ST', AVENUE: 'AVE', DRIVE: 'DR', LANE: 'LN', BOULEVARD: 'BLVD', COURT: 'CT', PLACE: 'PL', TURNPIKE: 'TPKE', TERRACE: 'TER', CIRCLE: 'CIR'};
    const m = / (\w+)$/.exec(q), full = m && (SHORT[m[1]] || Object.values(SHORT).indexOf(m[1]) >= 0 || m[1] === 'WAY');
    if (q.length < 3) return [];
    if (full) q = q.replace(/\w+$/, w => SHORT[w] || w);
    where = full ? "UPPER(NAME) = '" + q + "'" : "UPPER(NAME) LIKE '" + q + " %'";   // Without "Road" or "Street", every match lights up.
  }
  const box = 'where=' + encodeURIComponent(where) + '&geometry=' + [BOX.w, BOX.s, BOX.e, BOX.n].join(',') + '&geometryType=esriGeometryEnvelope&maxAllowableOffset=0.00008';
  const inside = c => c[0] > BOX.s && c[0] < BOX.n && c[1] > BOX.w && c[1] < BOX.e;
  let out = [];
  [8, 6, 2].forEach(l => ask_(l, box).forEach(f => paths_(f).forEach(p => { const k = p.filter(inside); if (k.length > 1) out.push(k); })));
  while (JSON.stringify(out).length > 45000) out.pop();   // A sheet cell holds 50,000 characters.
  return out;
}

/** Distance in meters from point o to a line, and the part of the line within `reach` meters. */
function near_(line, o, reach) {
  const DX = 111320 * Math.cos(40.92 * Math.PI / 180), DY = 111050, q = line.map(p => [(p[1] - o[1]) * DX, (p[0] - o[0]) * DY]), cum = [0];
  let best = {d: 1e9, s: 0};
  for (let i = 1; i < q.length; i++) {
    const ax = q[i - 1][0], ay = q[i - 1][1], bx = q[i][0], by = q[i][1], l = Math.hypot(bx - ax, by - ay) || 1e-9;
    const t = Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / (l * l))), d = Math.hypot(ax + t * (bx - ax), ay + t * (by - ay));
    cum[i] = cum[i - 1] + l;
    if (d < best.d) best = {d: d, s: cum[i - 1] + t * l};
  }
  if (line.length < 2) return {d: 1e9, part: line};
  const cut = s => { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1]); return [0, 1].map(k => +(line[i - 1][k] + t * (line[i][k] - line[i - 1][k])).toFixed(5)); };
  const a = Math.max(0, best.s - reach), b = Math.min(cum[cum.length - 1], best.s + reach);
  return {d: best.d, part: [cut(a)].concat(line.filter((_, i) => cum[i] > a && cum[i] < b), [cut(b)])};
}