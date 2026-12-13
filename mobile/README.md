# Yu Ngopi — versi Expo (iPad landscape)

Port React Native dari aplikasi web di folder induk. Logika harga/menu sama persis
(`src/data/menu.js`, `src/utils/coffee.js`); UI ditulis ulang dengan komponen RN.

## Menjalankan
```bash
npm install
npx expo start        # scan QR dengan Expo Go di iPad, atau tekan i untuk simulator iOS
```
Semua dependensi native yang dipakai (react-native-svg, expo-linear-gradient,
expo-font, safe-area-context) sudah termasuk di Expo Go.

## Build
```bash
npx eas-cli@latest build --platform ios       # atau android
```
Sebelum build, cek `bundleIdentifier` / `package` (`com.yungopi.app`) di `app.json`.

## Catatan
- Terkunci landscape (`orientation` + `ios.requireFullScreen`), tanpa scroll.
- Font Bricolage Grotesque 900 & Space Grotesk 800 tidak tersedia di Google Fonts,
  jadi dipetakan ke bobot 800 / 700.

## Update tanpa pasang ulang (EAS Update / OTA)
APK dibuild dengan channel `production` dan `runtimeVersion` = nomor versi app
(`expo.version` di app.json, kebijakan `appVersion`). Update OTA hanya diterima APK dengan
versi yang sama. (Kebijakan `fingerprint` sempat dicoba tapi build di EAS gagal karena
hasil hash lokal dan EAS berbeda.)

```bash
# 1) Build APK (sekali, atau setiap kali menambah/mengubah modul native)
npx eas-cli@latest build --platform android --profile apk

# 2) Setelah itu, perubahan JavaScript/gambar cukup dikirim sebagai update:
npx eas-cli@latest update --channel production --message "deskripsi singkat" --environment production
```
- Tablet memeriksa update saat app dibuka, saat kembali aktif, dan **tiap 2 menit**.
  Begitu update terunduh, muncul dialog **"Pembaruan tersedia — Nanti / Update
  sekarang"** (tidak muncul saat sedang konfirmasi pesanan; "Nanti" menunda 5 menit).
  Kalau tablet menganggur ≥ 90 detik tanpa dijawab, update dimuat ulang otomatis.
  Transaksi (SQLite) tidak terpengaruh. Tablet yang offline baru menerima update
  setelah internet kembali.
- Menambah/mengganti paket native (mis. `expo install` modul baru) = **naikkan `version`
  di app.json (mis. 1.0.0 -> 1.1.0) lalu build APK baru**. WAJIB: kalau lupa menaikkan
  versi, update OTA berisi kode yang butuh modul native baru akan dikirim ke APK lama
  dan membuat app crash. Perubahan JavaScript/gambar saja tidak perlu naik versi.
- Setelah update pertama, cek indikator di pojok kanan atas: kalau muncul
  "Sync belum diatur", berarti variabel `EXPO_PUBLIC_SUPABASE_*` tidak ikut ter-bundle
  pada update itu (set juga di EAS: `eas env:create`).
- Tidak aktif di Expo Go / mode dev (normal).

## Riwayat transaksi & ekspor Excel
Tombol kecil **Riwayat** di pojok kanan atas (titik oranye = ada yang belum terkirim, merah = ada yang ditolak server)
membuka daftar transaksi dengan status sync (Tersinkron / Belum terkirim / Ditolak) dan filter.
**Ekspor Excel** membuat file .xlsx (sheet Transaksi + Ringkasan, berisi SEMUA transaksi) lalu membuka share sheet
Android/iOS: simpan ke Drive/File, atau kirim lewat WhatsApp/email. (Di web: file langsung terunduh.)
Toast "Transaksi tersimpan" muncul 4 detik di kanan atas dan bisa ditutup dengan X.
Modul native baru (expo-file-system, expo-sharing) -> versi app dinaikkan ke 1.1.0; build APK baru diperlukan.

Menu Riwayat juga punya: **cari** (nama, bahan, nominal 15000/15.000/rp 15.000, tanggal, jam, status, alasan penolakan, ID), **urutkan** (terbaru/terlama/total tertinggi/terendah), **filter** (status, waktu: hari ini/kemarin/7/30 hari, jenis pesanan), tombol **Kirim ulang** per transaksi (menunggu hasil: berhasil / ditolak server + alasan / offline) dan **Hapus** (dengan konfirmasi; hanya menghapus di perangkat ini, salinan di Supabase tidak ikut terhapus). Ekspor Excel mengikuti hasil yang sedang tampil. Semua perubahan ini JavaScript saja -> cukup `eas update` untuk APK 1.1.0.
