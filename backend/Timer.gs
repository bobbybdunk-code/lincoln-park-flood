// Asks GitHub to save the river data every 15 minutes, because GitHub's own timer runs hours late.
// This is its own Apps Script project. It doesn't touch neighbor reports or road closures.
// The GitHub key goes in Project Settings > Script Properties, named GITHUB_TOKEN. Never put it in this file.
var SAVE_URL = 'https://api.github.com/repos/bobbybdunk-code/lincoln-park-flood/actions/workflows/update.yml/dispatches';

// Run this once. It tries one save first, and starts the timer only if that worked.
function start() {
  save();
  stop();
  ScriptApp.newTrigger('save').timeBased().everyMinutes(15).create();
  console.log('Working. GitHub took the request, and the timer now runs every 15 minutes.');
}

// Run this to turn the timer off.
function stop() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
}

function save() {
  var key = (PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN') || '').trim();
  if (!key) throw new Error('Add the GitHub key first: Project Settings > Script Properties, named GITHUB_TOKEN.');
  var r = UrlFetchApp.fetch(SAVE_URL, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ ref: 'main' }), muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + key, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
  });
  var code = r.getResponseCode();
  if (code >= 200 && code < 300) return;
  var why = { 401: 'The GitHub key is wrong or has expired. Make a new one and replace GITHUB_TOKEN.', 403: 'The GitHub key needs Actions set to "Read and write".', 404: 'The GitHub key needs access to the lincoln-park-flood repository.' };
  throw new Error('GitHub answered ' + code + '. ' + (why[code] || 'It will try again in 15 minutes.'));
}
