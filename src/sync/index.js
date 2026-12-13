// Merangkai penyimpanan localStorage + klien Supabase menjadi satu mesin sync.
// Variabel VITE_* ikut ter-bundle ke browser. Itu AMAN untuk anon key (RLS yang
// melindungi data) — JANGAN PERNAH taruh service_role key di sini.
import { createClient } from '@supabase/supabase-js'
import * as storage from '../storage/transactions.js'
import { createSyncEngine } from './engine.js'
import { makeSender } from './sender.js'

const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

export const syncConfigured = Boolean(URL && KEY)

// Tanpa timeout, koneksi setengah-mati bisa menggantung selamanya.
function timeoutFetch(input, init = {}) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 15000)
  if (init.signal) init.signal.addEventListener('abort', () => ctrl.abort())
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() =>
    clearTimeout(timer),
  )
}

const client = syncConfigured
  ? createClient(URL, KEY, {
      // Tidak ada login pengguna: tidak perlu menyimpan/menyegarkan sesi.
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: timeoutFetch },
    })
  : null

export const syncEngine = createSyncEngine({
  storage,
  send: client ? makeSender(client) : null,
})
