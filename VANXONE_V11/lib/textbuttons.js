// =====================================================================
//  lib/textbuttons.js — mode TEXT = FULL BUTTON
//  Di `.uimode text`, setiap balasan teks dari sebuah perintah otomatis dikirim sebagai pesan tombol
//  (Menu • Ulangi • Bantuan • Channel). Mode rich tidak disentuh (kartu rich punya tombolnya sendiri).
//  Aman: kalau kirim tombol gagal → otomatis jatuh ke teks biasa. Matikan: global.uiTextButtons = false
// =====================================================================
'use strict'

const SKIP_JID = /@(newsletter|broadcast)$|^status@/

function enabled() {
  if (global.uiTextButtons === false) return false
  try { return require('./uimode').get() === 'text' } catch { return false }
}

function build(meta, text) {
  const { btn } = require('./interactive')
  const prefix = global.prefix || '.'
  const cmd = String(meta.command || '')
  const out = []
  const looksUsage = /^\s*(usage|cara pakai|contoh|format)\b/i.test(text) || /\bcontoh\s*:/i.test(text)
  if (cmd && !['menu', 'cmd', 'help', 'allmenu'].includes(cmd)) {
    out.push(btn.reply(looksUsage ? 'Bantuan perintah' : 'Ulangi', looksUsage ? `${prefix}cmd ${cmd}` : (meta.body && String(meta.body).trim()) || `${prefix}${cmd}`))
  }
  out.push(btn.reply('Menu utama', `${prefix}menu`))
  if (global.saluran) out.push(btn.url('Channel', global.saluran))
  return out
}

function install(sock) {
  if (sock.__textButtons) return
  sock.__textButtons = true
  const orig = sock.sendMessage.bind(sock)
  sock.sendMessage = async (jid, content, options) => {
    try {
      if (
        enabled() && content && typeof content.text === 'string' && content.text.trim() &&
        content.text.length <= 3500 && typeof jid === 'string' && !SKIP_JID.test(jid) &&
        Object.keys(content).every((k) => ['text', 'mentions', 'contextInfo'].includes(k))
      ) {
        const meta = require('./richui').current()
        if (meta && meta.command && !meta.plain) {
          const buttons = build(meta, content.text)
          const body = { ...content, footer: global.namaBot || global.botname || '', buttons }
          try { return await orig(jid, body, options) } catch (err) { console.log('[TEXTBTN] tombol gagal, kirim teks biasa:', err.message) }
        }
      }
    } catch (err) { console.log('[TEXTBTN]', err.message) }
    return orig(jid, content, options)
  }
}

module.exports = { install, build, enabled }
