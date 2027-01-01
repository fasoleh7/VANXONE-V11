const fs = require("fs");
const path = require("path");

const BOT_DIR = "/data/data/com.termux/files/home/VANXONE_V11";
const DB_DIR = path.join(BOT_DIR, "database");

function readJson(file, fallback) {
  try {
    const p = path.join(DB_DIR, file);
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  const p = path.join(DB_DIR, file);
  const tmp = p + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, p);
}

function getOwnersAndPrem() {
  const owners = new Set(["6285157082884"]);
  const prems = new Set();
  try {
    const setRaw = fs.readFileSync(path.join(BOT_DIR, "settings.js"), "utf8");
    const m = setRaw.match(/global\.ownernumber\s*=\s*['"]([^'"]+)['"]/);
    if (m && m[1]) owners.add(m[1].replace(/\D/g, ""));
  } catch {}
  const ownDb = readJson("owners.json", { ids: [] });
  (ownDb.ids || []).forEach((id) => owners.add(String(id).replace(/\D/g, "")));
  const vxDb = readJson("-_vanXone.json", { prem: [] });
  (vxDb.prem || []).forEach((id) => prems.add(String(id).replace(/\D/g, "")));
  return { owners, prems };
}

function buildIdentityResolver(identityDb, waProfiles) {
  const lidToPhone = new Map();
  const phoneToLid = new Map();

  const isPhone = (s) => /^62\d{8,12}$/.test(s) || (/^\d{10,13}$/.test(s) && !s.startsWith("2") && !s.startsWith("1"));
  const isLid = (s) => /^\d{14,17}$/.test(s) || (/^\d{13,17}$/.test(s) && !isPhone(s));

  const linkPair = (a, b) => {
    const ca = String(a || "").replace(/\D/g, "");
    const cb = String(b || "").replace(/\D/g, "");
    if (!ca || !cb || ca === cb) return;
    if (isLid(ca) && isPhone(cb)) {
      lidToPhone.set(ca, cb);
      phoneToLid.set(cb, ca);
    } else if (isPhone(ca) && isLid(cb)) {
      lidToPhone.set(cb, ca);
      phoneToLid.set(ca, cb);
    }
  };

  const mapObj = (identityDb && identityDb.map) || {};
  for (const [k, vals] of Object.entries(mapObj)) {
    if (Array.isArray(vals)) {
      vals.forEach((v) => linkPair(k, v));
    }
  }

  for (const [k, prof] of Object.entries(waProfiles || {})) {
    if (prof.lid && prof.phone) linkPair(prof.lid, prof.phone);
    if (prof.phone) linkPair(k, prof.phone);
    if (prof.lid) linkPair(k, prof.lid);
  }

  return {
    resolve(id) {
      const clean = String(id || "").replace(/\D/g, "");
      if (lidToPhone.has(clean)) {
        return { canonical: lidToPhone.get(clean), lid: clean, isUnresolvedLid: false };
      }
      if (phoneToLid.has(clean)) {
        return { canonical: clean, lid: phoneToLid.get(clean), isUnresolvedLid: false };
      }
      return { canonical: clean, lid: isLid(clean) ? clean : "", isUnresolvedLid: isLid(clean) };
    }
  };
}

