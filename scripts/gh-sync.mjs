// GitHub Actions "server": syncs Strava → encrypted data bundle for the GitHub Pages dashboard.
// Secrets (GitHub → Settings → Secrets and variables → Actions):
//   STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, DASHBOARD_PASSWORD
//   First run: workflow input "strava_code" (one-time OAuth code from site/setup.html)
// Outputs (committed): site/data.enc (AES-256-GCM, key = PBKDF2(DASHBOARD_PASSWORD)),
//                      data/token.enc (Strava refresh token, AES-256-GCM, key = SHA-256 of client secret)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { webcrypto as wc, createHash } from "node:crypto";

const env = (k, req = true) => { const v = (process.env[k] || "").trim(); if (req && !v) { console.error(`::error::Secret ${k} belum diisi`); process.exit(1); } return v || ""; };
const CLIENT_ID = env("STRAVA_CLIENT_ID").replace(/\D/g, ""), CLIENT_SECRET = env("STRAVA_CLIENT_SECRET"), PASSWORD = env("DASHBOARD_PASSWORD");
const AUTH_CODE = env("STRAVA_AUTH_CODE", false).trim();
if (AUTH_CODE) console.log(`::add-mask::${AUTH_CODE}`);
const RUN_TYPES = new Set(["Run", "TrailRun", "VirtualRun"]);
const DETAIL_BUDGET = 70, STREAMS = 14;
const b64 = (u8) => Buffer.from(u8).toString("base64"), unb64 = (s) => new Uint8Array(Buffer.from(s, "base64"));

// ---------- crypto ----------
async function tokenKey() {
  const raw = createHash("sha256").update(`runpro-token:${CLIENT_SECRET}`).digest();
  return wc.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function pwKey(salt, iter) {
  const base = await wc.subtle.importKey("raw", new TextEncoder().encode(PASSWORD), "PBKDF2", false, ["deriveKey"]);
  return wc.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function seal(key, text) {
  const iv = wc.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await wc.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text)));
  return { iv: b64(iv), ct: b64(ct) };
}
const open = async (key, { iv, ct }) => new TextDecoder().decode(await wc.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(ct)));

// ---------- Strava auth ----------
async function tokenRequest(body) {
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...body }),
  });
  if (!res.ok) {
    const txt = (await res.text()).slice(0, 200);
    let hint = "";
    if (res.status === 401) hint = " → Strava menolak pasangan Client ID + Client Secret. Isi secret STRAVA_CLIENT_SECRET kemungkinan salah: pakai nilai berlabel 'Client Secret' (klik 'show'), BUKAN 'Your Access Token' atau 'Your Refresh Token'. Lalu ambil kode baru dan Run workflow.";
    else if (txt.includes("client_id")) hint = ` → Isi secret STRAVA_CLIENT_ID salah. Harus hanya angka Client ID (terbaca ${CLIENT_ID.length} digit). Edit secret itu dan tempel ulang Client ID dari strava.com/settings/api.`;
    else if (txt.includes("client_secret")) hint = " → Isi secret STRAVA_CLIENT_SECRET salah. Tempel ulang Client Secret (40 karakter) dari strava.com/settings/api.";
    else if (txt.includes("code")) hint = " → Kode Strava kedaluwarsa atau sudah dipakai. Ambil kode baru di halaman Setup langkah 3, lalu segera Run workflow.";
    console.error(`::error::Strava token ${res.status}: ${txt}${hint}`); process.exit(1);
  }
  return res.json();
}
async function getAccess() {
  const key = await tokenKey();
  let t;
  if (AUTH_CODE) {
    t = await tokenRequest({ grant_type: "authorization_code", code: AUTH_CODE });
    if (!String(t.scope ?? "activity:read_all").includes("activity:read")) console.warn("::warning::Scope activity:read_all tidak diberikan");
    console.log("✔ Strava terhubung. Kode sekali pakai sudah ditukar (tidak perlu disimpan).");
  } else if (existsSync("data/token.enc")) {
    const refresh = await open(key, JSON.parse(await readFile("data/token.enc", "utf8")));
    t = await tokenRequest({ grant_type: "refresh_token", refresh_token: refresh });
  } else { console.error("::error::Belum terhubung ke Strava: jalankan langkah 3–4 di halaman setup.html"); process.exit(1); }
  await mkdir("data", { recursive: true });
  await writeFile("data/token.enc", JSON.stringify(await seal(key, t.refresh_token)));
  return t.access_token;
}

