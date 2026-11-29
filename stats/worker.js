// Ovio usage stats.
//
// POST /api/track  — one anonymous ping from the desktop app at launch.
// GET  /api/stats  — numbers for the dashboard (needs the admin token).
// GET  /           — the dashboard itself.
//
// Stored per install: a random install id, first/last seen, launch count,
// app version and platform. No transcripts, no file names, no user data.

const GITHUB_REPO = "pulakit001/ovio";

let schemaPromise = null;
function ensureSchema(env) {
  if (!schemaPromise) {
    schemaPromise = env.DB.batch([
      env.DB.prepare(`
        CREATE TABLE IF NOT EXISTS installs (
          id TEXT PRIMARY KEY,
          first_seen TEXT NOT NULL,
          last_seen TEXT NOT NULL,
          launches INTEGER NOT NULL DEFAULT 0,
          version TEXT,
          platform TEXT
        )`),
      env.DB.prepare(`
        CREATE TABLE IF NOT EXISTS active_days (
          day TEXT NOT NULL,
          install_id TEXT NOT NULL,
          launches INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (day, install_id)
        )`),
    ]).catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-admin-token",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS },
  });
}

const isoDay = (date) => date.toISOString().slice(0, 10);

function daysAgo(n) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - n);
  return isoDay(d);
}

// ---------------------------------------------------------------- ingest ---

