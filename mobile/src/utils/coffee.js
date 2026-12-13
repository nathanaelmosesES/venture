import { INGREDIENTS, CUP_MAX_ML } from '../data/menu.js'

// Format Rupiah manual (hasil sama dengan Intl 'id-ID', tapi tidak bergantung
// pada dukungan Intl di engine Hermes/Android): "Rp 4.000", "-Rp 500".
export const rupiah = (n) => {
  const v = Math.round(n)
  const digits = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${v < 0 ? '-' : ''}Rp ${digits}`
}

// ---- Aturan harga ----
// Biaya dasar Rp 4.000 SELALU dikenakan (walau tidak ada bahan yang dipilih), ditambah:
// Air Rp 10 / ml · Espresso Rp 2.000 / 10ml · Susu Rp 60 / ml · Gula Rp 100 / ml
// (asumsi 1 ml ~ 1 g).
export const PRICING = {
  base: 4000,
  air: { rate: 10, per: 1 },
  espresso: { rate: 2000, per: 10 },
  susu: { rate: 60, per: 1 },
  gula: { rate: 100, per: 1 },
}

export const totalMl = (levels) =>
  INGREDIENTS.reduce((sum, i) => sum + levels[i.key], 0)

// Mengubah satu bahan ke `rawMl`: dibulatkan ke langkah (step) bar itu, dibatasi
// max bar, dan dibatasi sisa ruang agar total <= CUP_MAX_ML. Bahan LAIN tidak
// pernah diubah — kalau sudah mentok, slider ini saja yang berhenti.
export function setIngredient(levels, key, rawMl) {
  const ing = INGREDIENTS.find((i) => i.key === key)
  if (!ing) return levels
  const othersSum = totalMl(levels) - levels[key]
  const room = Math.max(0, CUP_MAX_ML - othersSum)

  let v = Math.round(rawMl / ing.step) * ing.step
  v = Math.max(0, Math.min(ing.max, v))
  v = Math.min(v, Math.floor(room / ing.step) * ing.step)

  return v === levels[key] ? levels : { ...levels, [key]: v }
}

const costOf = (key, ml) => (ml / PRICING[key].per) * PRICING[key].rate

// Rincian harga (buat ditampilkan ke pelanggan).
export function priceBreakdown(levels) {
  return [
    { key: 'base', label: 'Biaya dasar', detail: '', amount: PRICING.base },
    { key: 'air', label: 'Air', detail: `${levels.air} ml`, amount: costOf('air', levels.air) },
    { key: 'espresso', label: 'Espresso', detail: `${levels.espresso} ml`, amount: costOf('espresso', levels.espresso) },
    { key: 'susu', label: 'Susu', detail: `${levels.susu} ml`, amount: costOf('susu', levels.susu) },
    { key: 'gula', label: 'Gula', detail: `${levels.gula} g`, amount: costOf('gula', levels.gula) },
  ]
}

export function calcPrice(levels) {
  return priceBreakdown(levels).reduce((sum, i) => sum + i.amount, 0)
}

// Estimasi kafein kasar (mg): 0,6 mg per ml espresso (setara 180 mg / 300 ml versi lama).
export function estimateCaffeine(levels) {
  return Math.round(levels.espresso * 0.6)
}

// Kekuatan (0-100) = porsi espresso dari seluruh cairan (gula larut, tidak dihitung).
export function strengthOf(levels) {
  const liquid = levels.espresso + levels.susu + levels.air
  return liquid > 0 ? Math.round((levels.espresso / liquid) * 100) : 0
}

// Deskripsi rasa dinamis.
export function tasteNote(levels) {
  if (totalMl(levels) === 0) return 'racikan kosong'
  const notes = []
  if (levels.espresso >= 70) notes.push('super pekat')
  else if (levels.espresso >= 40) notes.push('body mantap')
  else if (levels.espresso > 0) notes.push('ringan')

  if (levels.susu >= 100) notes.push('creamy')

  if (levels.gula === 0) notes.push('tanpa gula')
  else if (levels.gula >= 24) notes.push('manis legit')
  else if (levels.gula >= 8) notes.push('manis pas')
  else notes.push('manis tipis')

  notes.push('sajian panas')
  return notes.join(' · ')
}
