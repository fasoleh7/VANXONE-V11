// lib/a2uimenu.js — menu "A2UI Blocks" (gaya V11): kartu info bot / info user / catatan / daftar menu + tombol native flow
// (List Command, Information Bot, Channel, Group). Tombol "Source Code" digantikan tombol CHANNEL yang langsung membuka saluran.
// Bila Baileys terpasang tidak mengenal bloksWidget, otomatis jatuh ke menu tombol biasa (isi sama).
'use strict'
const crypto = require('crypto')
const moment = require('moment-timezone')

const SC = (t) => String(t).replace(/[a-z]/g, (c) => 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ'[c.charCodeAt(0) - 97])

function supportsBloks(proto) {
  try {
    const I = proto && proto.Message && proto.Message.InteractiveMessage
    if (!I) return false
    const o = I.fromObject({ bloksWidget: { uuid: 'x', data: '{}', type: 'im_a2ui', fallback: 'x' } })
    return !!(o && o.bloksWidget && o.bloksWidget.uuid === 'x')
  } catch { return false }
}

const kv = (rows) => rows.map(([k, v]) => `┃ ✧ ${SC(k)} : ${v}`).join('\n')
const box = (title, rows) => `╭┈┈┈┈⬡「 *${SC(title)}* 」\n${kv(rows)}\n╰┈┈┈┈┈┈┈┈┈┈┈┈⬡`

function buttons({ menu, usedPrefix }) {
  const cmdRows = [
    { header: 'MENU UTAMA', title: '◈ Semua fitur', description: 'Tampilkan seluruh perintah', id: `${usedPrefix}menu all` },
    ...Object.entries(menu).map(([cat, cmds]) => ({
      header: `MENU ${cat.toUpperCase()}`, title: `◈ ${cat}`, description: `${(cmds || []).length} perintah`, id: `${usedPrefix}menu ${cat}`
    }))
  ]
  const infoRows = [
    { header: 'OWNER', title: 'Kontak owner bot', description: '', id: `${usedPrefix}owner` },
    { header: 'PANDUAN', title: 'Tutorial pemakaian bot', description: '', id: `${usedPrefix}guide` },
    { header: 'STATUS', title: 'Ping & uptime', description: '', id: `${usedPrefix}ping` }
  ]
  const sel = (title, icon, sections) => ({ name: 'single_select', buttonParamsJson: JSON.stringify({ icon, title, sections, has_multiple_buttons: true }) })
  const url = (text, link) => ({ name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: text, url: link, merchant_url: link }) })
  const out = [
    sel('List Command', 'DOCUMENT', [{ title: 'LIST KATEGORI MENU', highlight_label: global.namaBot || 'vanXone', rows: cmdRows }]),
    sel('Information Bot', 'REVIEW', [{ title: 'INFORMASI BOT', highlight_label: 'Info', rows: infoRows }])
  ]
  if (global.saluran) out.push(url('Channel', global.saluran)) // pengganti tombol script
  if (global.wagc) out.push(url('Group Bot', global.wagc))
  return out
}

async function send({ sock, m, menu, usedPrefix, status, customText, isMainMenu }) {
  const baileys = require('@whiskeysockets/baileys')
  const { proto, generateWAMessageFromContent, prepareWAMessageMedia } = baileys
  if (!supportsBloks(proto)) throw new Error('bloksWidget tidak didukung oleh Baileys terpasang')

  const total = Object.values(menu).reduce((a, c) => a + (c ? c.length : 0), 0)
  const now = moment().tz('Asia/Jakarta')
  const name = m.pushName || 'User'
  const isSelf = (() => { try { return !require('../lib/data.js').isPublic?.() } catch { return false } })()
  const info = box('ɪɴꜰᴏ ʙᴏᴛ', [
    ['nama', global.namaBot || 'vanXone'], ['versi', `v${global.versi || '10'}`], ['fitur', total],
    ['kategori', Object.keys(menu).length], ['waktu', now.format('HH:mm [WIB]')]
  ])
  const user = box('ɪɴꜰᴏ ᴜꜱᴇʀ', [['nama', name], ['akses', status || 'user'], ['tanggal', now.format('DD MMM YYYY')]])
  const note = box('ᴄᴀᴛᴀᴛᴀɴ', [['Ⓟ', 'khusus premium'], ['Ⓐ', 'khusus admin'], ['Ⓞ', 'khusus owner']])

  const cards = isMainMenu ? [['card_info_bot', 'info_bot_text', info], ['card_info_user', 'info_user_text', user], ['card_catatan', 'catatan_text', note]] : []
  if (!isMainMenu && customText) cards.push(['card_menu', 'menu_text', String(customText).trim()])
  const components = [{ id: 'root', component: 'Column', children: cards.map((c) => c[0]) }]
  for (const [cid, tid, text] of cards) {
    components.push({ id: cid, component: 'Card', child: tid }, { id: tid, component: 'Text', text, variant: 'body' })
  }
  const fallback = cards.map((c) => c[2]).join('\n\n')

  let imgMsg = null
  try {
    const media = await global.getMenuMedia()
    const src = media && (media.image || media.video)
    if (src && media.image) {
      const prepared = await prepareWAMessageMedia({ image: src }, { upload: sock.waUploadToServer })
      imgMsg = prepared.imageMessage
    }
  } catch {}

  const widgetUuid = crypto.randomUUID()
  const interactiveMessage = {
    header: { hasMediaAttachment: !!imgMsg, ...(imgMsg ? { imageMessage: imgMsg } : {}) },
    nativeFlowMessage: {
      messageParamsJson: JSON.stringify({
        bottom_sheet: { in_thread_buttons_limit: 2, divider_indices: [1, 2, 3, 999], list_title: global.namaBot || 'vanXone', button_title: 'Menu' },
        tap_target_configuration: { title: '▸ Menu & Info ◂', description: 'Pilih Menu', canonical_url: global.saluran || '', domain: 'whatsapp.com', button_index: 0 }
      }),
      buttons: buttons({ menu, usedPrefix }),
      messageVersion: 1
    },
    bloksWidget: {
      uuid: widgetUuid,
      data: JSON.stringify({ version: 'v0.9', createSurface: { surfaceId: `starcore-widget=${widgetUuid}`, catalogId: 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json', components } }),
      type: 'im_a2ui',
      fallback
    }
  }
  const msg = generateWAMessageFromContent(m.chat, {
    messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2, messageSecret: crypto.randomBytes(32) },
    interactiveMessage
  }, { userJid: sock.user && sock.user.id, quoted: m })
  await sock.relayMessage(m.chat, msg.message, {
    messageId: msg.key.id,
    additionalNodes: [{ tag: 'biz', attrs: {}, content: [{ tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] }] }]
  })
  return msg
}

module.exports = { send, buttons, supportsBloks }
