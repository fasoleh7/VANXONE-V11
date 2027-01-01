// audio/soundpack — kumpulan sound meme & musik sad (porting dari V16: sound1-250, sad1-55).
// .sound <1-250>   .sad <1-55>   .soundlist
'use strict'
const SRC = 'https://raw.githubusercontent.com/Leoo7z/Music/main'
const MAX = { sound: 250, sad: 55 }

module.exports = {
  name: 'sound', command: ['sound', 'sad', 'soundlist'], category: 'audio',
  desc: 'Sound meme (1-250) & musik sad (1-55) dikirim sebagai audio', usage: '.sound <nomor> | .sad <nomor>',
  async run({ sock, msg, from, args, command, prefix, reply }) {
    if (command === 'soundlist') return reply(`*Sound Pack*\n• ${prefix}sound <1-${MAX.sound}>\n• ${prefix}sad <1-${MAX.sad}>\n\nContoh: ${prefix}sound 12`)
    const kind = command === 'sad' ? 'sad' : 'sound'
    const n = parseInt(args[0], 10)
    if (!n || n < 1 || n > MAX[kind]) return reply(`Pakai nomor 1-${MAX[kind]}. Contoh: ${prefix}${kind} 12`)
    const url = kind === 'sad' ? `${SRC}/sad-music/sad${n}.mp3` : `${SRC}/sound${n}.mp3`
    try {
      const head = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10000) })
      if (!head.ok) return reply(`Sound ${kind} ${n} tidak ditemukan di server (${head.status}).`)
      await sock.sendMessage(from, { audio: { url }, mimetype: 'audio/mpeg' }, { quoted: msg })
    } catch (err) {
      return reply('Gagal mengambil sound: ' + err.message)
    }
    return null
  }
}
