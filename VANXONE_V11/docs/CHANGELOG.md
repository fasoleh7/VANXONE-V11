# VANXONE V11 — ringkasan update

## Diperbaiki
- **addprem / addowner**: nomor ↔ LID dipetakan dua arah (`lib/identity.js`), sumber premium disatukan (store utama + DB engine + premium berwaktu). Yang sudah di-addprem tidak diminta lagi.
- **welcome / goodbye / setwelcome / setgoodbye / promote-demote**: satu pengirim aktif (`lib/groupevents.js`), satu DB, mapping command dibenahi (`setwelcome`, `setgoodbye`/`setbye`), `.teswelcome` / `.tesgoodbye` untuk pratinjau.
- **Command dobel**: 135 command dobel dibuang lewat `lib/dedupe.json` (+ peringatan di console jika muncul dobel baru).
- Dihapus: `joinreact`, `leavereact`, welcome-x, tesgoodbye lama.
- Dependency: `lowdb`, `tar` dibuang (tidak terpakai).

## Baru
- **Play Call** (engine DINO: zapo-js + @zapo-js/voip, audio opus jernih 16k): `.joincall .playcall .skipcall .stopcall .playlist .durasi .setvolume .searchcall .pickcall .historycall .menuplay .paircall`. Akun call = perangkat tertaut kedua dari nomor bot yang sama; kode pairing dikirim otomatis ke chat bot (sekali saja).
- **Menu A2UI Block + tombol menu utama** (tombol script diganti **Channel**): `.setmenu 8` (jadi bawaan).
- **Tema rich dark elegan "Noir Royale"** (bawaan): `.tema rich noirroyale`.
- **Mode text = full button**: balasan fitur otomatis dapat tombol Menu / Ulangi / Channel (`lib/textbuttons.js`; matikan: `global.uiTextButtons = false`).
- `.vscodelirik` (video lirik gaya VS Code, dari DINO), `.sound` / `.sad` (pack audio dari V16), alias `.ht`.

## Setelah update
1. `npm install` (zapo-js, @zapo-js/* masuk optionalDependencies; Node 22.13+ ideal untuk sqlite bawaan, selain itu pakai better-sqlite3).
2. Ganti `global.callConfig.callStopCode` di `settings.js`.
3. Kalau sudah punya `database/ztmenu.json`, jalankan `.setmenu 8` sekali.
4. Cek fitur rusak dari data pemakaian nyata: `.fiturrusak`.

## Auto join
Daftar saluran auto join diganti total (5 saluran) di lib/autojoin.js; hash penjaga lib/integrity.js sudah diperbarui. Kalau daftar diubah lagi: `node lib/integrity.js --update`.
