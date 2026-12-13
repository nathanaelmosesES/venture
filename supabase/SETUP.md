# Setup Supabase untuk Yu Ngopi

Transaksi disimpan lokal dulu (web: localStorage, mobile: SQLite), lalu dikirim ke
Supabase di belakang layar. Tanpa langkah di bawah, app tetap jalan penuh dan
transaksi aman di perangkat (indikator menampilkan "Sync belum diatur").

## 1. Buat tabel (sekali saja)
1. Buat project di https://supabase.com (gratis cukup).
2. Dashboard → **SQL Editor** → New query.
3. Tempel isi `supabase/migrations/20261120000000_transactions.sql` → **Run**.
4. Lalu tempel isi `supabase/migrations/20261121000000_update_pricing.sql` → **Run** (air Rp 10/ml, susu Rp 60/ml).
5. Lalu tempel isi `supabase/migrations/20261121120000_base_price.sql` → **Run** (biaya dasar Rp 4.000 selalu berlaku). Jalankan semua file di folder itu **berurutan** sesuai nama.

Yang dibuat: tabel `transactions`, trigger yang **menghitung ulang harga di server**
dan menolak data tidak wajar, serta RLS **insert-only** (perangkat hanya bisa
menambah baris; tidak bisa membaca/mengubah/menghapus).

## 2. Isi kunci di app
Dashboard → **Project Settings → API**: salin **Project URL** dan **anon / publishable key**.

- **Web:** salin `.env.example` → `.env` di root, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`, restart `npm run dev`.
- **Mobile (dev):** salin `mobile/.env.example` → `mobile/.env`, isi `EXPO_PUBLIC_SUPABASE_URL` dan `EXPO_PUBLIC_SUPABASE_ANON_KEY`, restart `npx expo start`.
- **Mobile (APK via EAS):** `.env` tidak ikut ter-upload karena di-gitignore. Taruh nilainya di `mobile/eas.json`:
  ```json
  "build": { "apk": { "android": { "buildType": "apk" },
    "env": { "EXPO_PUBLIC_SUPABASE_URL": "https://xxxx.supabase.co",
             "EXPO_PUBLIC_SUPABASE_ANON_KEY": "eyJ..." } } }
  ```
  lalu build ulang: `npx eas-cli@latest build --platform android --profile apk`.

> Hanya **anon key**. JANGAN pernah memakai `service_role` key di app/web/APK.

## 3. Membaca laporan
App tidak bisa membaca tabel (sengaja). Lihat data di Dashboard → **Table Editor**
→ `transactions`, atau lewat SQL Editor, mis. omzet per hari:

```sql
select date_trunc('day', created_at at time zone 'Asia/Jakarta') as hari,
       count(*) as jumlah, sum(total) as omzet
from public.transactions
group by 1 order by 1 desc;
```

## Kalau tarif atau menu berubah
Fungsi `validate_transaction()` meniru aturan harga dan batas bahan di
`src/data/menu.js` + `src/utils/coffee.js` (dan salinannya di `mobile/src`).
Ubah fungsi itu juga (buat file migrasi baru berisi `create or replace function ...` lalu jalankan; contoh: `20261121000000_update_pricing.sql`), kalau
tidak transaksi dengan tarif baru akan **ditolak** server dan muncul di indikator
sebagai "ditolak server".

## Cara kerja singkat
- Tombol "Ya, simpan" hanya menunggu penulisan lokal; tidak pernah menunggu internet.
- Pengirim mencoba lagi otomatis (5 dtk, 10 dtk, 20 dtk … maks 5 menit), juga saat
  app dibuka/aktif lagi dan saat internet kembali (web).
- `id` transaksi (UUID) dibuat di perangkat, jadi pengiriman ulang tidak membuat data ganda.
- Transaksi yang ditolak server tidak menyumbat antrean; ditandai `rejected`
  dengan alasannya dan angkanya muncul di indikator.
