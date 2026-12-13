// Kirim ulang SATU transaksi dan tunggu hasilnya, supaya admin mendapat umpan balik
// jelas (berhasil / ditolak server / masih offline). Dipakai bersama oleh web dan mobile
// (file ini identik di kedua proyek).
//
// hasil: { kind: 'disabled' | 'missing' | 'synced' | 'rejected' | 'pending', error? }
//   disabled - sync belum dikonfigurasi (tidak ada URL/key Supabase)
//   missing  - transaksi sudah tidak ada (mis. baru dihapus)
//   synced   - tersimpan di server (atau sudah ada di server)
//   rejected - server menolak isinya (alasan di `error`)
//   pending  - belum terkirim (offline/timeout/dll); mesin sync akan mencoba lagi otomatis
export async function resyncTransaction(id, { storage, engine, timeoutMs = 20000 }) {
  if (!engine.getState().enabled) return { kind: 'disabled' }
  const found = await storage.requeueTransaction(id)
  if (!found) return { kind: 'missing' }

  await engine.kick() // menghitung ulang antrean lalu memulai pengiriman (tanpa menunggu)
  // Kalau mesin sedang mengirim di latar belakang, ia menjadwalkan putaran lanjutan
  // sesaat setelah selesai; beri kesempatan putaran itu berjalan (maks 3 putaran).
  for (let i = 0; i < 3; i++) {
    await waitIdle(engine, timeoutMs)
    await new Promise((r) => setTimeout(r, 30))
    if (!engine.getState().syncing) break
  }

  const tx = await storage.getTransaction(id)
  if (!tx) return { kind: 'missing' }
  return { kind: tx.status, error: tx.error || null }
}

// Menunggu sampai mesin sync selesai mengirim (atau timeout).
function waitIdle(engine, timeoutMs) {
  return new Promise((resolve) => {
    if (!engine.getState().syncing) return resolve()
    let timer = null
    let unsub = () => {}
    const done = () => {
      clearTimeout(timer)
      unsub()
      resolve()
    }
    timer = setTimeout(done, timeoutMs)
    unsub = engine.subscribe((s) => {
      if (!s.syncing) done()
    })
    return undefined
  })
}
