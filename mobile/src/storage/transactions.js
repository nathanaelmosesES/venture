// Penyimpanan transaksi lokal di mobile (expo-sqlite). API-nya sama dengan versi
// web (localStorage) supaya mesin sync & layar tidak peduli di mana data disimpan.
// Transaksi hanya DITAMBAH; status: 'pending' -> 'synced' | 'rejected'.
import * as SQLite from 'expo-sqlite'
import * as Crypto from 'expo-crypto'

const DB_NAME = 'yungopi.db'
const SCHEMA_VERSION = 1

let dbPromise = null

async function init() {
  const db = await SQLite.openDatabaseAsync(DB_NAME)
  // WAL + synchronous FULL: kalau tablet mati mendadak (listrik/baterai),
  // transaksi yang sudah "tersimpan" tidak hilang.
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;')

  const row = await db.getFirstAsync('PRAGMA user_version')
  const version = row?.user_version ?? 0
  if (version < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS transactions (
          id         TEXT PRIMARY KEY NOT NULL,
          created_at TEXT NOT NULL,
          status     TEXT NOT NULL DEFAULT 'pending',
          synced_at  TEXT,
          error      TEXT,
          preset     TEXT NOT NULL,
          levels     TEXT NOT NULL,
          items      TEXT NOT NULL,
          total      INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_tx_status ON transactions (status);
        CREATE TABLE IF NOT EXISTS meta (
          key   TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `)
      await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`)
    })
  }
  return db
}

// Dibuka sekali; kalau gagal, percobaan berikutnya boleh mengulang.
function getDb() {
  if (!dbPromise) {
    dbPromise = init().catch((e) => {
      dbPromise = null
      throw e
    })
  }
  return dbPromise
}

const fromRow = (r) => ({
  id: r.id,
  createdAt: r.created_at,
  status: r.status,
  syncedAt: r.synced_at,
  error: r.error,
  preset: r.preset,
  levels: JSON.parse(r.levels),
  items: JSON.parse(r.items),
  total: r.total,
})

// `data` = snapshot pesanan: { preset, levels, items, total }. Melempar error
// kalau gagal menulis, supaya UI tidak pernah bilang "tersimpan" padahal tidak.
export async function addTransaction(data) {
  const db = await getDb()
  const tx = {
    id: Crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: 'pending',
    syncedAt: null,
    error: null,
    ...data,
  }
  await db.runAsync(
    `INSERT INTO transactions (id, created_at, status, preset, levels, items, total)
     VALUES (?, ?, 'pending', ?, ?, ?, ?)`,
    tx.id,
    tx.createdAt,
    tx.preset,
    JSON.stringify(tx.levels),
    JSON.stringify(tx.items),
    tx.total,
  )
  return tx
}

export async function listTransactions() {
  const db = await getDb()
  const rows = await db.getAllAsync('SELECT * FROM transactions ORDER BY rowid')
  return rows.map(fromRow)
}

// Terlama dulu, supaya urutan kirim = urutan transaksi.
export async function listPending(limit = 50) {
  const db = await getDb()
  const rows = await db.getAllAsync(
    `SELECT * FROM transactions WHERE status = 'pending' ORDER BY rowid LIMIT ?`,
    limit,
  )
  return rows.map(fromRow)
}

export async function markSynced(ids) {
  if (!ids.length) return
  const db = await getDb()
  const now = new Date().toISOString()
  const marks = ids.map(() => '?').join(',')
  await db.runAsync(
    `UPDATE transactions SET status = 'synced', synced_at = ?, error = NULL
     WHERE id IN (${marks})`,
    now,
    ...ids,
  )
}

export async function markRejected(id, message) {
  const db = await getDb()
  await db.runAsync(
    `UPDATE transactions SET status = 'rejected', error = ? WHERE id = ?`,
    String(message).slice(0, 500),
    id,
  )
}

export async function counts() {
  const db = await getDb()
  const rows = await db.getAllAsync(
    `SELECT status, COUNT(*) AS c FROM transactions
     WHERE status IN ('pending', 'rejected') GROUP BY status`,
  )
  const out = { pending: 0, rejected: 0 }
  rows.forEach((r) => (out[r.status] = r.c))
  return out
}

// ID perangkat: dibuat sekali, dipakai untuk membedakan tablet di database.
export async function getDeviceId() {
  const db = await getDb()
  const row = await db.getFirstAsync(`SELECT value FROM meta WHERE key = 'device_id'`)
  if (row) return row.value
  const id = Crypto.randomUUID()
  await db.runAsync(`INSERT OR IGNORE INTO meta (key, value) VALUES ('device_id', ?)`, id)
  const again = await db.getFirstAsync(`SELECT value FROM meta WHERE key = 'device_id'`)
  return again.value
}

// ---- Riwayat (layar "Riwayat Transaksi") ----
// Ringkasan semua transaksi: jumlah per status + total omzet (semua yang tercatat).
export async function getStats() {
  const db = await getDb()
  const rows = await db.getAllAsync(
    `SELECT status, COUNT(*) AS c, COALESCE(SUM(total), 0) AS s FROM transactions GROUP BY status`,
  )
  const out = { total: 0, synced: 0, pending: 0, rejected: 0, omzet: 0 }
  for (const r of rows) {
    out.total += r.c
    out.omzet += r.s
    if (r.status === 'synced' || r.status === 'pending' || r.status === 'rejected') {
      out[r.status] = r.c
    }
  }
  return out
}

const STATUSES = ['pending', 'synced', 'rejected']

// Terbaru dulu. status: 'all' | 'pending' | 'synced' | 'rejected'.
export async function listRecent({ status = 'all', limit = 300 } = {}) {
  const db = await getDb()
  const rows = STATUSES.includes(status)
    ? await db.getAllAsync(
        `SELECT * FROM transactions WHERE status = ? ORDER BY rowid DESC LIMIT ?`,
        status,
        limit,
      )
    : await db.getAllAsync(`SELECT * FROM transactions ORDER BY rowid DESC LIMIT ?`, limit)
  return rows.map(fromRow)
}

// ---- Kelola per transaksi (Riwayat: Kirim ulang / Hapus) ----
export async function getTransaction(id) {
  const db = await getDb()
  const row = await db.getFirstAsync(`SELECT * FROM transactions WHERE id = ?`, id)
  return row ? fromRow(row) : null
}

// Antre ulang: status kembali 'pending' (alasan penolakan & waktu sync dikosongkan)
// supaya mesin sync mengirimnya lagi. Aman untuk transaksi yang sudah 'synced':
// server menjawab duplikat -> dianggap sudah tersimpan.
export async function requeueTransaction(id) {
  const db = await getDb()
  const res = await db.runAsync(
    `UPDATE transactions SET status = 'pending', synced_at = NULL, error = NULL WHERE id = ?`,
    id,
  )
  return res.changes > 0
}

// Hapus HANYA dari perangkat ini. Salinan di server (kalau sudah tersinkron) tidak ikut terhapus.
export async function deleteTransaction(id) {
  const db = await getDb()
  const res = await db.runAsync(`DELETE FROM transactions WHERE id = ?`, id)
  return res.changes > 0
}
