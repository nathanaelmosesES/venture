// Bahan yang bisa diracik (4 bar). Nilai = ml langsung (bukan persen).
// Tiap bar punya `max` ml dan `step` ml = max / 10, jadi slider snap ke 10 langkah
// (10%, 20% ... 100% dari kapasitas bar itu sendiri).
export const INGREDIENTS = [
  { key: 'espresso', label: 'Espresso', icon: 'coffee', fill: '#4a2f1c', hint: 'Shot espresso', max: 100, step: 10 },
  { key: 'susu', label: 'Susu', icon: 'milk', fill: '#d9bf95', hint: 'Steamed milk', max: 200, step: 20 },
  { key: 'gula', label: 'Gula', icon: 'sugar', fill: '#cf9440', hint: 'Kemanisan', max: 40, step: 4 },
  { key: 'air', label: 'Air', icon: 'water', fill: '#6fb0d6', hint: 'Air panas', max: 200, step: 20 },
]

// Total semua bahan tidak boleh melebihi 200 ml.
export const CUP_MAX_ML = 200

// Template resep (dalam ml).
export const PRESETS = [
  {
    id: 'americano',
    name: 'Americano',
    tagline: 'Espresso ketemu air panas',
    icon: 'americano',
    levels: { espresso: 50, susu: 0, gula: 0, air: 100 },
  },
  {
    id: 'latte',
    name: 'Latte',
    tagline: 'Lembut, creamy, penuh susu',
    icon: 'latte',
    levels: { espresso: 50, susu: 100, gula: 0, air: 0 },
  },
]
