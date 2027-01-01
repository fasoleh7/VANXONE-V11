// Titik masuk bot × - vanXone </> (panel/VPS: jadikan index.js sebagai file utama). Isi bot ada di lib/core/bot.js
// Folder kerja dibuat otomatis, jadi tidak perlu ada di repo.
const fs = require('fs')
const path = require('path')
for (const d of ['tmp', 'temp', 'data', 'store', 'database', 'media', 'session']) {
  try { fs.mkdirSync(path.join(__dirname, d), { recursive: true }) } catch {}
}
require('./lib/core/bot')
