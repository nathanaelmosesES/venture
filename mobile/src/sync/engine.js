// Mesin sync write-behind. Dipakai bersama oleh web dan mobile (file ini
// identik di kedua proyek). Tombol "simpan" TIDAK pernah menunggu mesin ini:
// transaksi ditulis ke penyimpanan lokal dulu, mesin mengirim di belakang.
//
// storage: { listPending(limit), markSynced(ids), markRejected(id, msg), counts(), getDeviceId() }
// send:    async (rows, deviceId) => { kind: 'ok'|'duplicate'|'reject'|'retry', message? }
//          (null = sync belum dikonfigurasi; transaksi tetap aman di lokal)
export function createSyncEngine({
  storage,
  send,
  batchSize = 50,
  baseDelay = 5000,
  maxDelay = 5 * 60 * 1000,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  const enabled = typeof send === 'function'
  let state = { pending: 0, rejected: 0, syncing: false, lastError: null, enabled }
  let running = false
  let again = false // kick() datang saat sedang jalan -> ulangi setelah selesai
  let failures = 0
  let timer = null
  let stopped = false
  const listeners = new Set()

  const emit = (patch) => {
    state = { ...state, ...patch }
    listeners.forEach((l) => l(state))
  }

  async function refreshCounts() {
    try {
      const c = await storage.counts()
      emit({ pending: c.pending, rejected: c.rejected })
    } catch {
      /* penyimpanan bermasalah: biarkan angka lama */
    }
  }

  function schedule(ms) {
    if (stopped) return
    clearTimer(timer)
    timer = setTimer(run, ms)
  }

  async function run() {
    if (!enabled || stopped) return
    if (running) {
      again = true
      return
    }
    running = true
    clearTimer(timer)
    emit({ syncing: true })
    let retry = false
    let lastError = null

    try {
      const deviceId = await storage.getDeviceId()
      // Setiap putaran pasti memajukan antrean (synced/rejected) atau berhenti
      // karena retry, jadi tidak mungkin berputar tanpa akhir.
      for (;;) {
        const rows = await storage.listPending(batchSize)
        if (rows.length === 0) break

        const r = await send(rows, deviceId)
        if (r.kind === 'ok') {
          await storage.markSynced(rows.map((x) => x.id))
          continue
        }
        if (r.kind === 'retry') {
          retry = true
          lastError = r.message
          break
        }
        // 'duplicate' / 'reject': satu baris bermasalah menggagalkan seluruh
        // batch -> kirim per-baris supaya baris sehat tidak ikut tertahan.
        for (const row of rows) {
          const r1 = await send([row], deviceId)
          if (r1.kind === 'ok' || r1.kind === 'duplicate') {
            await storage.markSynced([row.id]) // duplicate = sudah ada di server
          } else if (r1.kind === 'reject') {
            await storage.markRejected(row.id, r1.message || 'ditolak server')
          } else {
            retry = true
            lastError = r1.message
            break
          }
        }
        if (retry) break
      }
    } catch (e) {
      retry = true
      lastError = String(e?.message || e)
    }

    running = false
    failures = retry ? failures + 1 : 0
    await refreshCounts()
    emit({ syncing: false, lastError: retry ? lastError : null })

    if (retry) {
      // backoff: 5s, 10s, 20s ... maksimal 5 menit
      schedule(Math.min(maxDelay, baseDelay * 2 ** Math.min(failures - 1, 10)))
    } else if (again) {
      again = false
      schedule(0)
    }
  }

  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    // Panggil saat app mulai: hitung antrean lama lalu coba kirim.
    async start() {
      stopped = false
      await refreshCounts()
      run()
    },
    stop() {
      stopped = true
      clearTimer(timer)
    },
    // Panggil setelah transaksi baru tersimpan / app kembali aktif.
    // Tidak menunggu hasil sync.
    async kick() {
      await refreshCounts()
      failures = 0
      run()
    },
    run,
  }
}
