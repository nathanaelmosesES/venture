# ☕ Yu Ngopi

Aplikasi pemesanan kopi (frontend-only, React + Vite) untuk toko kopi lokal.
Pelanggan bisa **meracik takaran** kopi, susu, gula, air, dan es sendiri, atau
memakai **preset resep** (Espresso, Americano, Latte, Cappuccino, Kopi Susu
Gula Aren, Mocha).

## Fitur
- 🎚️ Slider kustom kadar **Kopi · Susu · Gula · Air · Es** (0–100%)
- 📋 Preset resep siap pakai — klik lalu bebas diubah lagi
- 🥤 Preview gelas visual yang berubah sesuai racikan + estimasi kafein & harga
- 📏 Pilihan ukuran gelas (S/M/L) yang memengaruhi harga
- 🧺 Keranjang, catatan barista, dan total harga (format Rupiah)

## Menjalankan
```bash
npm install
npm run dev      # buka http://localhost:5173
```

## Build produksi
```bash
npm run build    # hasil di folder dist/
npm run preview  # cek hasil build
```

## Struktur
```
src/
├─ data/menu.js          # bahan, ukuran, & preset resep (ubah harga/menu di sini)
├─ utils/coffee.js       # hitung harga, kafein, catatan rasa, format Rupiah
├─ components/
│  ├─ CupPreview.jsx     # visual gelas
│  └─ LevelSlider.jsx    # slider bahan
├─ App.jsx               # halaman utama + keranjang
└─ index.css             # tema warna hangat
```

## Menyesuaikan menu
Semua menu & harga ada di `src/data/menu.js`. Tambah preset baru cukup tambahkan
objek di array `PRESETS`. Harga & rumus kafein bisa diatur di `src/utils/coffee.js`.

> Catatan: ini demo frontend — belum ada backend/pembayaran. Tombol "Pesan
> Sekarang" hanya mengosongkan keranjang.
