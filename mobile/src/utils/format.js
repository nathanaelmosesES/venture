// Pemformat tampilan riwayat transaksi. Dipakai bersama oleh web dan mobile
// (file ini identik di kedua proyek). Tanpa Intl supaya sama di semua engine.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const pad = (n) => String(n).padStart(2, '0')

const toDate = (iso) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

// "21 Nov 2026"
export function fmtDate(iso) {
  const d = toDate(iso)
  return d ? `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : '-'
}

// "11:20"
export function fmtTime(iso) {
  const d = toDate(iso)
  return d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '-'
}

// "21 Nov 2026 · 11:20"
export function fmtDateTime(iso) {
  return `${fmtDate(iso)} · ${fmtTime(iso)}`
}

// "2026-11-21 11:20:05" (jam lokal perangkat; urut alfabet = urut waktu, enak di Excel)
export function fmtStamp(iso) {
  const d = toDate(iso)
  if (!d) return ''
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

export const STATUS_LABEL = {
  pending: 'Belum terkirim',
  synced: 'Tersinkron',
  rejected: 'Ditolak server',
}

const INGREDIENT_LABEL = { espresso: 'Espresso', susu: 'Susu', gula: 'Gula', air: 'Air' }

// "Espresso 50 ml · Air 100 ml" (bahan 0 ml tidak ditampilkan)
export function itemsSummary(levels) {
  if (!levels) return ''
  return Object.keys(INGREDIENT_LABEL)
    .filter((k) => levels[k] > 0)
    .map((k) => `${INGREDIENT_LABEL[k]} ${levels[k]} ml`)
    .join(' · ')
}
