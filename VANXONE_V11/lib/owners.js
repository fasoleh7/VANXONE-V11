// Pengenal owner yang tahan ID acak WhatsApp (@lid): nomor dari settings.js + daftar tersimpan (.addowner / .claimowner)
const crypto = require('crypto')
const config = require('../config')
const { createStore } = require('./store')
const { userOf } = require('./utils')
const identity = require('./identity')

const store = createStore('owners', { ids: [] })
const digits = (x) => String(x || '').replace(/\D/g, '')

const fixed = () => [...new Set([...(config.ownerNumbers || []), config.ownerNumber].map(digits).filter(Boolean))]
// owner di Telegram / Discord: ID akun dari settings.js (global.telegram.owners / global.discord.owners) -> userOf() = tg_<id> / dc_<id>
const platformOwners = () => [
  ...[].concat((global.telegram && global.telegram.owners) || []).map((x) => 'tg_' + String(x).replace(/\D/g, '')),
  ...[].concat((global.discord && global.discord.owners) || []).map((x) => 'dc_' + String(x).replace(/\D/g, ''))
].filter((x) => x.length > 3)
const all = () => [...new Set([...fixed(), ...platformOwners(), ...store.data.ids])]

const isOwner = (jid) => {
  if (!jid) return false
  const list = all()
  return identity.aliases(jid).some((a) => list.includes(a))
}

// Cadangan: Baileys kadang menyertakan nomor asli di field alternatif saat pengirim berupa @lid
function isOwnerMsg(msg) {
  const k = msg?.key || {}
  try { identity.learnFromMsg(msg) } catch {}
  return [k.participantPn, k.senderPn, k.remoteJidAlt, k.participantAlt, k.participant_pn].some((j) => j && isOwner(j))
}

function add(idOrJid) {
  const id = userOf(String(idOrJid).includes('@') ? idOrJid : `${digits(idOrJid)}@s.whatsapp.net`)
  if (!id) return false
  const list = all()
  let added = false
  for (const a of identity.aliases(id)) if (!list.includes(a) && !store.data.ids.includes(a)) { store.data.ids.push(a); added = true }
  if (added) store.save()
  return added
}
function remove(idOrJid) {
  const id = userOf(String(idOrJid).includes('@') ? idOrJid : `${digits(idOrJid)}@s.whatsapp.net`)
  if (identity.aliases(id).some((a) => fixed().includes(a))) return 'fixed'
  const al = identity.aliases(id)
  const before = store.data.ids.length
  store.data.ids = store.data.ids.filter((x) => !al.includes(x))
  if (store.data.ids.length === before) return false
  store.save()
  return true
}

// ---- Kode klaim: dicetak di konsol saat bot start, dipakai lewat chat pribadi: .claimowner <kode> ----
const claim = { code: null, expires: 0, tries: new Map() }
function newClaimCode(ttlMs = 30 * 60 * 1000) {
  claim.code = crypto.randomBytes(4).toString('hex').toUpperCase()
  claim.expires = Date.now() + ttlMs
  claim.tries.clear()
  return claim.code
}
function tryClaim(jid, input) {
  const who = userOf(jid)
  const t = (claim.tries.get(who) || []).filter((x) => Date.now() - x < 10 * 60 * 1000)
  if (t.length >= 5) return { error: 'Terlalu banyak percobaan. Tunggu 10 menit.' }
  if (!claim.code || Date.now() > claim.expires) return { error: 'Tidak ada kode klaim aktif. Restart bot untuk membuat kode baru (lihat konsol).' }
  const a = Buffer.from(String(input || '').trim().toUpperCase())
  const b = Buffer.from(claim.code)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    t.push(Date.now())
    claim.tries.set(who, t)
    return { error: 'Kode salah.' }
  }
  claim.code = null // sekali pakai
  add(jid)
  return { ok: true, id: who }
}

module.exports = { isOwner, isOwnerMsg, add, remove, all, fixed, newClaimCode, tryClaim, store }
