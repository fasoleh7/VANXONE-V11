// lib/identity.js — pemetaan identitas WhatsApp: nomor (PN) <-> ID acak (@lid).
// Penyebab "sudah di-addprem / addowner tapi tetap disuruh lagi": owner memasukkan NOMOR (628xxx), padahal WhatsApp
// sekarang sering mengirim pengirim sebagai @lid (angka lain). Dua angka itu orang yang sama, jadi disimpan sebagai pasangan
// (dipelajari dari tiap pesan, metadata grup, dan pemetaan Baileys) lalu semua cek premium/owner memakai SEMUA alias.
'use strict'
const { createStore } = require('./store')

const st = createStore('identity', { map: {} }) // id -> [alias, ...] (dua arah)
const MAX = 20000
const userOf = (j) => String(j || '').split('@')[0].split(':')[0]
const digits = (j) => userOf(j).replace(/\D/g, '')
const isLidJid = (j) => /@lid$/.test(String(j || ''))
const pending = new Map() // lid -> promise (hindari panggilan ganda)

function link(a, b) {
  a = userOf(a); b = userOf(b)
  if (!a || !b || a === b) return false
  const m = st.data.map
  const la = (m[a] = m[a] || [])
  const lb = (m[b] = m[b] || [])
  let changed = false
  if (!la.includes(b)) { la.push(b); changed = true }
  if (!lb.includes(a)) { lb.push(a); changed = true }
  if (changed) {
    const keys = Object.keys(m)
    if (keys.length > MAX) for (const k of keys.slice(0, keys.length - MAX)) delete m[k]
    st.save()
  }
  return changed
}

// semua ID yang diketahui milik orang yang sama (termasuk dirinya sendiri)
function aliases(jid) {
  const root = userOf(jid)
  if (!root) return []
  const seen = new Set([root])
  const q = [root]
  while (q.length && seen.size < 12) {
    const x = q.pop()
    for (const y of st.data.map[x] || []) if (!seen.has(y)) { seen.add(y); q.push(y) }
  }
  return [...seen]
}
const same = (a, b) => { const A = aliases(a); return A.includes(userOf(b)) }

// field cadangan Baileys v7 pada pesan: nomor asli muncul di *Alt / *Pn saat pengirim berupa @lid
const ALT_KEYS = ['participantPn', 'senderPn', 'remoteJidAlt', 'participantAlt', 'participant_pn']
function learnFromMsg(msg) {
  const k = (msg && msg.key) || {}
  const primary = [k.participant, k.remoteJid, msg && msg.participant].find((x) => x && !String(x).endsWith('@g.us') && !/broadcast$/.test(x))
  if (!primary) return
  for (const f of ALT_KEYS) if (k[f] && userOf(k[f]) !== userOf(primary)) link(primary, k[f])
}

// metadata grup v7: peserta { id, lid, phoneNumber, jid }
function learnParticipants(list) {
  for (const p of list || []) {
    if (!p || typeof p !== 'object') continue
    const ids = [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean)
    const lid = ids.find(isLidJid)
    const pn = ids.find((x) => !isLidJid(x))
    if (lid && pn) link(lid, pn)
  }
}

// pemetaan internal Baileys (signalRepository.lidMapping) — async, dipanggil sekali per ID baru
async function resolveVia(sock, jid) {
  const id = userOf(jid)
  if (!isLidJid(jid) || (st.data.map[id] || []).length) return
  const lm = sock && sock.signalRepository && sock.signalRepository.lidMapping
  if (!lm || typeof lm.getPNForLID !== 'function') return
  if (pending.has(id)) return pending.get(id)
  const p = Promise.resolve()
    .then(() => lm.getPNForLID(String(jid).includes(':') ? jid : id + '@lid'))
    .then((pn) => { if (pn) link(jid, pn) })
    .catch(() => {})
    .finally(() => pending.delete(id))
  pending.set(id, p)
  return Promise.race([p, new Promise((r) => setTimeout(r, 800))])
}

async function learn(sock, msg, sender) {
  try { learnFromMsg(msg) } catch {}
  try { await resolveVia(sock, sender) } catch {}
}

module.exports = { link, aliases, same, learn, learnFromMsg, learnParticipants, resolveVia, userOf, digits, st }
