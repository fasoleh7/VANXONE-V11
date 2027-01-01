// lib/groupevents.js — SATU-SATUNYA pengirim peristiwa anggota grup: welcome, goodbye, notif promote/demote.
// Sebelumnya pengirim welcome/goodbye hanya ada di handler bawaan engine lama yang tidak pernah dijalankan,
// sedangkan perintahnya (.welcome, .setwelcome, .goodbye ...) menulis ke database engine3 -> hasilnya "aktif tapi tidak jalan".
// Sekarang semua perintah (engine3: welcome/goodbye/setwelcome/setgoodbye/reset*/tes*/welcomeall/setwelcometype ...)
// dan pengirim ini memakai database yang SAMA (database/vanxone/groups.json lewat vanxone-database.js).
'use strict'
const { userOf, isBot } = require('./utils')

const modreg = require('./adapter/modreg.js')
const PACK = 'engine3'
const seen = new Map() // anti kirim ganda: "grup|user|aksi" -> waktu (peristiwa add/remove kadang datang dobel)
const DEDUP_MS = 20000

function db() {
  return require('./ext/src/lib/vanxone-database.js').getDatabase()
}
const groupData = (jid) => { try { return db().getGroup(jid) || {} } catch { return {} } }

// objek peserta Baileys v7 bisa { id (lid), phoneNumber, jid, admin } atau string — ambil JID nomor (bukan @lid) bila ada
function pickJid(p) {
  if (!p) return ''
  if (typeof p === 'string') return p
  const cands = [p.phoneNumber, p.jid, p.id, p.lid].filter((x) => typeof x === 'string' && x)
  return cands.find((x) => !x.endsWith('@lid')) || cands[0] || ''
}

async function senders() {
  const out = {}
  try { out.welcome = (await modreg.get(PACK, 'group/welcome')).sendWelcomeMessage } catch {}
  try { out.goodbye = (await modreg.get(PACK, 'group/goodbye')).sendGoodbyeMessage } catch {}
  return out
}

function isDup(key) {
  const now = Date.now()
  for (const [k, t] of seen) if (now - t > DEDUP_MS) seen.delete(k)
  if (seen.has(key)) return true
  seen.set(key, now)
  return false
}

async function notifyRole(sock, groupJid, jid, author, kind) {
  const label = kind === 'promote' ? 'dijadikan admin' : 'tidak lagi menjadi admin'
  const by = author ? `\n_Oleh @${userOf(author)}_` : ''
  const mentions = [jid, author].filter(Boolean)
  const custom = groupData(groupJid)[kind === 'promote' ? 'promoteText' : 'demoteText']
  const text = custom
    ? String(custom).replace(/@user\b/gi, `@${userOf(jid)}`) + by
    : `${kind === 'promote' ? '◈' : '◇'} @${userOf(jid)} ${label}.${by}`
  await sock.sendMessage(groupJid, { text, mentions })
}

async function onParticipants(sock, ev) {
  const { id: groupJid, participants, action, author } = ev || {}
  if (!groupJid || !Array.isArray(participants) || !participants.length) return
  if (!['add', 'remove', 'promote', 'demote'].includes(action)) return

  try { require('./adapter/e3.js').extend(sock) } catch {}
  const gd = groupData(groupJid)

  // tidak ada yang perlu dikirim? hemat panggilan groupMetadata
  const wantWelcome = action === 'add' && (gd.welcome === true || gd.welcome === 1 || gd.welcome === 'true')
  const wantBye = action === 'remove' && (gd.goodbye === true || gd.leave === true)
  const wantPromote = action === 'promote' && gd.notifPromote === true
  const wantDemote = action === 'demote' && gd.notifDemote === true
  if (!wantWelcome && !wantBye && !wantPromote && !wantDemote) return

  let meta = null
  try { meta = await sock.groupMetadata(groupJid) } catch {}
  const send = await senders()

  for (const p of participants) {
    const jid = pickJid(p)
    if (!jid || isBot(sock, jid)) continue
    if (isDup(`${groupJid}|${userOf(jid)}|${action}`)) continue
    try {
      if (wantWelcome) {
        if (send.welcome) await send.welcome(sock, groupJid, jid, meta)
        else await sock.sendMessage(groupJid, { text: `Halo @${userOf(jid)}, selamat datang di *${meta?.subject || 'grup'}*! ◈`, mentions: [jid] })
      } else if (wantBye) {
        if (send.goodbye) await send.goodbye(sock, groupJid, jid, meta)
        else await sock.sendMessage(groupJid, { text: `Selamat tinggal @${userOf(jid)} ◈`, mentions: [jid] })
      } else if (wantPromote || wantDemote) {
        await notifyRole(sock, groupJid, jid, author, action)
      }
    } catch (err) {
      try { require('./errorlog.js').log(`groupevents ${action}`, err, { Chat: groupJid }) } catch {}
    }
  }
}

module.exports = { onParticipants, pickJid }
