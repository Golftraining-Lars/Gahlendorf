/* =====================================================================
 *  GAHLENDORF-SYNC-WORKER v3.0 (Cloudflare Worker)
 *  ---------------------------------------------------------------
 *  NEU IN v3.0 (01.01.2027): DOKUMENTE AUS DROPBOX. Eine Dropbox-App mit Zugriffsart
 *  „App-Ordner“ sieht NUR ihren eigenen Ordner (Dropbox/Apps/<App>/); dort liegt
 *  „Gahlendorf 10“. Der Worker führt ein Dateiverzeichnis dokumente/index.json im
 *  Daten-Repo (nur Namen, Größe, Datum – keine Inhalte), prüft täglich per Zeitplan
 *  (Cron) auf neue/geänderte/gelöschte Dateien (Änderungs-Cursor) und liefert der
 *  App auf Anfrage einen kurzlebigen Dropbox-Link, eine Vorschau oder die Datei.
 *   GET ?doclink=1&path=<rel>   -> {ok, link}  (Link ca. 4 Std. gültig)
 *   GET ?docthumb=1&path=<rel>  -> JPEG-Vorschau (Bilder/PDF)
 *   GET ?docget=1&path=<rel>    -> Dateiinhalt (für Claude-Läufe, max. 25 MB)
 *   GET ?docsync=1[&full=1]     -> Verzeichnis jetzt abgleichen (Schreib-Schlüssel)
 *   GET ?fresh=1&path=dokumente/index.json -> Verzeichnis lesen
 *  Secrets zusätzlich: DBX_APP_KEY, DBX_APP_SECRET, DBX_REFRESH (Refresh-Token)
 *  Optional Variable DOCS_ROOT (Standard „/Gahlendorf 10“, relativ zum App-Ordner).
 *  Zeitplan: Settings → Triggers → Cron Triggers, z. B. „15 3 * * *“ (UTC).
 *  ---------------------------------------------------------------
 *  NEU IN v2.0 (24.11.2026): Die Arbeitsmappe liegt als EINE DATEI JE BLATT im
 *  privaten Repo (meta.json + sheets/*.json, App ab 1.1.0). Gespeichert wird mit
 *  EINEM Commit über die Git-Daten-API (Blobs → Tree → Commit → Ref), der nur die
 *  geänderten Blätter enthält. Das Repo wächst dadurch nur um das, was sich
 *  wirklich ändert – vorher war jeder Speichervorgang ein 4-MB-Commit.
 *
 *  SICHERHEIT (unverändert gegenüber v1):
 *   · Daten im PRIVATEN Repo; LESEN und SCHREIBEN nur mit Schlüssel
 *     (X-Read-Key = READ_KEY, X-Write-Key = WRITE_KEY), Vergleich in konstanter Zeit.
 *   · Schreibbar nur: meta.json, sheets/*.json, bilder/aufgaben/* (Fotos).
 *   · Konfliktschutz: Der Ref wird OHNE force gesetzt. Hat inzwischen jemand
 *     anderes committet (anderes Gerät, Claude-Chat), antwortet der Worker 409 –
 *     die App holt dann frisch und wendet ihre Änderungen erneut an.
 *
 *  ENDPUNKTE
 *   GET  ?manifest=1             -> {ok, commit, files:{pfad: blobSha}}
 *   GET  ?fresh=1&path=…[&ref=]  -> Rohinhalt der Datei (Stand ref bzw. main)
 *   POST ?commit=1  Body JSON {base, message, files:[{path, text}|{path, base64}|{path, delete:true}]}
 *                               -> {ok, commit} | 409
 *  KONFIG (Secrets): GITHUB_TOKEN (fine-grained, nur Gahlendorf-Daten, Contents RW),
 *                    READ_KEY, WRITE_KEY
 * ===================================================================== */
