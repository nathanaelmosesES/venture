// Mengirim transaksi ke Supabase dan MENGKLASIFIKASI hasilnya. Dipakai bersama
// oleh web dan mobile (file ini identik di kedua proyek).
//
// kind:
//   'ok'        - semua baris tersimpan di server
//   'duplicate' - ada baris yang sudah ada di server (id sama). Satu duplikat
//                 menggagalkan seluruh batch, jadi pemanggil harus kirim per-baris.
//   'reject'    - server MENOLAK isi baris (validasi/constraint). Mengulang tidak
//                 akan pernah berhasil, jadi baris ditandai 'rejected'.
//   'retry'     - masalah sementara (offline, timeout, 5xx, 429, 401/403).
//                 Bukan salah baris; coba lagi nanti.
export const TABLE = 'transactions'

export function toRow(tx, deviceId) {
  return {
    id: tx.id,
    device_id: deviceId,
    created_at: tx.createdAt,
    preset: tx.preset,
    levels: tx.levels,
    items: tx.items,
    total: tx.total,
  }
}

export function classify(res) {
  const { error, status } = res
  if (!error) return { kind: 'ok' }
  const message = error.message || `HTTP ${status}`
  if (error.code === '23505') return { kind: 'duplicate', message }
  // status 0 = request gagal sebelum ada balasan (offline/timeout/DNS).
  if (!status || status >= 500 || status === 408 || status === 429) {
    return { kind: 'retry', message }
  }
  // 401/403 = key/RLS/konfigurasi salah. Itu bukan salah transaksinya, jadi
  // jangan dibuang — tahan dan coba lagi sampai konfigurasi diperbaiki.
  if (status === 401 || status === 403) return { kind: 'retry', message }
  return { kind: 'reject', message }
}

export function makeSender(client) {
  return async function send(rows, deviceId) {
    try {
      const res = await client
        .from(TABLE)
        .insert(rows.map((r) => toRow(r, deviceId)))
      return classify(res)
    } catch (e) {
      return { kind: 'retry', message: String(e?.message || e) }
    }
  }
}
