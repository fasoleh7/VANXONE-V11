// group/teswelcome — pratinjau welcome & goodbye memakai pengirim ASLI (lib/groupevents.js), jadi yang tampil di sini = yang dilihat member
// .teswelcome [@user]   .tesgoodbye [@user]
const { getTargets } = require('../../lib/utils.js')
const modreg = require('../../lib/adapter/modreg.js')

async function preview(kind, c) {
  const { sock, from, msg, reply } = c
  const db = require('../../lib/ext/src/lib/vanxone-database.js').getDatabase()
  try { require('../../lib/adapter/e3.js').extend(sock) } catch {}
  const meta = await sock.groupMetadata(from)
  const target = getTargets(msg, c.args || [])[0] || msg.key.participant || msg.participant || c.sender
  const mod = await modreg.get('engine3', kind === 'welcome' ? 'group/welcome' : 'group/goodbye')
  const send = kind === 'welcome' ? mod.sendWelcomeMessage : mod.sendGoodbyeMessage
  if (typeof send !== 'function') return reply('✗ Modul pengirim tidak ditemukan.')
  const flag = kind === 'welcome' ? 'welcome' : 'goodbye'
  const g = db.getGroup(from) || {}
  const prev = { [flag]: g[flag], leave: g.leave }
  db.setGroup(from, { [flag]: true, ...(kind === 'goodbye' ? { leave: true } : {}) })
  try {
    await send(sock, from, target, meta)
  } finally {
    db.setGroup(from, prev)
  }
  if (!g[flag]) await reply(`_Pratinjau saja — ${kind} belum aktif di grup ini. Aktifkan dengan ${c.prefix}${kind} on_`)
  return null
}

module.exports = {
  name: 'teswelcome',
  command: ['teswelcome', 'testwelcome', 'teswc', 'cekwelcome', 'tesgoodbye', 'testgoodbye', 'tesgb', 'cekgoodbye'],
  category: 'group',
  desc: 'Pratinjau tampilan welcome / goodbye di grup ini',
  usage: '.teswelcome [@user] | .tesgoodbye [@user]',
  group: true,
  admin: true,
  run: async (c) => preview(/gb|goodbye/.test(c.command) ? 'goodbye' : 'welcome', c)
}
