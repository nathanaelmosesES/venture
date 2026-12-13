// Cari / filter / urutkan riwayat transaksi. Dipakai bersama oleh web dan mobile
// (file ini identik di kedua proyek). Fungsi murni, tanpa efek samping, supaya mudah diuji.
import { fmtDateTime, fmtStamp, STATUS_LABEL } from './format.js'

export const SORTS = [
  { key: 'newest', label: 'Terbaru' },
  { key: 'oldest', label: 'Terlama' },
  { key: 'highest', label: 'Total tertinggi' },
  { key: 'lowest', label: 'Total terendah' },
]

export const RANGES = [
  { key: 'all', label: 'Semua waktu' },
  { key: 'today', label: 'Hari ini' },
  { key: 'yesterday', label: 'Kemarin' },
  { key: '7d', label: '7 hari terakhir' },
  { key: '30d', label: '30 hari terakhir' },
]

export const DEFAULT_VIEW = { query: '', range: 'all', order: 'all', status: 'all', sort: 'newest' }

// Apakah ada filter/urutan yang bukan bawaan (untuk tombol "Atur ulang")?
export function isViewActive(v) {
  return (
    v.query.trim() !== '' ||
    v.range !== DEFAULT_VIEW.range ||
    v.order !== DEFAULT_VIEW.order ||
    v.status !== DEFAULT_VIEW.status ||
    v.sort !== DEFAULT_VIEW.sort
  )
}

const dots = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const timeOf = (iso) => {
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? 0 : t
}

// "Latte (custom)" -> "Latte"
export const baseName = (preset) => String(preset || '').replace(/\s*\(custom\)\s*$/i, '')
export const isCustom = (preset) => /\(custom\)\s*$/i.test(String(preset || ''))

// ---- Cari ----
// Semua kata (dipisah spasi) harus cocok di salah satu: nama pesanan, NAMA bahan yang
// dipakai (mis. "susu"), nominal (15000 / 15.000 / "rp 15.000"), tanggal & jam, status, atau
// alasan penolakan. ID hanya dicocokkan untuk kata >= 4 karakter (ID acak berisi banyak digit,
// kalau tidak dibatasi kata pendek seperti "10" akan cocok dengan hampir semuanya).
// Jumlah ml sengaja TIDAK ikut dicari: "100 ml" akan mengganggu pencarian tanggal "10 nov".
const INGREDIENT_NAMES = [
  ['espresso', 'espresso'],
  ['susu', 'susu'],
  ['gula', 'gula'],
  ['air', 'air'],
]

function haystack(t) {
  const lv = t.levels || {}
  return [
    t.preset,
    INGREDIENT_NAMES.filter(([k]) => lv[k] > 0)
      .map(([, n]) => n)
      .join(' '),
    String(t.total),
    dots(t.total),
    fmtDateTime(t.createdAt),
    fmtStamp(t.createdAt),
    STATUS_LABEL[t.status] || t.status,
    t.error || '',
  ]
    .join(' \n ')
    .toLowerCase()
}

export function matchesQuery(t, query) {
  const tokens = String(query || '')
    .toLowerCase()
    .split(/\s+/)
    .map((x) => x.replace(/^rp\.?/, '')) // "rp15.000" / "rp." -> "15.000"
    .filter(Boolean)
  if (tokens.length === 0) return true
  const h = haystack(t)
  const id = String(t.id || '').toLowerCase()
  return tokens.every((tok) => h.includes(tok) || (tok.length >= 4 && id.includes(tok)))
}

// ---- Rentang waktu (jam lokal perangkat) ----
export function inRange(t, range, now = new Date()) {
  if (range === 'all') return true
  const ts = timeOf(t.createdAt)
  if (!ts) return false
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()
  const day = (offset) => new Date(y, m, d + offset).getTime()
  switch (range) {
    case 'today':
      return ts >= day(0) && ts < day(1)
    case 'yesterday':
      return ts >= day(-1) && ts < day(0)
    case '7d':
      return ts >= day(-6) && ts < day(1)
    case '30d':
      return ts >= day(-29) && ts < day(1)
    default:
      return true
  }
}

// ---- Jenis pesanan ----
// key: 'all' | nama dasar (mis. "Americano") | '__custom' (semua yang diubah manual)
function matchesOrder(t, order) {
  if (order === 'all') return true
  if (order === '__custom') return isCustom(t.preset)
  return baseName(t.preset) === order
}

export function orderOptions(list) {
  const count = new Map()
  let custom = 0
  for (const t of list) {
    const n = baseName(t.preset) || '-'
    count.set(n, (count.get(n) || 0) + 1)
    if (isCustom(t.preset)) custom += 1
  }
  const opts = [{ key: 'all', label: 'Semua jenis' }]
  ;[...count.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .forEach(([n]) => opts.push({ key: n, label: n }))
  if (custom > 0) opts.push({ key: '__custom', label: 'Hanya custom' })
  return opts
}

// ---- Urutkan ----
// `list` diasumsikan kronologis (lama -> baru) seperti keluaran listTransactions().
function sortRows(rows, sort) {
  const dec = rows.map((t, i) => ({ t, i, ts: timeOf(t.createdAt), total: Number(t.total) || 0 }))
  const newest = (a, b) => b.ts - a.ts || b.i - a.i
  const cmp = {
    newest,
    oldest: (a, b) => a.ts - b.ts || a.i - b.i,
    highest: (a, b) => b.total - a.total || newest(a, b),
    lowest: (a, b) => a.total - b.total || newest(a, b),
  }[sort] || newest
  return dec.sort(cmp).map((x) => x.t)
}

// Hasil akhir. `facets` = hitungan per status SETELAH cari/waktu/jenis tetapi SEBELUM
// filter status, sehingga chip status selalu menunjukkan isi yang akan muncul bila dipilih.
export function applyView(list, view, now = new Date()) {
  const base = list.filter(
    (t) => matchesQuery(t, view.query) && inRange(t, view.range, now) && matchesOrder(t, view.order),
  )
  const facets = { total: base.length, pending: 0, synced: 0, rejected: 0 }
  for (const t of base) {
    if (t.status === 'pending' || t.status === 'synced' || t.status === 'rejected') {
      facets[t.status] += 1
    }
  }
  const filtered = view.status === 'all' ? base : base.filter((t) => t.status === view.status)
  const rows = sortRows(filtered, view.sort)
  const omzet = rows.reduce((s, t) => s + (Number(t.total) || 0), 0)
  return { rows, facets, omzet }
}
