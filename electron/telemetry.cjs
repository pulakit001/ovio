// Anonymous usage ping.
//
// One request at launch so the project can count how many installs actually
// use Ovio. The payload is a random install id, the app version and the
// platform — never a transcript, file name, project name or account detail.
// Settings → Privacy turns it off, and then nothing is sent.
const crypto = require("crypto");
const { app } = require("electron");
const { loadSettings, persistSettings } = require("./settings.cjs");

const STATS_URL = "https://ovio-stats-1irez5.freebuff.site/api/track";
const TIMEOUT_MS = 6000;

// Stable, random, and stored next to the other settings. Generated once per
// install so repeated launches count as one user instead of many.
function installId() {
  const settings = loadSettings();
  if (settings.installId) return settings.installId;
  const id = crypto.randomUUID();
  try {
    persistSettings({ ...settings, installId: id });
  } catch {}
  return id;
}

function trackLaunch() {
  let settings;
  try {
    settings = loadSettings();
  } catch {
    return;
  }
  if (settings.usageStats === false) return;

  const id = installId();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  // Fire and forget: the app never waits for this, and a failed ping is
  // silent — tracking must never affect startup or show up as an error.
  fetch(STATS_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, version: app.getVersion(), platform: process.platform }),
    signal: controller.signal,
  })
    .catch(() => {})
    .finally(() => clearTimeout(timer));
}

module.exports = { trackLaunch };
