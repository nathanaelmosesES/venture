// Penyimpanan transaksi lokal di web (localStorage). API-nya sama dengan versi
// mobile (SQLite) supaya mesin sync & layar tidak peduli di mana data disimpan,
// jadi semua fungsi bersifat async walau localStorage sebenarnya sinkron.
// Transaksi hanya DITAMBAH; status: 'pending' -> 'synced' | 'rejected'.
const KEY = 'yungopi.transactions.v1'
const DEVICE_KEY = 'yungopi.deviceId.v1'

// UUID v4 dibuat di perangkat. crypto.randomUUID hanya ada di konteks aman
// (https/localhost), sedangkan tablet bisa membuka lewat http://IP-LAN,
// jadi pakai getRandomValues sebagai cadangan.
function newId() {
  const c = globalThis.crypto
  if (c?.randomUUID) return c.randomUUID()
  const b = new Uint8Array(16)
  if (c?.getRandomValues) c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0'))
  return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-${h.slice(6, 8).join('')}-${h.slice(8, 10).join('')}-${h.slice(10).join('')}`
}

function readAll() {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

// Melempar error kalau gagal menulis (penyimpanan penuh/diblokir), supaya UI
// tidak pernah menampilkan "tersimpan" padahal tidak.
function writeAll(list) {
  localStorage.setItem(KEY, JSON.stringify(list))
}

export async function listTransactions() {
  return readAll()
}

// `data` = snapshot pesanan: { preset, levels, items, total }.
// Harga disalin ke transaksi (bukan dihitung ulang nanti) agar laporan lama
// tidak berubah kalau tarif diubah.
export async function addTransaction(data) {
  const tx = {
    id: newId(),
    createdAt: new Date().toISOString(),
    status: 'pending',
    syncedAt: null,
    error: null,
    ...data,
  }
  const list = readAll()
  list.push(tx)
  writeAll(list)
  return tx
}

// Terlama dulu, supaya urutan kirim = urutan transaksi.
export async function listPending(limit = 50) {
  return readAll()
    .filter((t) => t.status === 'pending')
    .slice(0, limit)
}

export async function markSynced(ids) {
  if (!ids.length) return
  const set = new Set(ids)
  const now = new Date().toISOString()
  writeAll(
    readAll().map((t) =>
      set.has(t.id) ? { ...t, status: 'synced', syncedAt: now, error: null } : t,
    ),
  )
}

export async function markRejected(id, message) {
  writeAll(
    readAll().map((t) =>
      t.id === id
        ? { ...t, status: 'rejected', error: String(message).slice(0, 500) }
        : t,
    ),
  )
}

export async function counts() {
  const out = { pending: 0, rejected: 0 }
  for (const t of readAll()) {
    if (t.status === 'pending') out.pending += 1
    else if (t.status === 'rejected') out.rejected += 1
  }
  return out
}

// ID perangkat: dibuat sekali, dipakai untuk membedakan perangkat di database.
export async function getDeviceId() {
  try {
    const existing = localStorage.getItem(DEVICE_KEY)
    if (existing) return existing
    const id = newId()
    localStorage.setItem(DEVICE_KEY, id)
    return id
  } catch {
    return 'web-tanpa-storage'
  }
}

// ---- Riwayat (layar "Riwayat Transaksi") ----
// Ringkasan semua transaksi: jumlah per status + total omzet (semua yang tercatat).
export async function getStats() {
  const out = { total: 0, synced: 0, pending: 0, rejected: 0, omzet: 0 }
  for (const t of readAll()) {
    out.total += 1
    out.omzet += Number(t.total) || 0
    if (t.status === 'synced' || t.status === 'pending' || t.status === 'rejected') {
      out[t.status] += 1
    }
  }
  return out
}

// Terbaru dulu. status: 'all' | 'pending' | 'synced' | 'rejected'.
export async function listRecent({ status = 'all', limit = 300 } = {}) {
  const all = readAll()
  const rows = status === 'all' ? all : all.filter((t) => t.status === status)
  return rows.slice(-limit).reverse()
}

// ---- Kelola per transaksi (Riwayat: Kirim ulang / Hapus) ----
export async function getTransaction(id) {
  return readAll().find((t) => t.id === id) || null
}

// Antre ulang: status kembali 'pending' (alasan penolakan & waktu sync dikosongkan)
// supaya mesin sync mengirimnya lagi. Aman untuk transaksi yang sudah 'synced':
// server menjawab duplikat -> dianggap sudah tersimpan.
export async function requeueTransaction(id) {
  let found = false
  writeAll(
    readAll().map((t) => {
      if (t.id !== id) return t
      found = true
      return { ...t, status: 'pending', syncedAt: null, error: null }
    }),
  )
  return found
}

// Hapus HANYA dari perangkat ini. Salinan di server (kalau sudah tersinkron) tidak ikut terhapus.
export async function deleteTransaction(id) {
  const list = readAll()
  const next = list.filter((t) => t.id !== id)
  if (next.length === list.length) return false
  writeAll(next)
  return true
}
