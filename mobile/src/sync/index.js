// Merangkai penyimpanan SQLite + klien Supabase menjadi satu mesin sync.
// Variabel EXPO_PUBLIC_* ikut ter-bundle ke dalam APK. Itu AMAN untuk anon key
// (RLS yang melindungi data) — JANGAN PERNAH taruh service_role key di sini.
import 'react-native-url-polyfill/auto'
import { createClient } from '@supabase/supabase-js'
import * as storage from '../storage/transactions'
import { createSyncEngine } from './engine'
import { makeSender } from './sender'

// Harus ditulis persis begini (statis) agar Expo bisa meng-inline nilainya.
const URL = process.env.EXPO_PUBLIC_SUPABASE_URL
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY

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
