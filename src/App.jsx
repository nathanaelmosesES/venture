import { useEffect, useMemo, useState } from 'react'
import { addTransaction } from './storage/transactions.js'
import { syncEngine, syncConfigured } from './sync/index.js'
import useSyncState from './hooks/useSyncState.js'
import History from './components/History.jsx'
import { INGREDIENTS, PRESETS, CUP_MAX_ML } from './data/menu.js'
import {
  calcPrice,
  estimateCaffeine,
  priceBreakdown,
  setIngredient,
  strengthOf,
  totalMl,
  rupiah,
} from './utils/coffee.js'
import CupPreview from './components/CupPreview.jsx'
import VerticalSlider from './components/VerticalSlider.jsx'
import Icon from './components/Icon.jsx'
import useCountUp from './hooks/useCountUp.js'

export default function App() {
  const [activePreset, setActivePreset] = useState(PRESETS[0]) // Americano
  const [levels, setLevels] = useState({ ...PRESETS[0].levels })

  const loadPreset = (preset) => {
    setActivePreset(preset)
    setLevels({ ...preset.levels })
  }
  // Menggeser satu bahan hanya mengubah bahan itu (snap per langkah, total <= 200 ml).
  // Bahan lain tidak pernah ikut berubah.
  const setLevel = (key, val) =>
    setLevels((prev) => setIngredient(prev, key, val))
  const resetRacikan = () => setLevels({ ...activePreset.levels })

  const unitPrice = useMemo(() => calcPrice(levels), [levels])
  const breakdown = useMemo(() => priceBreakdown(levels), [levels])
  const caffeine = useMemo(() => estimateCaffeine(levels), [levels])
  const total = totalMl(levels)
  const full = total >= CUP_MAX_ML
  const strength = strengthOf(levels)

  const isCustom = useMemo(
    () => INGREDIENTS.some((i) => levels[i.key] !== activePreset.levels[i.key]),
    [levels, activePreset],
  )

  // ---- Konfirmasi & simpan transaksi ----
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [toast, setToast] = useState(null) // { ok, text }
  const [payment, setPayment] = useState(null) // layar QRIS: { name, total, items }
  const [historyOpen, setHistoryOpen] = useState(false) // layar Riwayat Transaksi
  const orderName = isCustom ? `${activePreset.name} (custom)` : activePreset.name
  const canOrder = total > 0

  const sync = useSyncState()
  const [saving, setSaving] = useState(false)

  // Tulis ke penyimpanan lokal dulu; sync ke Supabase jalan di belakang dan TIDAK
  // ditunggu, jadi kasir tidak tertahan walau internet mati.
  const confirmOrder = async () => {
    if (saving) return
    setSaving(true)
    try {
      await addTransaction({
        preset: orderName,
        levels: { ...levels },
        items: breakdown.map(({ label, detail, amount }) => ({ label, detail, amount })),
        total: unitPrice,
      })
      // Snapshot pesanan untuk layar bayar (QRIS), terpisah dari racikan yang
      // masih bisa diubah. Hanya muncul kalau transaksi benar-benar tersimpan.
      setPayment({
        name: orderName,
        total: unitPrice,
        items: breakdown.map(({ key, label, detail, amount }) => ({ key, label, detail, amount })),
      })
      // Umpan balik: berhasil ditulis ke penyimpanan lokal (sync menyusul di belakang).
      setToast({ ok: true, text: `Transaksi tersimpan · ${rupiah(unitPrice)}` })
      syncEngine.kick()
    } catch {
      setToast({ ok: false, text: 'Gagal menyimpan transaksi. Penyimpanan penuh atau diblokir.' })
    } finally {
      setSaving(false)
      setConfirmOpen(false)
    }
  }

  // Mulai sync saat halaman dibuka; coba lagi saat internet kembali / tab aktif.
  useEffect(() => {
    syncEngine.start()
    const kick = () => syncEngine.kick()
    const onVisible = () => document.visibilityState === 'visible' && kick()
    window.addEventListener('online', kick)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', kick)
      document.removeEventListener('visibilitychange', onVisible)
      syncEngine.stop()
    }
  }, [])

  useEffect(() => {
    if (!confirmOpen) return
    const onKey = (e) => e.key === 'Escape' && setConfirmOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirmOpen])

  useEffect(() => {
    if (!payment) return
    const onKey = (e) => e.key === 'Escape' && setPayment(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [payment])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  const priceA = useCountUp(unitPrice)
  const caffA = useCountUp(caffeine)
  const strengthA = useCountUp(strength)

  return (
    <div className="kiosk">
      <header className="topbar">
        <div className="brand">
          <img src="/logo.png" alt="Yu Ngopi" className="brand-mark" />
          <h1 className="brand-name">Yu Ngopi</h1>
        </div>
        <div className="top-right">
          <SyncBadge sync={sync} />
          {/* Navigasi sengaja halus (ghost): untuk kasir, bukan pelanggan. */}
          <button
            type="button"
            className="hist-btn"
            onClick={() => setHistoryOpen(true)}
            aria-label="Riwayat transaksi"
          >
            <Icon name="list" size={18} />
            <span>Riwayat</span>
            {(sync.pending > 0 || sync.rejected > 0) && (
              <i className={`hist-dot ${sync.rejected > 0 ? 'hist-dot--bad' : ''}`} />
            )}
          </button>
          <button
            type="button"
            className="price-tag"
            disabled={!canOrder}
            onClick={() => setConfirmOpen(true)}
            aria-label={`Pesan, total ${rupiah(unitPrice)}`}
          >
            <Icon name="tag" size={18} />
            <span>{rupiah(priceA)}</span>
          </button>
        </div>
      </header>

      {/* Preset chips */}
      <div className="chips">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            className={`chip ${activePreset.id === p.id ? 'chip--on' : ''}`}
            onClick={() => loadPreset(p)}
          >
            <Icon name={p.icon} size={20} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>

      <div className="stage">
        {/* KIRI: preview + statistik animasi */}
        <section className="card card-preview">
          <CupPreview levels={levels} name={activePreset.name} />

          <div className="stats">
            <div className="stat">
              <div className="stat-top">
                <Icon name="tag" size={16} />
                <span className="stat-cap">Harga</span>
              </div>
              <span className="stat-num">{rupiah(priceA)}</span>
            </div>
            <div className="stat">
              <div className="stat-top">
                <Icon name="bolt" size={16} />
                <span className="stat-cap">Kafein</span>
              </div>
              <span className="stat-num">{Math.round(caffA)} mg</span>
            </div>
          </div>

          <div className="meter">
            <div className="meter-head">
              <span>Kekuatan</span>
              <span className="meter-pct">{Math.round(strengthA)}%</span>
            </div>
            <div className="meter-track">
              <div className="meter-fill" style={{ width: `${strengthA}%` }} />
            </div>
          </div>

          <ul className="breakdown">
            {breakdown.map((b) => (
              <li key={b.key}>
                <span className="bd-label">
                  {b.label}
                  <em>{b.detail}</em>
                </span>
                <span className="bd-amount">{rupiah(b.amount)}</span>
              </li>
            ))}
            <li className="bd-total">
              <span>Total</span>
              <span>{rupiah(unitPrice)}</span>
            </li>
          </ul>
        </section>

        {/* KANAN: slider vertical */}
        <section className="card card-mix">
          <div className="mix-head">
            <div>
              <h2 className="mix-title">Racik Takaran</h2>
              <p className="mix-sub">{activePreset.tagline}</p>
            </div>
            <div className="mix-side">
              {isCustom && (
                <button className="reset-btn" onClick={resetRacikan}>
                  <Icon name="reset" size={16} />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Progress total racikan (maks 200 ml) */}
          <div className={`cap ${full ? 'cap--full' : ''}`}>
            <div className="cap-head">
              <span>{full ? 'Gelas penuh' : 'Total racikan'}</span>
              <span className="cap-num">
                <b>{total}</b> / {CUP_MAX_ML} ml
              </span>
            </div>
            <div
              className="cap-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={CUP_MAX_ML}
              aria-valuenow={total}
              aria-label="Total racikan"
            >
              <div
                className="cap-fill"
                style={{ width: `${(total / CUP_MAX_ML) * 100}%` }}
              />
            </div>
          </div>

          <div className="mixer">
            {INGREDIENTS.map((ing) => (
              <VerticalSlider
                key={ing.key}
                ingredient={ing}
                value={levels[ing.key]}
                onChange={setLevel}
              />
            ))}
          </div>

          <p className="mix-foot">
            Geser tiap bahan per langkah. Total maksimal {CUP_MAX_ML} ml — kalau
            sudah penuh, bahan lain tidak ikut berubah.
          </p>
        </section>
      </div>

      {confirmOpen && (
        <div className="modal-back" onClick={() => setConfirmOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="confirm-title" className="modal-title">
              Simpan pesanan ini?
            </h2>
            <p className="modal-sub">{orderName}</p>
            <ul className="modal-list">
              {breakdown.map((b) => (
                <li key={b.key}>
                  <span>
                    {b.label} <em>{b.detail}</em>
                  </span>
                  <span>{rupiah(b.amount)}</span>
                </li>
              ))}
              <li className="modal-total">
                <span>Total</span>
                <span>{rupiah(unitPrice)}</span>
              </li>
            </ul>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setConfirmOpen(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={confirmOrder}
                disabled={saving}
                autoFocus
              >
                Ya, simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Layar bayar QRIS: dipegang kasir tapi dibaca pelanggan -> nominal SANGAT besar.
          QRIS ini statis (tanpa nominal), jadi pelanggan mengetik nominal sendiri. */}
      {payment && (
        <div className="pay" role="dialog" aria-modal="true" aria-labelledby="pay-title">
          <div className="pay-qr">
            <img
              src="/qris.png"
              alt="QRIS Yu Ngopi — scan untuk membayar"
              className="pay-qr-img"
            />
          </div>
          <div className="pay-info">
            <span className="pay-saved">
              <Icon name="check" size={18} />
              Pesanan tersimpan
            </span>
            <p id="pay-title" className="pay-label">
              Total yang harus dibayar
            </p>
            <p className="pay-amount" aria-live="polite">
              {rupiah(payment.total)}
            </p>
            <p className="pay-order">{payment.name}</p>
            <ul className="pay-list">
              {payment.items
                .filter((i) => i.amount > 0)
                .map((i) => (
                  <li key={i.key}>
                    <span>
                      {i.label} <em>{i.detail}</em>
                    </span>
                    <span>{rupiah(i.amount)}</span>
                  </li>
                ))}
            </ul>
            <p className="pay-hint">
              Scan QRIS, lalu masukkan nominal{' '}
              <strong>{rupiah(payment.total)}</strong>
            </p>
            <button
              type="button"
              className="btn btn--primary pay-done"
              onClick={() => setPayment(null)}
              autoFocus
            >
              Selesai
            </button>
          </div>
        </div>
      )}

      {historyOpen && (
        <History
          onClose={() => setHistoryOpen(false)}
          sync={sync}
          onToast={setToast}
        />
      )}

      {/* Toast: tampil sebentar (4 dtk) di atas semua layar, bisa ditutup dengan X. */}
      {toast && (
        <div
          className={`toast ${toast.ok ? '' : 'toast--err'}`}
          role="status"
          aria-live="polite"
        >
          {toast.ok && <Icon name="check" size={18} />}
          <span className="toast-text">{toast.text}</span>
          <button
            type="button"
            className="toast-x"
            onClick={() => setToast(null)}
            aria-label="Tutup pemberitahuan"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
    </div>
  )
}

// Indikator antrean sync (kecil). Kasir tidak perlu bertindak; kalau angkanya
// menumpuk berhari-hari berarti koneksi/konfigurasi perangkat bermasalah.
function SyncBadge({ sync }) {
  const { pending, rejected, syncing } = sync
  if (!syncConfigured) {
    return (
      <span className="sync-text">
        Sync belum diatur{pending > 0 ? ` · ${pending} tersimpan lokal` : ''}
      </span>
    )
  }
  if (rejected > 0) {
    return (
      <span className="sync-text sync-text--bad">
        {rejected} transaksi ditolak server
        {pending > 0 ? ` · ${pending} menunggu` : ''}
      </span>
    )
  }
  if (pending > 0) {
    return (
      <span className="sync-text">
        {syncing ? 'Mengirim… ' : ''}
        {pending} transaksi belum terkirim
      </span>
    )
  }
  return null
}
