// music/playcall — Play Call: putar lagu ke Voice Chat / call grup (engine: lib/call = zapo-js + @zapo-js/voip, audio opus jernih)
// .joincall  .playcall <judul/link>  .skipcall  .stopcall <kode>  .playlist  .durasi  .setvolume  .searchcall/.pickcall  .historycall
// .paircall (owner) = tautkan akun call SEKALI (kode pairing). Pairing otomatis juga dikirim ke chat bot saat pertama online.
'use strict'

const CALL_COMMANDS = ['playcall', 'joincall', 'durasi', 'skipcall', 'stopcall', 'playlist', 'libsync', 'setvolume', 'searchcall', 'pickcall', 'historycall', 'addlib', 'dellib', 'dailycall', 'menuplay']
const DESC = {
  playcall: 'Putar lagu YouTube ke Voice Chat / call grup', joincall: 'Bot masuk ke call grup yang sedang berjalan', durasi: 'Posisi & durasi lagu call',
  skipcall: 'Lewati lagu call', stopcall: 'Hentikan call & keluar (butuh kode)', playlist: 'Antrian lagu call', libsync: 'Sinkron playlist bawaan (owner)',
  setvolume: 'Atur volume call (admin)', searchcall: 'Cari lagu untuk call', pickcall: 'Pilih hasil pencarian call', historycall: 'Riwayat lagu call',
  addlib: 'Tambah playlist bawaan (owner)', dellib: 'Hapus playlist bawaan (owner)', dailycall: 'Playlist harian call (owner)', menuplay: 'Menu lengkap Play Call'
}
const OWNER_ONLY = new Set(['libsync', 'addlib', 'dellib', 'dailycall'])

const num = (j) => String(j || '').split('@')[0].split(':')[0]

async function isAdminOf(sock, from, sender) {
  try {
    const meta = await sock.groupMetadata(from)
    const id = require('../../lib/identity.js')
    const p = (meta.participants || []).find((x) => [x.id, x.jid, x.lid, x.phoneNumber].filter(Boolean).some((v) => id.same(v, sender)))
    return !!(p && p.admin)
  } catch { return false }
}

const ALIAS_TO = { pc: 'playcall', vcplay: 'playcall', pasangcall: 'paircall' }
const ALL = [...CALL_COMMANDS, 'paircall', ...Object.keys(ALIAS_TO)]

async function pairRun({ sock, args, reply }) {
  const { pairMain, callStatus } = await import('../../lib/call/server.mjs')
  try {
    await reply('Meminta kode pairing, tunggu sebentar...')
    const botNum = num(sock.user && sock.user.id)
    const target = String(args[0] || '').replace(/\D/g, '') || String(global.callConfig?.callNumber || '').replace(/\D/g, '') || botNum
    const code = await pairMain(target)
    if (!code) return reply('Akun call sudah terpasang dan online.')
    await reply(String(code))
    return reply(['*Kode Pairing Call*', `Kode: *${code}*`, 'WhatsApp > Perangkat tertaut > Tautkan perangkat > Tautkan dengan nomor telepon, lalu masukkan kode di atas.', 'Cukup sekali. Setelah tersambung: mulai call grup, kirim .joincall lalu .playcall <judul>.'].join('\n'))
  } catch (e) {
    const st = callStatus()
    return reply('Gagal membuat kode: ' + String((e && e.message) || e).slice(0, 200) + (st.missing ? '\nPaket call belum terpasang. Jalankan npm install lalu restart.' : ''))
  }
}

module.exports = {
  name: 'playcall', command: ALL, category: 'music',
  desc: 'Play Call: putar lagu ke Voice Chat / call grup (.joincall, .playcall, .skipcall, .stopcall, .playlist, .menuplay)',
  usage: '.playcall <judul / link yt>',
  async run(ctx) {
    const { sock, msg, from, sender, args, reply } = ctx
    let command = String(ctx.command || '').toLowerCase()
    command = ALIAS_TO[command] || command
    const isOwner = !!ctx.isOwner || !!msg.key.fromMe || require('../../lib/owners.js').isOwnerMsg(msg)
    if (command === 'paircall') return isOwner ? pairRun(ctx) : reply('Khusus owner.')
    if (OWNER_ONLY.has(command) && !isOwner) return reply('Khusus owner.')
    const isGroup = String(from).endsWith('@g.us')
    const isAdmin = isGroup ? (isOwner || (await isAdminOf(sock, from, sender))) : true
    const isPremium = isOwner || require('../../lib/adapter/owner.js').isPremium(sender)
    const m = { chat: from, raw: msg, isGroup, sender, text: args.join(' '), reply: (t) => reply(String(t)) }
    const { callCommand } = await import('../../lib/call/server.mjs')
    return callCommand({ m, sock, command, text: args.join(' '), isOwner, isAdmin, isPremium, send: (t) => reply(String(t)) })
  }
}