// ---------- Strava API ----------
let calls = 0, limited = false;
async function api(token, path, params = {}) {
  if (limited) throw new Error("rate");
  calls++;
  const res = await fetch(`https://www.strava.com/api/v3${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 429) { limited = true; console.warn("::warning::Batas API Strava tercapai, lanjut di run berikutnya"); throw new Error("rate"); }
  if (!res.ok) throw new Error(`Strava ${path} ${res.status}`);
  return res.json();
}

const EFFORT_TYPE = { "400m": "Fastest400", "1/2 mile": "FastestHalfMile", "1K": "Fastest1k", "1 mile": "FastestMile", "2 mile": "Fastest2Mile",
  "5K": "Fastest5k", "10K": "Fastest10k", "15K": "Fastest15k", "10 mile": "Fastest10Mile", "20K": "Fastest20k", "Half-Marathon": "FastestHalfMarathon", "Marathon": "FastestMarathon" };

function histogram(t, hr) {
  const n = Math.min(t.length, hr.length), h = {};
  for (let i = 1; i < n; i++) { const dt = Math.min(Math.max(t[i] - t[i - 1], 0), 30); const b = Math.round(hr[i]); if (b && dt) h[b] = (h[b] || 0) + dt; }
  return h;
}

// ---------- main ----------
const token = await getAccess();
let prev = { perf: {}, hists: {} };
if (existsSync("site/data.enc")) {
  try { const e = JSON.parse(await readFile("site/data.enc", "utf8")); prev = JSON.parse(await open(await pwKey(unb64(e.salt), e.iter), e)); }
  catch { console.warn("::warning::data.enc lama tidak bisa dibuka (password berubah?) — membangun ulang"); }
}
const profile = await api(token, "/athlete");
let zones = null;
try { zones = (await api(token, "/athlete/zones")).heart_rate?.zones ?? null; } catch { /* needs profile:read_all */ }

const acts = [];
for (let page = 1; page <= 20; page++) {
  const list = await api(token, "/athlete/activities", { per_page: 200, page });
  for (const a of list) {
    if (!RUN_TYPES.has(a.sport_type ?? a.type)) continue;
    acts.push({ id: String(a.id), name: a.name, sport_type: a.sport_type ?? a.type, start_local: String(a.start_date_local).replace("Z", ""),
      is_trainer: !!a.trainer, summary: { distance: a.distance, moving_time: a.moving_time, elapsed_time: a.elapsed_time,
        elevation_gain: a.total_elevation_gain, max_speed: a.max_speed, avg_speed: a.average_speed,
        relative_effort: a.suffer_score ?? prev.acts?.find((p) => p.id === String(a.id))?.summary?.relative_effort ?? null,
        avg_cadence: a.average_cadence ? a.average_cadence * 2 : null, total_calories: a.calories ?? null } });
  }
  if (list.length < 200) break;
}
acts.sort((x, y) => y.start_local.localeCompare(x.start_local));

const perf = {}, hists = {};
for (const a of acts) { if (prev.perf?.[a.id]) perf[a.id] = prev.perf[a.id]; if (prev.hists?.[a.id]) hists[a.id] = prev.hists[a.id]; }
let details = 0, streams = 0;
for (const a of acts) {
  if (perf[a.id] || details >= DETAIL_BUDGET || limited) continue;
  try {
    const d = await api(token, `/activities/${a.id}`, { include_all_efforts: "false" });
    details++;
    perf[a.id] = { has_heartrate: !!d.has_heartrate, average_heartrate: d.average_heartrate ?? null, max_heartrate: d.max_heartrate ?? null,
      best_efforts: (d.best_efforts ?? []).filter((e) => EFFORT_TYPE[e.name]).map((e) => ({ type_value: EFFORT_TYPE[e.name], value: e.elapsed_time, unit: "seconds" })) };
    if (d.suffer_score != null) a.summary.relative_effort = d.suffer_score;
    if (d.calories) a.summary.total_calories = d.calories;
  } catch (e) { if (limited) break; console.warn(`detail ${a.id}: ${e.message}`); }
}
for (const a of acts.filter((x) => perf[x.id]?.has_heartrate).slice(0, STREAMS)) {
  if (hists[a.id] || limited) continue;
  try {
    const s = await api(token, `/activities/${a.id}/streams`, { keys: "time,heartrate", key_by_type: "true" });
    if (s.time?.data && s.heartrate?.data) { hists[a.id] = histogram(s.time.data, s.heartrate.data); streams++; }
  } catch (e) { if (limited) break; }
}

const bundle = { v: 1, generatedAt: Date.now(), profile: { first_name: profile.firstname, last_name: profile.lastname },
  zones, acts, perf, hists, pending: acts.filter((a) => !perf[a.id]).length };
const salt = wc.getRandomValues(new Uint8Array(16)), iter = 310000;
const sealed = await seal(await pwKey(salt, iter), JSON.stringify(bundle));
await mkdir("site", { recursive: true });
await writeFile("site/data.enc", JSON.stringify({ v: 1, salt: b64(salt), iter, ...sealed }));
console.log(`✔ ${acts.length} lari · detail baru ${details} · stream baru ${streams} · menunggu detail ${bundle.pending} · ${calls} panggilan API`);
