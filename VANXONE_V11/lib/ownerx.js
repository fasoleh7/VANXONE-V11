// lib/ownerx.js — pengaturan owner tambahan (banchat, anticall, autoread, autotyping)
'use strict'
const st = require('./jstore').open('ownerx', { banchat: [], anticall: false, autoread: false, autotyping: false, callBlock: false })
module.exports = st

// Auto-reload ownerx.json saat diubah dari dashboard web
try {
  const _fs = require('fs');
  const _path = require('path');
  const _oxPath = _path.join(process.cwd(), 'database', 'ownerx.json');
  _fs.watchFile(_oxPath, { interval: 1500 }, () => {
    try {
      const fresh = JSON.parse(_fs.readFileSync(_oxPath, 'utf8'));
      if (fresh && Array.isArray(fresh.banchat)) st.data.banchat = fresh.banchat;
      if (typeof fresh.anticall === 'boolean') st.data.anticall = fresh.anticall;
      if (typeof fresh.autoread === 'boolean') st.data.autoread = fresh.autoread;
    } catch {}
  });
} catch {}