function getBotSnapshot() {
  const usersDb = readJson("users.json", {});
  const statsDb = readJson("cmdstats.json", { total: 0, users: {}, cmds: {} });
  const vxDb = readJson("vanxone-db.json", { chats: {}, settings: {} });
  const ownerx = readJson("ownerx.json", { banchat: [], anticall: false, autoread: false });
  const activity = readJson("activity.json", { groups: {} });
  const groupNames = readJson("group-names.json", {});
  const identityDb = readJson("identity.json", { map: {} });
  const waProfiles = readJson("wa-profiles.json", {});
  const { owners, prems } = getOwnersAndPrem();
  const resolver = buildIdentityResolver(identityDb, waProfiles);

  const banchatSet = new Set(ownerx.banchat || []);

  const rawIds = new Set([
    ...owners,
    ...Object.keys(usersDb).map((k) => k.replace(/\D/g, "")),
    ...Object.keys(statsDb.users || {}).map((k) => k.replace(/\D/g, "")),
    ...Object.keys(identityDb.map || {}).map((k) => k.replace(/\D/g, ""))
  ]);

  const mergedMap = new Map();

  for (const raw of rawIds) {
    if (!raw || raw === "62812" || raw.length < 8) continue;
    const { canonical, lid, isUnresolvedLid } = resolver.resolve(raw);
    const u = usersDb[raw] || usersDb[raw + "@s.whatsapp.net"] || {};
    const st = (statsDb.users && statsDb.users[raw]) || { n: 0 };
    const prof = waProfiles[raw] || waProfiles[canonical] || (lid ? waProfiles[lid] : null) || {};

    if (!mergedMap.has(canonical)) {
      mergedMap.set(canonical, {
        number: canonical,
        lid: lid || "",
        isUnresolvedLid,
        name: "",
        username: "",
        isOwner: false,
        isPrem: false,
        limit: null,
        cmdCount: 0
      });
    }

    const entry = mergedMap.get(canonical);
    if (lid && !entry.lid) entry.lid = lid;
    if (!isUnresolvedLid) entry.isUnresolvedLid = false;
    if (owners.has(raw) || owners.has(canonical)) entry.isOwner = true;
    if (prems.has(raw) || prems.has(canonical) || Boolean(u.premium)) entry.isPrem = true;
    if (u.name && (!entry.name || entry.name === "-")) entry.name = u.name;
    if (prof.pushName && (!entry.name || entry.name === "-")) entry.name = prof.pushName;
    if (prof.username && !entry.username) entry.username = prof.username;
    if (typeof u.limit === "number") {
      entry.limit = entry.limit === null ? u.limit : Math.min(entry.limit, u.limit);
    }
    entry.cmdCount += (st.n || 0);
  }

  const users = Array.from(mergedMap.values()).map((e) => {
    const isUnlimited = e.isOwner || e.isPrem;
    return {
      number: e.number,
      lid: e.lid,
      isUnresolvedLid: e.isUnresolvedLid,
      name: e.name || (e.isOwner ? "Owner Utama" : "-"),
      username: e.username || "",
      role: e.isOwner ? "OWNER" : e.isPrem ? "PREMIUM" : "USER",
      limit: isUnlimited ? "UNLIMITED" : (e.limit !== null ? e.limit : 25),
      isUnlimited,
      cmdCount: e.cmdCount
    };
  });

  users.sort((a, b) => {
    const rank = { OWNER: 0, PREMIUM: 1, USER: 2 };
    if (rank[a.role] !== rank[b.role]) return rank[a.role] - rank[b.role];
    if (a.isUnresolvedLid !== b.isUnresolvedLid) return a.isUnresolvedLid ? 1 : -1;
    return b.cmdCount - a.cmdCount;
  });

  const chatKeys = new Set([
    ...Object.keys(groupNames || {}),
    ...Object.keys(vxDb.chats || {}),
    ...Object.keys(activity.groups || {}),
    ...(ownerx.banchat || [])
  ]);

  const groups = [];
  for (const jid of chatKeys) {
    if (!jid.endsWith("@g.us")) continue;
    const meta = (vxDb.chats && vxDb.chats[jid]) || {};
    const gInfo = groupNames[jid] || {};
    const act = (activity.groups && activity.groups[jid]) || {};
    const activeMembers = Object.keys(act).length;
    const isMuted = banchatSet.has(jid) || Boolean(meta.isBanned);
    groups.push({
      jid,
      name: gInfo.subject || meta.subject || meta.name || `Grup (${jid.split("@")[0].slice(-6)})`,
      totalMembers: gInfo.size || activeMembers,
      activeMembers,
      muted: isMuted
    });
  }

  // Urutkan grup AKTIF di bagian paling atas
  groups.sort((a, b) => {
    if (a.muted !== b.muted) return a.muted ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  return {
    totalCommands: statsDb.total || 0,
    totalUsers: users.length,
    totalGroups: groups.length,
    activeGroups: groups.filter((g) => !g.muted).length,
    mutedGroups: groups.filter((g) => g.muted).length,
    users,
    groups
  };
}

function registerBotRoutes(app, requireAuth) {
  app.get("/api/bot/status", requireAuth, (req, res) => {
    res.json({ ok: true, data: getBotSnapshot() });
  });

  app.post("/api/bot/group-toggle", requireAuth, (req, res) => {
    const { jid, mute } = req.body || {};
    if (!jid || !String(jid).endsWith("@g.us")) {
      return res.status(400).json({ ok: false, error: "JID grup tidak valid" });
    }
    const ownerx = readJson("ownerx.json", { banchat: [], anticall: false, autoread: false, autotyping: false, callBlock: false });
    const list = new Set(ownerx.banchat || []);
    if (mute) list.add(jid);
    else list.delete(jid);
    ownerx.banchat = Array.from(list);
    writeJson("ownerx.json", ownerx);
    res.json({ ok: true, jid, muted: Boolean(mute) });
  });

  app.post("/api/bot/user-limit", requireAuth, (req, res) => {
    const { number, lid, limit } = req.body || {};
    const num = String(number || "").replace(/\D/g, "");
    const cleanLid = String(lid || "").replace(/\D/g, "");
    if (!num) return res.status(400).json({ ok: false, error: "Nomor tidak valid" });
    const usersDb = readJson("users.json", {});
    const newLim = Number(limit);
    if (!usersDb[num]) usersDb[num] = { name: "", exp: 0, level: 0, money: 0, limit: newLim };
    else usersDb[num].limit = newLim;
    if (cleanLid && usersDb[cleanLid]) usersDb[cleanLid].limit = newLim;
    writeJson("users.json", usersDb);
    res.json({ ok: true, number: num, limit: newLim });
  });

  app.get("/bot", requireAuth, (req, res) => {
    res.send(`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>vanXone Bot Control & Monitoring</title>
<style>
  :root { --bg:#0b0f17; --card:#131a26; --border:#1f2937; --text:#e5e7eb; --muted:#9ca3af; --accent:#38bdf8; --green:#10b981; --red:#ef4444; --amber:#f59e0b; --purple:#a855f7; }
  * { box-sizing:border-box; font-family:system-ui,-apple-system,sans-serif; }
  body { margin:0; background:var(--bg); color:var(--text); padding:16px; }
  .wrap { max-width:1040px; margin:0 auto; }
  .top { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:18px; }
  .top h1 { font-size:1.25rem; margin:0; }
  .nav a { color:var(--accent); text-decoration:none; font-size:.9rem; border:1px solid var(--border); padding:6px 12px; border-radius:8px; background:var(--card); }
  .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:12px; margin-bottom:20px; }
  .stat { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:14px; }
  .stat .lbl { color:var(--muted); font-size:.8rem; }
  .stat .val { font-size:1.5rem; font-weight:700; margin-top:4px; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:16px; margin-bottom:18px; }
  .card-head { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; }
  .card-head h2 { font-size:1rem; margin:0; display:flex; align-items:center; gap:8px; }
  .toolbar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin:12px 0; }
  .pill { background:#1f2937; color:var(--muted); border:1px solid #374151; padding:5px 11px; border-radius:999px; cursor:pointer; font-size:.78rem; font-weight:600; transition:.15s; }
  .pill:hover { border-color:var(--accent); color:var(--text); }
  .pill.active { background:rgba(56,189,248,.16); color:var(--accent); border-color:var(--accent); }
  .search-box { background:#0b0f17; color:var(--text); border:1px solid #374151; padding:6px 10px; border-radius:8px; font-size:.82rem; min-width:190px; flex:1; max-width:280px; }
  .search-box:focus { outline:none; border-color:var(--accent); }
  .tbl-wrap { overflow-x:auto; max-height:480px; overflow-y:auto; }
  table { width:100%; border-collapse:collapse; font-size:.88rem; }
  th, td { text-align:left; padding:10px 8px; border-bottom:1px solid var(--border); vertical-align:middle; }
  th { color:var(--muted); font-weight:600; font-size:.78rem; text-transform:uppercase; position:sticky; top:0; background:var(--card); z-index:1; }
  .badge { padding:3px 8px; border-radius:999px; font-size:.72rem; font-weight:700; display:inline-block; }
  .OWNER { background:rgba(56,189,248,.15); color:var(--accent); }
  .PREMIUM { background:rgba(245,158,11,.15); color:var(--amber); }
  .USER { background:rgba(156,163,175,.15); color:var(--muted); }
  .uname { background:rgba(168,85,247,.16); color:#d8b4fe; border:1px solid rgba(168,85,247,.3); padding:2px 8px; border-radius:999px; font-size:.76rem; font-weight:600; }
  .lid-tag { font-size:.72rem; color:var(--muted); display:block; margin-top:2px; }
  .unlim { color:var(--green); font-weight:700; }
  .switch { position:relative; display:inline-block; width:46px; height:24px; }
  .switch input { opacity:0; width:0; height:0; }
  .slider { position:absolute; cursor:pointer; inset:0; background:#374151; transition:.2s; border-radius:24px; }
  .slider:before { position:absolute; content:""; height:18px; width:18px; left:3px; bottom:3px; background:white; transition:.2s; border-radius:50%; }
  input:checked + .slider { background:var(--green); }
  input:checked + .slider:before { transform:translateX(22px); }
  .btn-sm { background:#1f2937; color:var(--text); border:1px solid #374151; padding:5px 10px; border-radius:6px; cursor:pointer; font-size:.78rem; font-weight:600; }
  .btn-sm:hover { border-color:var(--accent); }
  .status-txt { font-size:.78rem; margin-left:8px; font-weight:600; }
  .hidden { display:none !important; }
</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <h1>vanXone Bot — Database & Group Control</h1>
    <div class="nav"><a href="/">← Server Monitor</a></div>
  </div>

  <div class="stats">
    <div class="stat"><div class="lbl">Total User</div><div class="val" id="s-users">-</div></div>
    <div class="stat"><div class="lbl">Grup Aktif</div><div class="val" id="s-active" style="color:var(--green)">-</div></div>
    <div class="stat"><div class="lbl">Grup Mute</div><div class="val" id="s-muted" style="color:var(--amber)">-</div></div>
    <div class="stat"><div class="lbl">Hit Perintah</div><div class="val" id="s-cmds" style="color:var(--accent)">-</div></div>
  </div>

  <!-- CARD KONTROL GRUP -->
  <div class="card">
    <div class="card-head">
      <h2>Kontrol Respon Grup <span id="g-count-badge" style="font-size:.78rem;color:var(--muted);font-weight:400"></span></h2>
      <button class="btn-sm" id="btn-toggle-groups" onclick="toggleSection('sec-groups', 'btn-toggle-groups', 'Daftar Grup')">Sembunyikan</button>
    </div>

    <div id="sec-groups">
      <div class="toolbar">
        <button class="pill active" data-filter="all" onclick="setGroupFilter('all', this)">Semua</button>
        <button class="pill" data-filter="active" onclick="setGroupFilter('active', this)">Aktif Saja</button>
        <button class="pill" data-filter="muted" onclick="setGroupFilter('muted', this)">Mute Saja</button>
        <input type="text" class="search-box" id="search-group" placeholder="Cari nama grup..." oninput="renderGroups()">
      </div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Nama Grup</th><th>Member</th><th>Respon Bot</th></tr></thead>
          <tbody id="tbl-groups"><tr><td colspan="3" style="color:var(--muted)">Memuat data grup...</td></tr></tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- CARD DATABASE USER -->
  <div class="card">
    <div class="card-head">
      <h2>Database Nomor, Username WA & Sisa Limit <span id="u-count-badge" style="font-size:.78rem;color:var(--muted);font-weight:400"></span></h2>
      <div style="display:flex;gap:8px">
        <button class="btn-sm" onclick="loadData()">Refresh</button>
        <button class="btn-sm" id="btn-toggle-users" onclick="toggleSection('sec-users', 'btn-toggle-users', 'Daftar Nomor')">Sembunyikan</button>
      </div>
    </div>

    <div id="sec-users">
      <div class="toolbar">
        <input type="text" class="search-box" id="search-user" placeholder="Cari nomor, @username, atau nama..." oninput="renderUsers()">
      </div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Nomor WA / LID</th><th>Username WA</th><th>Nama</th><th>Status</th><th>Sisa Limit</th><th>Hit CMD</th><th>Aksi</th></tr></thead>
          <tbody id="tbl-users"><tr><td colspan="7" style="color:var(--muted)">Memuat database user...</td></tr></tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<script>
let cachedData = { groups: [], users: [] };
let currentGroupFilter = 'all';

function toggleSection(secId, btnId, label) {
  const sec = document.getElementById(secId);
  const btn = document.getElementById(btnId);
  const isHidden = sec.classList.toggle('hidden');
  btn.textContent = isHidden ? 'Tampilkan ' + label : 'Sembunyikan';
}

function setGroupFilter(mode, el) {
  currentGroupFilter = mode;
  document.querySelectorAll('.pill[data-filter]').forEach(p => p.classList.remove('active'));
  el.classList.add('active');
  renderGroups();
}

function renderGroups() {
  const q = (document.getElementById('search-group').value || '').toLowerCase().trim();
  const filtered = cachedData.groups.filter(g => {
    if (currentGroupFilter === 'active' && g.muted) return false;
    if (currentGroupFilter === 'muted' && !g.muted) return false;
    if (q && !g.name.toLowerCase().includes(q) && !g.jid.toLowerCase().includes(q)) return false;
    return true;
  });

  document.getElementById('g-count-badge').textContent = '(' + filtered.length + ' dari ' + cachedData.groups.length + ')';
  const gBody = document.getElementById('tbl-groups');
  if (!filtered.length) {
    gBody.innerHTML = '<tr><td colspan="3" style="color:var(--muted)">Tidak ada grup yang cocok dengan filter.</td></tr>';
    return;
  }
  gBody.innerHTML = filtered.map(g => \`
    <tr>
      <td><strong style="font-size:.95rem">\${g.name}</strong><br><span style="font-size:.74rem;color:var(--muted)">\${g.jid}</span></td>
      <td>\${g.totalMembers} member</td>
      <td>
        <label class="switch">
          <input type="checkbox" \${!g.muted ? 'checked' : ''} onchange="toggleGroup('\${g.jid}', !this.checked, this)">
          <span class="slider"></span>
        </label>
        <span class="status-txt" style="color:\${!g.muted ? 'var(--green)' : 'var(--red)'}">\${!g.muted ? 'AKTIF' : 'MUTE'}</span>
      </td>
    </tr>
  \`).join('');
}

function renderUsers() {
  const q = (document.getElementById('search-user').value || '').toLowerCase().trim();
  const filtered = cachedData.users.filter(u => {
    if (!q) return true;
    return u.number.includes(q) ||
      (u.lid && u.lid.includes(q)) ||
      (u.username && u.username.toLowerCase().includes(q)) ||
      (u.name && u.name.toLowerCase().includes(q));
  });

  document.getElementById('u-count-badge').textContent = '(' + filtered.length + ' dari ' + cachedData.users.length + ')';
  const uBody = document.getElementById('tbl-users');
  if (!filtered.length) {
    uBody.innerHTML = '<tr><td colspan="7" style="color:var(--muted)">Tidak ada nomor/user yang cocok.</td></tr>';
    return;
  }
  uBody.innerHTML = filtered.map(u => \`
    <tr>
      <td>
        <strong>\${u.isUnresolvedLid ? 'LID: ' + u.number : '+' + u.number}</strong>
        \${(!u.isUnresolvedLid && u.lid) ? '<span class="lid-tag">LID: ' + u.lid + '</span>' : ''}
      </td>
      <td>\${u.username ? '<span class="uname">' + u.username + '</span>' : '<span style="color:var(--muted);font-size:.78rem">-</span>'}</td>
      <td>\${u.name}</td>
      <td><span class="badge \${u.role}">\${u.role}</span></td>
      <td>\${u.isUnlimited ? '<span class="unlim">∞ UNLIMITED</span>' : '<strong>' + u.limit + '</strong>'}</td>
      <td>\${u.cmdCount}x</td>
      <td>\${u.isUnlimited ? '-' : '<button class="btn-sm" onclick="editLimit(\\'' + u.number + '\\',\\'' + (u.lid || '') + '\\',' + u.limit + ')">Ubah Limit</button>'}</td>
    </tr>
  \`).join('');
}

async function loadData() {
  const res = await fetch('/api/bot/status');
  const json = await res.json();
  if (!json.ok) return;
  const d = json.data;
  cachedData = d;
  document.getElementById('s-users').textContent = d.totalUsers;
  document.getElementById('s-active').textContent = d.activeGroups;
  document.getElementById('s-muted').textContent = d.mutedGroups;
  document.getElementById('s-cmds').textContent = d.totalCommands;
  renderGroups();
  renderUsers();
}

async function toggleGroup(jid, mute, el) {
  el.disabled = true;
  await fetch('/api/bot/group-toggle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jid, mute })
  });
  await loadData();
}

async function editLimit(num, lid, cur) {
  const val = prompt('Masukkan jumlah limit baru untuk +' + num + ':', cur);
  if (val === null || isNaN(Number(val))) return;
  await fetch('/api/bot/user-limit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ number: num, lid, limit: Number(val) })
  });
  await loadData();
}

loadData();
setInterval(loadData, 10000);
</script>
</body>
</html>`);
  });
}

module.exports = { registerBotRoutes };
