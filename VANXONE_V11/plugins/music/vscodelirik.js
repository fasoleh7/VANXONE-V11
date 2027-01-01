// music/vscodelirik — video lirik gaya VS Code (lirik sinkron + audio otomatis dari YouTube, potong bagian reff). Porting dari DINO MD.
// .vscodelirik <judul / link yt / link spotify> [--theme dark|onedark|dracula|tokyo] [--gaya baca|code|say|raw] [--mulai 00:43 --sampai 01:21]
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const { promisify } = require('util')
const run = promisify(execFile)

const MAX_SONG_SEC = 15 * 60
let busy = false
const clockStr = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const tmpPath = (ext) => path.join(os.tmpdir(), `vsc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`)
const usage = (p) => [
  '*Code Lyric Video*', '',
  `${p}vscodelirik blinding lights the weeknd`, `${p}vscodelirik https://youtu.be/xxxx`,
  '_Lirik sinkron + audio dicari otomatis, bagian reff dipilih sendiri (~40 detik)._', '',
  'Manual: `Judul |` lalu baris `[00:42.50] lirik` (audio: reply audio/VN atau tambah link YouTube).',
  'Opsi: `--theme dark|onedark|dracula|tokyo`  `--gaya baca|code|say|raw`  `--mulai 00:43 --sampai 01:21`'
].join('\n')

async function spotifyQuery(url) {
  try {
    const r = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(10000) })
    const t = String((await r.json())?.title || '').trim()
    if (t) return t
  } catch {}
  throw new Error('Gagal membaca link Spotify. Kirim judul lagunya atau link YouTube.')
}

