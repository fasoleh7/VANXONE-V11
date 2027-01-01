// lib/adapter/owner.js — SATU sumber kebenaran status premium + grup "bypass mode self".
// Premium diakui kalau ID pengirim (atau salah satu aliasnya: nomor <-> @lid, lib/identity.js) ada di SALAH SATU daftar:
//   1) daftar utama (.addprem)   2) database engine (.setprem / .addpremall / .premiumshop) di database/vanxone/premium.json
//   3) premium berbatas hari (.premhari / .premtrial)  — jadi tidak ada lagi "sudah addprem tapi disuruh premium lagi".
'use strict'
const { createStore } = require("../store.js")
const { userOf } = require("../utils.js")
const identity = require("../identity.js")

const store = createStore('× - vanXone </>', { prem: [], bypass: [] })
const id = (j) => userOf(String(j).includes('@') ? j : `${String(j).replace(/\D/g, '')}@s.whatsapp.net`)

// daftar premium milik database engine (digit nomor); instance sama dipakai engine3/4/8
function engineList() {
  try {
    const d = require("../ext/src/lib/vanxone-database.js").getDatabase()
    const arr = d && (d.premium || (d.db && d.db.data && d.db.data.premium))
    return Array.isArray(arr) ? { arr, d } : null
  } catch { return null }
}
const norm = (x) => userOf(String(x || '').includes('@') ? x : `${String(x).replace(/\D/g, '')}@s.whatsapp.net`)

function timedLeft(u) {
  try { const e = require("../premx.js").st.data.exp[u]; return e ? e > Date.now() : false } catch { return false }
}

function isPremium(jid) {
  if (!jid) return false
  const al = identity.aliases(jid)
  if (al.some((a) => store.data.prem.includes(a))) return true
  const eng = engineList()
  if (eng && eng.arr.some((x) => al.includes(norm(x)))) return true
  return al.some(timedLeft)
}

function addPrem(jid) {
  const al = identity.aliases(id(jid))
  const fresh = !al.some((a) => store.data.prem.includes(a))
  for (const a of al) if (!store.data.prem.includes(a)) store.data.prem.push(a)
  const eng = engineList()
  if (eng) {
    const num = al.find((a) => /^\d{8,15}$/.test(a)) || al[0]
    if (!eng.arr.some((x) => al.includes(norm(x)))) { eng.arr.push(num); try { eng.d.save() } catch {} }
  }
  if (fresh) store.save()
  return fresh || !!eng
}
function delPrem(jid) {
  const al = identity.aliases(id(jid))
  const before = store.data.prem.length
  store.data.prem = store.data.prem.filter((x) => !al.includes(x))
  let removed = store.data.prem.length !== before
  const eng = engineList()
  if (eng) {
    const keep = eng.arr.filter((x) => !al.includes(norm(x)))
    if (keep.length !== eng.arr.length) { eng.arr.length = 0; eng.arr.push(...keep); removed = true; try { eng.d.save() } catch {} }
  }
  try { const ex = require("../premx.js"); for (const a of al) if (ex.st.data.exp[a]) { delete ex.st.data.exp[a]; ex.st.save(); removed = true } } catch {}
  if (removed) store.save()
  return removed
}
function listPrem() {
  const out = new Set(store.data.prem)
  const eng = engineList()
  if (eng) for (const x of eng.arr) out.add(norm(x))
  return [...out]
}

const isBypass = (gid) => store.data.bypass.includes(gid)
function setBypass(gid, on) {
  const has = isBypass(gid)
  if (on === has) return false
  if (on) store.data.bypass.push(gid)
  else store.data.bypass.splice(store.data.bypass.indexOf(gid), 1)
  store.save()
  return true
}

const listBypass = () => [...store.data.bypass]

global.__vxIsPremium = isPremium // dipakai modul ESM/engine yang tidak bisa require relatif (mis. rpg bridge)

module.exports = { listBypass, isPremium, addPrem, delPrem, listPrem, isBypass, setBypass }