const CFG = {
  REPO: "Golftraining-Lars/Gahlendorf-Daten",
  BRANCH: "main",
  ORIGINS: ["https://golftraining-lars.github.io", "http://localhost:8080", "http://127.0.0.1:8080"],
  WRITE: [/^meta\.json$/, /^sheets\/[a-z0-9-]+\.json$/, /^bilder\/aufgaben\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/],
  READ: [/^meta\.json$/, /^sheets\/[a-z0-9-]+\.json$/, /^bilder\/[A-Za-z0-9._\/-]+$/, /^workbook\.json$/, /^images\.json$/],
  MAX_BYTES: 25 * 1024 * 1024,
  DOCS_READ: [/^dokumente\/[a-z0-9._-]+\.json$/],
  DOCS_ROOT: "/Gahlendorf 10", DOCS_INDEX: "dokumente/index.json", NEU_TAGE: 60, NEU_MAX: 500
};
const cfg = (env, k) => (env && env[k]) || CFG[k] || "";
const API = p => `https://api.github.com/repos/${CFG.REPO}${p}`;
function cors(req) {
  const o = req.headers.get("Origin") || "";
  return { "Access-Control-Allow-Origin": CFG.ORIGINS.includes(o) ? o : CFG.ORIGINS[0],
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-Read-Key,X-Write-Key",
    "Access-Control-Expose-Headers": "X-Repo-Commit", "Vary": "Origin" };
}
const gh = (env, accept) => ({ "Authorization": "Bearer " + cfg(env, "GITHUB_TOKEN"), "Accept": accept || "application/vnd.github+json",
  "User-Agent": "gahlendorf-sync-worker", "X-GitHub-Api-Version": "2022-11-28" });