async function track(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid json" }, 400);
  }

  const id = String(body?.id || "");
  if (!/^[0-9a-f-]{8,64}$/i.test(id)) return json({ error: "invalid id" }, 400);

  const version = /^[0-9A-Za-z.\-]{1,24}$/.test(String(body?.version || ""))
    ? String(body.version)
    : null;
  const platform = ["darwin", "win32", "linux"].includes(body?.platform)
    ? body.platform
    : "other";

  const day = daysAgo(0);
  const now = new Date().toISOString();

  try {
    await ensureSchema(env);
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO installs (id, first_seen, last_seen, launches, version, platform)
         VALUES (?1, ?2, ?2, 1, ?3, ?4)
         ON CONFLICT(id) DO UPDATE SET
           last_seen = excluded.last_seen,
           launches = installs.launches + 1,
           version = excluded.version,
           platform = excluded.platform`
      ).bind(id, now, version, platform),
      env.DB.prepare(
        `INSERT INTO active_days (day, install_id, launches) VALUES (?1, ?2, 1)
         ON CONFLICT(day, install_id) DO UPDATE SET launches = active_days.launches + 1`
      ).bind(day, id),
    ]);
  } catch (err) {
    console.warn("[ovio-stats] track failed:", err.message);
    return json({ error: "store failed" }, 500);
  }
  return json({ ok: true });
}

// Admin-only cleanup: drop one install from the numbers (e.g. a test ping or
// your own laptop).
async function forget(request, env) {
  const provided = request.headers.get("x-admin-token") || "";
  if (!tokenMatches(provided, env.ADMIN_TOKEN)) return json({ error: "unauthorized" }, 401);

  let id = "";
  try {
    id = String((await request.json())?.id || "");
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  if (!/^[0-9a-f-]{8,64}$/i.test(id)) return json({ error: "invalid id" }, 400);

  await ensureSchema(env);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM active_days WHERE install_id = ?1").bind(id),
    env.DB.prepare("DELETE FROM installs WHERE id = ?1").bind(id),
  ]);
  return json({ ok: true });
}

// ----------------------------------------------------------------- stats ---

async function loadStats(env) {
  await ensureSchema(env);
  const today = daysAgo(0);
  const week = daysAgo(6);
  const month = daysAgo(29);

  const results = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS n FROM installs"),
    env.DB.prepare("SELECT COALESCE(SUM(launches), 0) AS n FROM installs"),
    env.DB.prepare("SELECT COUNT(*) AS n FROM active_days WHERE day = ?1").bind(today),
    env.DB.prepare("SELECT COUNT(*) AS n FROM active_days WHERE day >= ?1").bind(week),
    env.DB.prepare("SELECT COUNT(*) AS n FROM active_days WHERE day >= ?1").bind(month),
    env.DB.prepare(
      "SELECT day, COUNT(*) AS n FROM active_days WHERE day >= ?1 GROUP BY day ORDER BY day"
    ).bind(month),
    env.DB.prepare(
      "SELECT first_seen AS day, COUNT(*) AS n FROM installs WHERE first_seen >= ?1 GROUP BY first_seen"
    ).bind(month),
    env.DB.prepare("SELECT platform, COUNT(*) AS n FROM installs GROUP BY platform ORDER BY n DESC"),
    env.DB.prepare(
      "SELECT COALESCE(version, 'unknown') AS version, COUNT(*) AS n FROM installs GROUP BY version ORDER BY n DESC LIMIT 8"
    ),
  ]);

  const num = (r) => Number(r?.results?.[0]?.n || 0);
  const activeRows = results[5]?.results || [];
  const newRows = results[6]?.results || [];
  const activeByDay = new Map(activeRows.map((r) => [r.day, Number(r.n)]));
  const newByDay = new Map(newRows.map((r) => [r.day, Number(r.n)]));

  const series = [];
  for (let i = 29; i >= 0; i--) {
    const day = daysAgo(i);
    series.push({
      day,
      active: activeByDay.get(day) || 0,
      newInstalls: newByDay.get(day) || 0,
    });
  }

  return {
    updatedAt: new Date().toISOString(),
    installs: num(results[0]),
    launches: num(results[1]),
    activeToday: num(results[2]),
    activeWeek: num(results[3]),
    activeMonth: num(results[4]),
    series,
    platforms: (results[7]?.results || []).map((r) => ({ platform: r.platform, n: Number(r.n) })),
    versions: (results[8]?.results || []).map((r) => ({ version: r.version, n: Number(r.n) })),
  };
}

async function loadDownloads() {
  // The edge cache is an optimisation: some runtimes do not expose it, and a
  // cache miss must never hide the download numbers.
  let cache = null;
  try { cache = caches.default || null; } catch { cache = null; }
  const cacheKey = new Request("https://ovio-stats.internal/downloads");
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return hit.json();
    } catch {}
  }

  const res = await fetch(
    `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=30`,
    { headers: { "user-agent": "ovio-stats", accept: "application/vnd.github+json" } }
  );
  if (!res.ok) throw new Error(`github ${res.status}`);
  const releases = await res.json();
  if (!Array.isArray(releases)) throw new Error("github shape");

  const live = releases.filter((r) => !r.draft);
  const totals = new Map();
  let total = 0;
  for (const release of live) {
    for (const asset of release.assets || []) {
      total += asset.download_count || 0;
      totals.set(asset.name, (totals.get(asset.name) || 0) + (asset.download_count || 0));
    }
  }
  const latest = live.find((r) => !r.prerelease) || live[0];
  const payload = {
    total,
    assets: [...totals.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    latest: latest ? { tag: latest.tag_name, at: latest.published_at } : null,
  };

  if (cache) {
    try {
      await cache.put(
        cacheKey,
        new Response(JSON.stringify(payload), {
          headers: { "content-type": "application/json", "cache-control": "max-age=600" },
        })
      );
    } catch {}
  }
  return payload;
}

function tokenMatches(provided, expected) {
  if (!expected || !provided || provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

async function stats(request, env) {
  const provided =
    request.headers.get("x-admin-token") ||
    new URL(request.url).searchParams.get("token") ||
    "";
  if (!tokenMatches(provided, env.ADMIN_TOKEN)) return json({ error: "unauthorized" }, 401);

  let data;
  try {
    data = await loadStats(env);
  } catch (err) {
    console.warn("[ovio-stats] stats failed:", err.message);
    return json({ error: "store failed" }, 500);
  }
  let downloads = null;
  try {
    downloads = await loadDownloads();
  } catch (err) {
    console.warn("[ovio-stats] downloads failed:", err.message);
  }
  return new Response(JSON.stringify({ ...data, downloads }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS },
  });
}

// ------------------------------------------------------------------- page ---

function dashboard() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Ovio · usage</title>
<style>
  * { box-sizing: border-box; }
  :root {
    --bg: #0b0b0c; --surface: #141416; --surface2: #1b1b1e;
    --text: #f4f4f5; --dim: #9a9aa2; --faint: #6b6b73;
    --line: rgba(255,255,255,0.09); --accent: #c6f55f;
  }
  body {
    margin: 0; background: var(--bg); color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { max-width: 980px; margin: 0 auto; padding: 48px 24px 80px; }
  h1 { font-size: 15px; font-weight: 600; letter-spacing: -0.01em; margin: 0; }
  .sub { color: var(--faint); font-size: 12px; margin-top: 6px; }
  .gate { max-width: 340px; margin: 18vh auto 0; text-align: center; }
  .gate input {
    width: 100%; padding: 11px 13px; border-radius: 10px; margin: 18px 0 10px;
    background: var(--surface); color: var(--text); font-size: 13px;
    border: 1px solid var(--line); outline: none; font-family: inherit;
  }
  .gate input:focus { border-color: rgba(255,255,255,0.28); }
  .gate button {
    width: 100%; padding: 11px; border-radius: 10px; border: none; cursor: pointer;
    background: var(--accent); color: #10120a; font-weight: 650; font-size: 13px;
    font-family: inherit;
  }
  .err { color: #ff7a7a; font-size: 12px; margin-top: 10px; min-height: 16px; }
  .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 26px 0 10px; }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 16px; }
  .card .k { font-size: 10.5px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--faint); font-weight: 600; }
  .card .v { font-size: 30px; font-weight: 650; letter-spacing: -0.03em; margin-top: 10px; font-variant-numeric: tabular-nums; }
  .card .n { font-size: 11px; color: var(--dim); margin-top: 4px; }
  section { margin-top: 34px; }
  h2 { font-size: 10.5px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--faint); margin: 0 0 12px; font-weight: 600; }
  .panel { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 18px; }
  .chart { display: flex; align-items: flex-end; gap: 4px; height: 150px; }
  .bar { flex: 1; background: var(--surface2); border-radius: 3px 3px 0 0; position: relative; min-height: 2px; }
  .bar > i { position: absolute; inset: auto 0 0 0; display: block; background: var(--accent); border-radius: 3px 3px 0 0; }
  .axis { display: flex; justify-content: space-between; color: var(--faint); font-size: 10.5px; margin-top: 10px; }
  .rows { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .row { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--line); font-size: 12.5px; }
  .row:last-child { border-bottom: none; }
  .row span:last-child { color: var(--dim); font-variant-numeric: tabular-nums; }
  .toolbar { display: flex; justify-content: space-between; align-items: center; margin-top: 40px; color: var(--faint); font-size: 11.5px; }
  .toolbar button {
    background: none; border: 1px solid var(--line); color: var(--dim); border-radius: 8px;
    padding: 6px 12px; font-size: 11.5px; cursor: pointer; font-family: inherit;
  }
  .hidden { display: none; }
  @media (max-width: 720px) {
    .cards { grid-template-columns: 1fr 1fr; }
    .rows { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="wrap">
  <div id="gate" class="gate hidden">
    <h1>Ovio usage</h1>
    <div class="sub">Admin token</div>
    <input id="token" type="password" placeholder="Paste the admin token" autocomplete="current-password" />
    <button id="enter">Open</button>
    <div class="err" id="gateErr"></div>
  </div>

  <div id="app" class="hidden">
    <h1>Ovio usage</h1>
    <div class="sub" id="updated">loading…</div>

    <div class="cards">
      <div class="card"><div class="k">Active today</div><div class="v" id="activeToday">–</div><div class="n">installs that opened the app</div></div>
      <div class="card"><div class="k">Active 7 days</div><div class="v" id="activeWeek">–</div><div class="n">weekly actives</div></div>
      <div class="card"><div class="k">Active 30 days</div><div class="v" id="activeMonth">–</div><div class="n">monthly actives</div></div>
      <div class="card"><div class="k">Total installs</div><div class="v" id="installs">–</div><div class="n" id="launches">–</div></div>
    </div>

    <section>
      <h2>Active installs · last 30 days</h2>
      <div class="panel">
        <div class="chart" id="chart"></div>
        <div class="axis"><span id="from"></span><span id="to"></span></div>
      </div>
    </section>

    <section>
      <h2>Downloads</h2>
      <div class="panel">
        <div class="row"><span>All release downloads</span><span id="dlTotal">–</span></div>
        <div id="dlAssets"></div>
      </div>
    </section>

    <section>
      <h2>Breakdown</h2>
      <div class="rows">
        <div class="panel" id="platforms"></div>
        <div class="panel" id="versions"></div>
      </div>
    </section>

    <div class="toolbar">
      <span id="stamp"></span>
      <button id="out">Sign out</button>
    </div>
  </div>
</div>
<script>
  var KEY = "ovio-stats-token";
  var $ = function (id) { return document.getElementById(id); };

  function fmt(n) {
    return typeof n === "number" ? n.toLocaleString() : "–";
  }

  function showGate(message) {
    $("app").classList.add("hidden");
    $("gate").classList.remove("hidden");
    $("gateErr").textContent = message || "";
  }

  async function load(token) {
    var res = await fetch("/api/stats", { headers: { "x-admin-token": token } });
    if (!res.ok) throw new Error(res.status === 401 ? "unauthorized" : "error " + res.status);
    var d = await res.json();

    $("gate").classList.add("hidden");
    $("app").classList.remove("hidden");
    $("activeToday").textContent = fmt(d.activeToday);
    $("activeWeek").textContent = fmt(d.activeWeek);
    $("activeMonth").textContent = fmt(d.activeMonth);
    $("installs").textContent = fmt(d.installs);
    $("launches").textContent = fmt(d.launches) + " launches";
    $("updated").textContent = "counting anonymous launch pings";
    $("stamp").textContent = "updated " + new Date(d.updatedAt).toLocaleString();

    var max = Math.max(1, Math.max.apply(null, d.series.map(function (p) { return p.active; })));
    $("chart").innerHTML = d.series.map(function (p) {
      var h = Math.round((p.active / max) * 100);
      return '<div class="bar" title="' + p.day + ' · ' + p.active + ' active · ' + p.newInstalls + ' new"><i style="height:' + h + '%"></i></div>';
    }).join("");
    $("from").textContent = d.series[0].day;
    $("to").textContent = d.series[d.series.length - 1].day;

    var dl = d.downloads;
    if (dl) {
      $("dlTotal").textContent = fmt(dl.total) + (dl.latest ? " · latest " + dl.latest.tag : "");
      $("dlAssets").innerHTML = dl.assets.slice(0, 8).map(function (a) {
        return '<div class="row"><span>' + a.name + '</span><span>' + fmt(a.count) + '</span></div>';
      }).join("");
    } else {
      $("dlTotal").textContent = "unavailable";
    }

    $("platforms").innerHTML = '<div class="row"><span>Platform</span><span></span></div>' + d.platforms.map(function (p) {
      return '<div class="row"><span>' + p.platform + '</span><span>' + fmt(p.n) + '</span></div>';
    }).join("");
    $("versions").innerHTML = '<div class="row"><span>Version</span><span></span></div>' + d.versions.map(function (v) {
      return '<div class="row"><span>' + v.version + '</span><span>' + fmt(v.n) + '</span></div>';
    }).join("");
  }

  $("enter").onclick = async function () {
    var token = $("token").value.trim();
    if (!token) return;
    try {
      await load(token);
      sessionStorage.setItem(KEY, token);
    } catch (err) {
      showGate(err.message === "unauthorized" ? "Wrong token." : "Could not load stats.");
    }
  };
  $("token").addEventListener("keydown", function (e) { if (e.key === "Enter") $("enter").click(); });
  $("out").onclick = function () { sessionStorage.removeItem(KEY); showGate(""); };

  var saved = sessionStorage.getItem(KEY);
  if (saved) load(saved).catch(function () { showGate(""); });
  else showGate("");
</script>
</body>
</html>`;
}

// ----------------------------------------------------------------- serve ---

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === "/api/track") {
      if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
      return track(request, env);
    }
    if (url.pathname === "/api/stats") return stats(request, env);
    if (url.pathname === "/api/forget" && request.method === "POST") return forget(request, env);

    if (url.pathname === "/" || url.pathname === "/admin") {
      return new Response(dashboard(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }
    return new Response("Not found", { status: 404 });
  },
};
