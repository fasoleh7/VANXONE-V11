// Konfigurasi modul playcall: dibaca dari settings.js (global.callConfig) / env — tanpa .env wajib.
const CALL = (typeof global !== 'undefined' && global.callConfig) || {}
const base = {
  callNumber: process.env.CALL_NUMBER || '',
  callStopCode: '000000',
  AUTO_PAIR: '1',
  CALL_AUDIO_RATE: 16000,
  CALL_MAX_ACCOUNTS: 5,
  CALL_AUTH_DIR: './database/call/playcall',
  AUTH_DB: './database/call/state.sqlite',
  ACC_FILE: './database/call/accounts.json',
  SESSION_ID: 'call'
}
const merged = { ...base, ...CALL }
export const ENV = Object.fromEntries(Object.entries(merged).map(([k, v]) => [k, v == null || v === '' ? undefined : String(v)]))
export function readSetting(name) { return ENV[name] ?? '' }