const ok = (p, list) => typeof p === "string" && !p.includes("..") && list.some(re => re.test(p));
function same(a, b) { if (!a || !b || a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
async function ghJson(env, url, init) { const r = await fetch(url, Object.assign({ headers: gh(env) }, init || {})); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {} return { r, j, t }; }
async function headCommit(env) { const { r, j } = await ghJson(env, API(`/git/ref/heads/${CFG.BRANCH}`)); if (!r.ok) throw new Error("ref " + r.status); return j.object.sha; }
const TYPES = { json: "application/json", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp" };

/* ---------- Commit über die Git-Daten-API (von POST ?commit=1 und vom Dokumenten-Abgleich genutzt) ---------- */
async function commitTree(env, head, files, message) {
  const { r: rc, j: c } = await ghJson(env, API(`/git/commits/${head}`)); if (!rc.ok) throw new Error("commit " + rc.status);
  const tree = [];
  for (const f of files) {
    if (f.delete) { tree.push({ path: f.path, mode: "100644", type: "blob", sha: null }); continue; }
    if (typeof f.base64 === "string") {
      const { r, j } = await ghJson(env, API("/git/blobs"), { method: "POST", headers: gh(env), body: JSON.stringify({ content: f.base64, encoding: "base64" }) });
      if (!r.ok) throw new Error("blob " + r.status); tree.push({ path: f.path, mode: "100644", type: "blob", sha: j.sha });
    } else if (typeof f.text === "string") tree.push({ path: f.path, mode: "100644", type: "blob", content: f.text });
    else return { status: "bad", path: f.path };
  }
  const { r: rt, j: t } = await ghJson(env, API("/git/trees"), { method: "POST", headers: gh(env), body: JSON.stringify({ base_tree: c.tree.sha, tree }) });
  if (!rt.ok) throw new Error("tree " + rt.status);
  const msg = String(message || "Arbeitsmappe aktualisiert (App)").slice(0, 300);
  const { r: rn, j: n } = await ghJson(env, API("/git/commits"), { method: "POST", headers: gh(env), body: JSON.stringify({ message: msg, tree: t.sha, parents: [head] }) });
  if (!rn.ok) throw new Error("new commit " + rn.status);
  const { r: ru } = await ghJson(env, API(`/git/refs/heads/${CFG.BRANCH}`), { method: "PATCH", headers: gh(env), body: JSON.stringify({ sha: n.sha, force: false }) });
  if (ru.status === 422 || ru.status === 409) return { status: "race" };
  if (!ru.ok) throw new Error("ref " + ru.status);
  return { status: "ok", sha: n.sha };
}
/* ---------- Dropbox (App-Ordner) ---------- */
let DBX_TOK = null, DBX_EXP = 0;
async function dbxToken(env) {
  if (DBX_TOK && Date.now() < DBX_EXP) return DBX_TOK;
  if (!cfg(env, "DBX_REFRESH")) throw new Error("Dropbox nicht eingerichtet (DBX_REFRESH fehlt)");
  const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: cfg(env, "DBX_REFRESH"), client_id: cfg(env, "DBX_APP_KEY"), client_secret: cfg(env, "DBX_APP_SECRET") });
  const r = await fetch("https://api.dropboxapi.com/oauth2/token", { method: "POST", body }); const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error("Dropbox-Anmeldung " + r.status + " " + (j.error_description || j.error || ""));
  DBX_TOK = j.access_token; DBX_EXP = Date.now() + Math.max(60, (j.expires_in || 14400) - 300) * 1000; return DBX_TOK;
}
async function dbx(env, ep, body) {
  const r = await fetch("https://api.dropboxapi.com/2/" + ep, { method: "POST", headers: { Authorization: "Bearer " + await dbxToken(env), "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {} return { r, j, t };
}
/* Dropbox-API-Arg darf nur ASCII enthalten (Umlaute als \\uXXXX) */
const dbxArg = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const docsRoot = env => (cfg(env, "DOCS_ROOT") || CFG.DOCS_ROOT).replace(/\/+$/, "");
function relPath(root, p) { const a = String(p || ""), r = root.toLowerCase(); if (a.toLowerCase() === r) return ""; return a.toLowerCase().startsWith(r + "/") ? a.slice(root.length + 1) : null; }
function safeRel(p) { p = String(p || ""); return p && !p.includes("..") && !p.startsWith("/") && p.length < 600 ? p : null; }
/* Verzeichnis zusammenführen: files = [[rel, Bytes, Datum JJJJ-MM-TT, Hash12]], neu = [[rel, erkannt am]] (nicht beim ersten Vollabgleich) */
function mergeDocs(idx, entries, root, day, initial) {
  idx = idx || {}; const map = new Map((idx.files || []).map(f => [f[0].toLowerCase(), f])); let neu = initial ? [] : (idx.neu || []).slice(); let add = 0, chg = 0, del = 0;
  for (const e of entries || []) {
    const p = relPath(root, e.path_display || e.path_lower); if (p == null || p === "") continue; const k = p.toLowerCase(), tag = e[".tag"];
    if (tag === "deleted") { for (const key of [...map.keys()]) if (key === k || key.startsWith(k + "/")) { map.delete(key); del++; } continue; }
    if (tag !== "file") continue;
    const f = [p, e.size || 0, String(e.server_modified || e.client_modified || "").slice(0, 10), String(e.content_hash || "").slice(0, 12)]; const old = map.get(k);
    if (!old) { add++; if (!initial) neu.push([p, day]); } else if (old[3] !== f[3] || old[1] !== f[1]) { chg++; if (!initial) neu.push([p, day]); }
    map.set(k, f);
  }
  const lim = new Date(Date.parse(day) - CFG.NEU_TAGE * 864e5).toISOString().slice(0, 10); const seen = new Set();
  neu = neu.reverse().filter(n => { const k = n[0].toLowerCase(); if (seen.has(k) || !map.has(k) || n[1] < lim) return false; seen.add(k); return true; }).slice(0, CFG.NEU_MAX).reverse();
  const files = [...map.values()].sort((a, b) => a[0].localeCompare(b[0], "de"));
  return { idx: { v: 1, root, updated: idx.updated || null, cursor: idx.cursor || null, count: files.length, bytes: files.reduce((s, f) => s + (f[1] || 0), 0), files, neu }, add, chg, del };
}
async function readDocIndex(env) {
  const r = await fetch(API(`/contents/${CFG.DOCS_INDEX}?ref=${CFG.BRANCH}`), { headers: gh(env, "application/vnd.github.raw") });
  if (r.status === 404) return null; if (!r.ok) throw new Error("index " + r.status); return await r.json();
}
async function syncDocs(env, full) {
  const root = docsRoot(env), now = new Date().toISOString(), day = now.slice(0, 10);
  const old = await readDocIndex(env); let initial = full || !old || !old.cursor || old.root !== root; const entries = [];
  let res;
  if (!initial) { res = await dbx(env, "files/list_folder/continue", { cursor: old.cursor }); if (res.r.status === 409 && /reset/.test(res.t)) initial = true; }
  if (initial) res = await dbx(env, "files/list_folder", { path: root, recursive: true, limit: 2000, include_deleted: false });
  if (!res.r.ok) throw new Error("Dropbox-Liste " + res.r.status + " " + res.t.slice(0, 200));
  for (;;) { entries.push(...(res.j.entries || [])); if (!res.j.has_more) break; res = await dbx(env, "files/list_folder/continue", { cursor: res.j.cursor }); if (!res.r.ok) throw new Error("Dropbox-Liste " + res.r.status); }
  let m;
  if (!initial) m = mergeDocs(old, entries, root, day, false);
  else { m = mergeDocs(null, entries, root, day, true);
    if (old) { /* Vollabgleich bei vorhandenem Verzeichnis: Unterschiede gegenüber dem alten Stand als neu/gelöscht werten */
      const had = new Map((old.files || []).map(f => [f[0].toLowerCase(), f])), now2 = new Set(m.idx.files.map(f => f[0].toLowerCase()));
      m.idx.neu = (old.neu || []).filter(n => now2.has(n[0].toLowerCase()));
      for (const f of m.idx.files) { const o = had.get(f[0].toLowerCase()); if (!o) { m.add++; m.idx.neu.push([f[0], day]); } else if (o[3] !== f[3] || o[1] !== f[1]) { m.chg++; m.idx.neu.push([f[0], day]); } }
      m.add = m.idx.files.filter(f => !had.has(f[0].toLowerCase())).length; m.del = [...had.keys()].filter(k => !now2.has(k)).length; } }
  m.idx.cursor = res.j.cursor; const changed = !old || m.add || m.chg || m.del || old.root !== root;
  if (!changed) return { ok: true, changed: false, count: m.idx.count, checked: now };
  m.idx.updated = now; const text = JSON.stringify(m.idx);
  for (let i = 0; i < 3; i++) {
    const head = await headCommit(env);
    const c = await commitTree(env, head, [{ path: CFG.DOCS_INDEX, text }], `Dokumente: ${m.add} neu, ${m.chg} geändert, ${m.del} gelöscht (Dropbox-Abgleich)`);
    if (c.status === "ok") return { ok: true, changed: true, count: m.idx.count, add: m.add, chg: m.chg, del: m.del, commit: c.sha, checked: now };
  }
  throw new Error("Commit-Konflikt beim Dokumenten-Abgleich");
}
export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(syncDocs(env, false).catch(e => console.log('docsync', e && e.message || e))); },
  async fetch(req, env) {
    const C = cors(req);
    const J = (s, o, h) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...C, ...(h || {}) } });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: C });
    const url = new URL(req.url); const q = url.searchParams;
    const isDoc = ["doclink", "docthumb", "docget", "docsync"].some(k => q.get(k));
    if (req.method === "GET" && !q.get("manifest") && !q.get("fresh") && !isDoc) return J(200, { ok: true, worker: "gahlendorf-sync v3.0", docs: !!cfg(env, "DBX_REFRESH") });
    if (!same(req.headers.get("X-Read-Key") || "", cfg(env, "READ_KEY"))) return J(401, { ok: false, error: "key" });
    try {
      if (req.method === "GET" && isDoc) {
        if (q.get("docsync") === "1") { if (!cfg(env, "WRITE_KEY") || !same(req.headers.get("X-Write-Key") || "", cfg(env, "WRITE_KEY"))) return J(401, { ok: false, error: "key" }); return J(200, await syncDocs(env, q.get("full") === "1")); }
        const rel = safeRel(q.get("path")); if (!rel) return J(403, { ok: false, error: "path" }); const full = docsRoot(env) + "/" + rel;
        if (q.get("doclink") === "1") { const { r, j, t } = await dbx(env, "files/get_temporary_link", { path: full }); if (!r.ok) return J(r.status === 409 ? 404 : 502, { ok: false, error: t.slice(0, 200) }); return J(200, { ok: true, link: j.link }); }
        const ep = q.get("docthumb") === "1" ? "files/get_thumbnail_v2" : "files/download";
        const arg = q.get("docthumb") === "1" ? { resource: { ".tag": "path", path: full }, format: "jpeg", size: "w480h320", mode: "bestfit" } : { path: full };
        const r = await fetch("https://content.dropboxapi.com/2/" + ep, { method: "POST", headers: { Authorization: "Bearer " + await dbxToken(env), "Dropbox-API-Arg": dbxArg(arg) } });
        if (!r.ok) return J(r.status === 409 ? 404 : 502, { ok: false, error: (await r.text()).slice(0, 200) });
        const len = Number(r.headers.get("Content-Length") || 0); if (len > CFG.MAX_BYTES) return J(413, { ok: false, error: "zu gross" });
        const ext = (rel.split(".").pop() || "").toLowerCase();
        return new Response(r.body, { status: 200, headers: { "Content-Type": q.get("docthumb") === "1" ? "image/jpeg" : (TYPES[ext] || (ext === "pdf" ? "application/pdf" : "application/octet-stream")), "Cache-Control": "private, max-age=3600", ...C } });
      }
      if (req.method === "GET" && q.get("manifest") === "1") {
        const commit = await headCommit(env);
        const { r: rc, j: c } = await ghJson(env, API(`/git/commits/${commit}`)); if (!rc.ok) throw new Error("commit " + rc.status);
        const { r: rt, j: t } = await ghJson(env, API(`/git/trees/${c.tree.sha}?recursive=1`)); if (!rt.ok) throw new Error("tree " + rt.status);
        const files = {}; for (const e of t.tree || []) if (e.type === "blob" && ok(e.path, CFG.READ)) files[e.path] = e.sha;
        return J(200, { ok: true, commit, files }, { "X-Repo-Commit": commit });
      }
      if (req.method === "GET" && q.get("fresh") === "1") {
        const p = q.get("path") || ""; if (!ok(p, CFG.READ) && !ok(p, CFG.DOCS_READ)) return J(403, { ok: false, error: "path" });
        const ref = /^[0-9a-f]{40}$/.test(q.get("ref") || "") ? q.get("ref") : CFG.BRANCH;
        const r = await fetch(API(`/contents/${p.split("/").map(encodeURIComponent).join("/")}?ref=${ref}`), { headers: gh(env, "application/vnd.github.raw") });
        if (r.status === 404) return J(404, { ok: false, error: "no data" }); if (!r.ok) return J(502, { ok: false, error: "raw " + r.status });
        return new Response(r.body, { status: 200, headers: { "Content-Type": TYPES[(p.split(".").pop() || "").toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store", ...C } });
      }
      if (req.method !== "POST" || q.get("commit") !== "1") return J(405, { ok: false, error: "method" });
      if (!cfg(env, "WRITE_KEY") || !same(req.headers.get("X-Write-Key") || "", cfg(env, "WRITE_KEY"))) return J(401, { ok: false, error: "key" });
      const len = Number(req.headers.get("Content-Length") || 0); if (len > CFG.MAX_BYTES) return J(413, { ok: false, error: "zu gross" });
      const body = await req.json();
      if (!body || !/^[0-9a-f]{40}$/.test(body.base || "") || !Array.isArray(body.files) || !body.files.length) return J(400, { ok: false, error: "body" });
      for (const f of body.files) if (!ok(f.path, CFG.WRITE)) return J(403, { ok: false, error: "path " + f.path });
      // Basis muss noch der aktuelle Stand sein – sonst 409 (App holt frisch und wendet neu an)
      const head = await headCommit(env); if (head !== body.base) return J(409, { ok: false, error: "stale base", head });
      const c = await commitTree(env, head, body.files, body.message);
      if (c.status === "bad") return J(400, { ok: false, error: "inhalt " + c.path });
      if (c.status === "race") return J(409, { ok: false, error: "stale base (race)" });
      return J(200, { ok: true, commit: c.sha }, { "X-Repo-Commit": c.sha });
    } catch (e) { return J(502, { ok: false, error: String(e && e.message || e) }); }
  }
};