module.exports = {
  name: 'vscodelirik', command: ['vscodelirik', 'vslirik', 'vscodelyrics', 'vscvid', 'lirikcode', 'codelirik'], category: 'music',
  desc: 'Video lirik gaya VS Code (lirik + audio otomatis, tema, potong lagu)', usage: '.vscodelirik <judul lagu / link youtube / link spotify>',
  async run({ sock, msg, from, args, prefix, reply }) {
    const quotedMsg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage
    const rawInput = args.join(' ').trim() || String(quotedMsg?.conversation || quotedMsg?.extendedTextMessage?.text || '').trim()
    if (!rawInput) return reply(usage(prefix))
    if (busy) return reply('Masih ada video lirik yang diproses. Tunggu sampai selesai ya.')

    const V = await import('../../lib/call/vscodevideo.mjs')
    const M = await import('../../lib/call/music.mjs')
    const P = await import('../../lib/call/voipplayer.mjs')
    const parsed = V.parseLyricsInput(rawInput)
    const files = []
    const tmp = (ext) => { const f = tmpPath(ext); files.push(f); return f }
    const ffmpeg = P.getFfmpegBin()
    const youtubeAudio = async (q) => {
      const track = await M.resolveTrack(q)
      if (!track) throw new Error('Lagu tidak ditemukan. Coba judul lain atau kirim link YouTube.')
      if (track.durationSec > MAX_SONG_SEC) throw new Error(`Durasi lagu ${clockStr(track.durationSec)} terlalu panjang (maks ${clockStr(MAX_SONG_SEC)}).`)
      const dl = await M.fetchMp3(track.url, { maxSec: MAX_SONG_SEC, bitrate: '192k' })
      return { mp3Path: dl.mp3Path, track, info: dl.info }
    }
    busy = true
    try {
      let audioPath = null, fullAudio = null, artist = parsed.artist || '', songTitle = parsed.title
      if (parsed.auto) {
        if (!parsed.query && !parsed.youtubeUrl && !parsed.spotifyUrl) return reply(usage(prefix))
        await reply('Sebentar, lagi memproses...')
        const query = parsed.youtubeUrl || (parsed.spotifyUrl ? await spotifyQuery(parsed.spotifyUrl) : parsed.query)
        const yt = await youtubeAudio(query)
        files.push(yt.mp3Path); fullAudio = yt.mp3Path
        const dur = yt.track.durationSec || yt.info?.durationSec || 0
        const title = yt.track.title && !/^YouTube \(/.test(yt.track.title) ? yt.track.title : yt.info?.title || yt.track.title
        const author = yt.track.author && yt.track.author !== 'YouTube' ? yt.track.author : yt.info?.author || ''
        const lyr = await M.getLyrics({ title, author, durationSec: dur }).catch(() => null)
        if (!lyr?.synced?.length) return reply(`Lirik sinkron untuk "${String(title).slice(0, 60)}" belum ada.\nPakai judul + nama artis yang lebih jelas, atau kirim lirik sendiri (\`${prefix}vscodelirik Judul |\` lalu baris \`[00:42.50] lirik\`).`)
        const win = V.pickWindow(lyr.synced, { from: parsed.mulaiGiven ? parsed.startOffset : null, to: parsed.endCut, maxSec: 42 })
        if (!win.lines.length) return reply('Tidak ada lirik pada rentang waktu itu.')
        parsed.lines = win.lines
        const last = parsed.lines[parsed.lines.length - 1]
        if (win.after !== null && win.after > last.time) last.endTime = Math.min(win.after, last.time + 8)
        Object.assign(parsed, { endMarkers: [], mulaiGiven: false, startOffset: 0, endCut: null })
        songTitle = (lyr.track || title).slice(0, 42); artist = (lyr.artist || author).slice(0, 42)
      } else {
        if (!parsed.lines.length || parsed.invalidLines.length > 0) return reply('Setiap baris lirik wajib ada timestamp, contoh:\n[00:00.00] Baris 1\n[00:04.00] Baris 2\natau cukup kirim judul lagu.')
        await reply('Sebentar, lagi memproses...')
        const qa = quotedMsg?.audioMessage || quotedMsg?.videoMessage
        if (qa) {
          const { downloadMediaMessage } = require('@whiskeysockets/baileys')
          const fake = { key: { remoteJid: from, id: msg.message.extendedTextMessage.contextInfo.stanzaId, participant: msg.message.extendedTextMessage.contextInfo.participant }, message: quotedMsg }
          const buf = await downloadMediaMessage(fake, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage })
          fullAudio = tmp(quotedMsg.videoMessage ? 'mp4' : 'ogg')
          await fs.promises.writeFile(fullAudio, buf)
        } else if (parsed.youtubeUrl || parsed.spotifyUrl) {
          const yt = await youtubeAudio(parsed.youtubeUrl || (await spotifyQuery(parsed.spotifyUrl)))
          files.push(yt.mp3Path); fullAudio = yt.mp3Path
          if (!artist && yt.track.author && yt.track.author !== 'YouTube') artist = yt.track.author.slice(0, 42)
        }
      }
      const hasAudio = !!fullAudio
      V.alignToCut(parsed, hasAudio)
      const { events, totalDuration } = V.buildTimeline(parsed, hasAudio)
      if (!events.length || totalDuration <= 0) return reply('Gagal menyusun timeline lirik.')
      if (totalDuration > V.MAX_DURATION_SEC) return reply(`Durasi ${totalDuration.toFixed(1)} detik, maksimal ${V.MAX_DURATION_SEC} detik.`)
      if (fullAudio) {
        if (parsed.startOffset > 0 || parsed.auto) {
          audioPath = tmp('mp3')
          const a = ['-y']; if (parsed.startOffset > 0) a.push('-ss', Number(parsed.startOffset).toFixed(3))
          a.push('-i', fullAudio, '-vn', '-t', totalDuration.toFixed(3), '-codec:a', 'libmp3lame', '-b:a', '192k', audioPath)
          await run(ffmpeg, a, { timeout: 120000 })
        } else audioPath = fullAudio
      }
      const out = tmp('mp4')
      await V.renderVideo({ events, title: parsed.auto ? songTitle : parsed.title, artist, theme: parsed.theme, gaya: parsed.gaya, totalDuration, audioPath, outputPath: out, ffmpegBin: ffmpeg })
      const caption = ['*Code Lyric Video*', `Judul : ${parsed.auto ? songTitle : parsed.title}`, ...(artist ? [`Artis : ${artist}`] : []), `Tema  : ${parsed.theme.name}`, `Durasi: ${totalDuration.toFixed(1)} detik${audioPath ? ' (audio aktif)' : ''}`].join('\n')
      await sock.sendMessage(from, { video: fs.readFileSync(out), caption, mimetype: 'video/mp4' }, { quoted: msg })
    } finally {
      busy = false
      for (const f of files) fs.promises.unlink(f).catch(() => {})
    }
  }
}
