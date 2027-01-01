// Hook owner: banchat, autoread, autotyping, anticall
const st = require('../../lib/ownerx')
const seen = new WeakSet()

module.exports = {
  name: 'owner-extra-hook',
  hook: true,
  init(sock) {
    if (seen.has(sock)) return
    seen.add(sock)
    sock.ev.on('call', async (calls) => {
      if (!st.data.anticall) return
      for (const c of calls || []) {
        if (c.status !== 'offer') continue
        try {
          await sock.rejectCall(c.id, c.from)
          await sock.sendMessage(c.from, { text: '◈ Maaf, bot tidak menerima panggilan. Silakan chat saja ya.' })
        } catch (e) { console.log('[ANTICALL]', e.message) }
      }
    })
  },
  async passive({ sock, msg, from, body, prefix, isOwner }) {
    const isCmd = !!body && body.startsWith(prefix)
    if (global._syncWaProfile) global._syncWaProfile(m, sock);
    if (from && from.endsWith("@g.us") && global._syncGroupMeta) global._syncGroupMeta(sock, from);
    if (!isOwner && isCmd && st.data.banchat.includes(from)) return true
    if (!msg.key.fromMe) {
      if (st.data.autoread) sock.readMessages([msg.key]).catch(() => {})
      if (st.data.autotyping && isCmd) sock.sendPresenceUpdate('composing', from).catch(() => {})
    }
    return false
  }
}

// Auto-simpan nama grup & jumlah member untuk dashboard web
;(function setupGroupMetaSync() {
  const _fs = require('fs');
  const _path = require('path');
  const _metaFile = _path.join(process.cwd(), 'database', 'group-names.json');
  const _cache = {};
  try { Object.assign(_cache, JSON.parse(_fs.readFileSync(_metaFile, 'utf8'))); } catch {}

  function saveMeta() {
    try {
      _fs.writeFileSync(_metaFile + '.tmp', JSON.stringify(_cache, null, 2));
      _fs.renameSync(_metaFile + '.tmp', _metaFile);
    } catch {}
  }

  global._syncGroupMeta = async (sock, jid) => {
    try {
      if (!sock) return;
      if (jid && jid.endsWith('@g.us')) {
        if (_cache[jid] && Date.now() - (_cache[jid].updatedAt || 0) < 300000) return;
        const meta = await sock.groupMetadata(jid);
        if (meta && meta.subject) {
          _cache[jid] = {
            subject: meta.subject,
            size: Array.isArray(meta.participants) ? meta.participants.length : (meta.size || 0),
            updatedAt: Date.now()
          };
          saveMeta();
        }
      } else if (typeof sock.groupFetchAllParticipating === 'function') {
        const all = await sock.groupFetchAllParticipating();
        for (const [id, meta] of Object.entries(all || {})) {
          if (id.endsWith('@g.us') && meta && meta.subject) {
            _cache[id] = {
              subject: meta.subject,
              size: Array.isArray(meta.participants) ? meta.participants.length : (meta.size || 0),
              updatedAt: Date.now()
            };
          }
        }
        saveMeta();
      }
    } catch {}
  };

  // Sinkronkan semua grup 15 detik setelah bot online
  setTimeout(() => {
    const s = global.sock || global.conn;
    if (s) global._syncGroupMeta(s);
  }, 15000);
})();

// Auto-simpan @username WhatsApp & pemetaan LID ke nomor asli untuk dashboard web
;(function setupWaProfileSync() {
  const _fs = require('fs');
  const _path = require('path');
  const _profFile = _path.join(process.cwd(), 'database', 'wa-profiles.json');
  const _profiles = {};
  try { Object.assign(_profiles, JSON.parse(_fs.readFileSync(_profFile, 'utf8'))); } catch {}

  let _dirty = false;
  setInterval(() => {
    if (!_dirty) return;
    _dirty = false;
    try {
      _fs.writeFileSync(_profFile + '.tmp', JSON.stringify(_profiles, null, 2));
      _fs.renameSync(_profFile + '.tmp', _profFile);
    } catch {}
  }, 5000);

  global._syncWaProfile = (m, sock) => {
    try {
      if (!m) return;
      const rawSender = m.sender || m.key?.participant || m.key?.remoteJid || '';
      const cleanId = String(rawSender).split('@')[0].split(':')[0].replace(/\D/g, '');
      if (!cleanId || cleanId.length < 8) return;

      const altJid = m.key?.participantAlt || m.key?.remoteJidAlt || m.senderAlt || '';
      const cleanAlt = String(altJid).split('@')[0].split(':')[0].replace(/\D/g, '');

      const rawUser = m.username || m.key?.username || m.pushUsername || (sock?.contacts?.[rawSender]?.username) || '';
      const cleanUser = rawUser ? (String(rawUser).startsWith('@') ? String(rawUser) : '@' + String(rawUser)) : '';
      const pushName = m.pushName || '';

      const prev = _profiles[cleanId] || {};
      const next = {
        phone: (cleanId.startsWith('62') && cleanId.length <= 13) ? cleanId : (cleanAlt.startsWith('62') ? cleanAlt : (prev.phone || '')),
        lid: cleanId.length >= 14 ? cleanId : (cleanAlt.length >= 14 ? cleanAlt : (prev.lid || '')),
        username: cleanUser || prev.username || '',
        pushName: pushName || prev.pushName || '',
        updatedAt: Date.now()
      };

      if (
        next.phone !== prev.phone ||
        next.lid !== prev.lid ||
        next.username !== prev.username ||
        next.pushName !== prev.pushName
      ) {
        _profiles[cleanId] = next;
        if (cleanAlt && cleanAlt.length >= 8) {
          _profiles[cleanAlt] = { ...(_profiles[cleanAlt] || {}), ...next };
        }
        _dirty = true;
      }
    } catch {}
  };
})();
