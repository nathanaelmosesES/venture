import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon.jsx'
import * as storage from '../storage/transactions.js'
import { buildTransactionsXlsx, xlsxFileName, XLSX_MIME } from '../export/xlsx.js'
import { downloadFile } from '../export/download.js'
import { syncEngine } from '../sync/index.js'
import { resyncTransaction } from '../sync/resync.js'
import { fmtDateTime, itemsSummary, STATUS_LABEL } from '../utils/format.js'
import {
  applyView,
  DEFAULT_VIEW,
  isViewActive,
  orderOptions,
  RANGES,
  SORTS,
} from '../utils/historyFilter.js'
import { rupiah } from '../utils/coffee.js'

const LIMIT = 300 // baris yang digambar sekaligus (DOM); ekspor Excel tetap berisi semua hasil
const STATUS_CHIPS = [
  { key: 'all', label: 'Semua', facet: 'total' },
  { key: 'pending', label: 'Belum terkirim', facet: 'pending' },
  { key: 'synced', label: 'Tersinkron', facet: 'synced' },
  { key: 'rejected', label: 'Ditolak', facet: 'rejected' },
]

// Peringatan di dialog hapus, sesuai status transaksi.
const DELETE_NOTE = {
  synced:
    'Sudah tersinkron ke server. Menghapus di sini TIDAK menghapus salinan di Supabase (hapus manual lewat dashboard bila perlu).',
  pending:
    'Belum terkirim ke server. Kalau dihapus, transaksi ini tidak akan pernah masuk ke server.',
  rejected:
    'Ditolak server, jadi hanya ada di perangkat ini. Kalau dihapus, datanya hilang.',
}

// Riwayat transaksi: cari / filter / urutkan, status sync tiap transaksi, kirim ulang atau
// hapus per transaksi, dan ekspor Excel (sesuai hasil yang sedang tampil). `sync` = state mesin
// sync, dipakai supaya daftar menyegarkan diri saat status berubah (mis. baru terkirim).
export default function History({ onClose, sync, onToast }) {
  const [all, setAll] = useState([]) // semua transaksi, kronologis (lama -> baru)
  const [view, setView] = useState(DEFAULT_VIEW) // { query, range, order, status, sort }
  const [loaded, setLoaded] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [busyId, setBusyId] = useState(null) // transaksi yang sedang dikirim ulang / dihapus
  const [confirmDel, setConfirmDel] = useState(null) // transaksi yang akan dihapus

  const load = useCallback(async () => {
    try {
      setAll(await storage.listTransactions())
    } finally {
      setLoaded(true)
    }
  }, [])

  // Muat saat dibuka dan setiap status sync berubah.
  useEffect(() => {
    load()
  }, [load, sync.pending, sync.rejected, sync.syncing])

  const set = (patch) => setView((v) => ({ ...v, ...patch }))
  const reset = () => setView(DEFAULT_VIEW)
  const active = isViewActive(view)

  const orders = useMemo(() => orderOptions(all), [all])
  const { rows, facets, omzet } = useMemo(() => applyView(all, view), [all, view])
  const omzetAll = useMemo(() => all.reduce((s, t) => s + (Number(t.total) || 0), 0), [all])

  // Jenis yang dipilih bisa hilang (mis. semua transaksinya dihapus) -> kembali ke "Semua".
  useEffect(() => {
    if (view.order !== 'all' && !orders.some((o) => o.key === view.order)) set({ order: 'all' })
  }, [orders, view.order])

  // Esc: tutup dialog hapus dulu; kalau tidak ada, tutup riwayat.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (confirmDel) setConfirmDel(null)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, confirmDel])

  // Ekspor mengikuti hasil yang sedang tampil (cari/filter), bukan hanya 300 baris pertama.
  const exportExcel = async () => {
    if (exporting || rows.length === 0) return
    setExporting(true)
    try {
      const bytes = buildTransactionsXlsx(rows)
      downloadFile(bytes, xlsxFileName(), XLSX_MIME)
      onToast({ ok: true, text: `Excel diekspor · ${rows.length} transaksi` })
    } catch {
      onToast({ ok: false, text: 'Gagal mengekspor Excel. Coba lagi.' })
    } finally {
      setExporting(false)
    }
  }

  // Kirim ulang satu transaksi, tunggu hasilnya, lalu beri tahu admin.
  const resync = async (t) => {
    if (busyId) return
    setBusyId(t.id)
    try {
      const res = await resyncTransaction(t.id, { storage, engine: syncEngine })
      if (res.kind === 'synced') onToast({ ok: true, text: 'Berhasil tersinkron ke server' })
      else if (res.kind === 'rejected')
        onToast({ ok: false, text: `Ditolak server: ${res.error || 'isi tidak valid'}` })
      else if (res.kind === 'pending')
        onToast({ ok: false, text: 'Belum terkirim (offline?). Akan dicoba lagi otomatis.' })
      else if (res.kind === 'disabled')
        onToast({ ok: false, text: 'Sync belum diatur (URL/key Supabase belum diisi).' })
      else onToast({ ok: false, text: 'Transaksi tidak ditemukan.' })
    } catch {
      onToast({ ok: false, text: 'Gagal mengirim ulang. Coba lagi.' })
    } finally {
      setBusyId(null)
      load()
    }
  }

  const doDelete = async () => {
    const t = confirmDel
    if (!t || busyId) return
    setBusyId(t.id)
    try {
      const removed = await storage.deleteTransaction(t.id)
      onToast(
        removed
          ? { ok: true, text: `Transaksi dihapus · ${t.preset} ${rupiah(t.total)}` }
          : { ok: false, text: 'Transaksi sudah tidak ada.' },
      )
      syncEngine.kick() // segarkan hitungan antrean
    } catch {
      onToast({ ok: false, text: 'Gagal menghapus transaksi. Coba lagi.' })
    } finally {
      setBusyId(null)
      setConfirmDel(null)
      load()
    }
  }

  const shownRows = rows.slice(0, LIMIT)

  return (
    <div className="hist" role="dialog" aria-modal="true" aria-labelledby="hist-title">
      <header className="hist-head">
        <div>
          <h2 id="hist-title" className="hist-title">
            Riwayat Transaksi
          </h2>
          <p className="hist-sub">
            {all.length} transaksi · total tercatat {rupiah(omzetAll)}
          </p>
        </div>
        <div className="hist-actions">
          <button
            type="button"
            className="hist-export"
            onClick={exportExcel}
            disabled={exporting || rows.length === 0}
          >
            <Icon name="download" size={18} />
            <span>
              {exporting ? 'Menyiapkan…' : 'Ekspor Excel'}
              {active && !exporting ? ` (${rows.length})` : ''}
            </span>
          </button>
          <button
            type="button"
            className="hist-close"
            onClick={onClose}
            aria-label="Tutup riwayat"
          >
            <Icon name="close" size={22} />
          </button>
        </div>
      </header>

      {/* Cari + urutkan + filter waktu + filter jenis */}
      <div className="hist-tools">
        <label className="hist-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={view.query}
            onChange={(e) => set({ query: e.target.value })}
            placeholder="Cari pesanan, bahan, nominal, tanggal, status…"
            aria-label="Cari transaksi"
            autoComplete="off"
            spellCheck={false}
          />
          {view.query && (
            <button
              type="button"
              className="hist-search-x"
              onClick={() => set({ query: '' })}
              aria-label="Hapus pencarian"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </label>
        <label className={`hist-select ${view.sort !== DEFAULT_VIEW.sort ? 'hist-select--on' : ''}`}>
          <span>Urutkan</span>
          <select
            value={view.sort}
            onChange={(e) => set({ sort: e.target.value })}
            aria-label="Urutkan transaksi"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className={`hist-select ${view.range !== 'all' ? 'hist-select--on' : ''}`}>
          <span>Waktu</span>
          <select
            value={view.range}
            onChange={(e) => set({ range: e.target.value })}
            aria-label="Filter waktu"
          >
            {RANGES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className={`hist-select ${view.order !== 'all' ? 'hist-select--on' : ''}`}>
          <span>Jenis</span>
          <select
            value={view.order}
            onChange={(e) => set({ order: e.target.value })}
            aria-label="Filter jenis pesanan"
          >
            {orders.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="hist-filters" role="tablist">
        {STATUS_CHIPS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={view.status === f.key}
            className={`hist-chip ${view.status === f.key ? 'hist-chip--on' : ''} ${
              f.key === 'rejected' && facets.rejected > 0 ? 'hist-chip--bad' : ''
            }`}
            onClick={() => set({ status: f.key })}
          >
            {f.label} <b>{facets[f.facet]}</b>
          </button>
        ))}
        {active && (
          <button type="button" className="hist-reset" onClick={reset}>
            <Icon name="reset" size={15} />
            Atur ulang
          </button>
        )}
      </div>

      {active && (
        <p className="hist-result" aria-live="polite">
          Menampilkan <b>{rows.length}</b> dari {all.length} transaksi · {rupiah(omzet)}
        </p>
      )}

      <ul className="hist-list">
        {shownRows.map((t) => (
          <li key={t.id} className="hist-row" data-id={t.id}>
            <div className="hist-main">
              <div className="hist-name">{t.preset}</div>
              <div className="hist-items">{itemsSummary(t.levels)}</div>
              <div className="hist-time">{fmtDateTime(t.createdAt)}</div>
              {t.status === 'rejected' && t.error && <div className="hist-err">{t.error}</div>}
            </div>
            <div className="hist-side">
              <div className="hist-total">{rupiah(t.total)}</div>
              <span className={`badge badge--${t.status}`}>
                {t.status === 'synced' && <Icon name="check" size={14} />}
                {STATUS_LABEL[t.status] || t.status}
              </span>
            </div>
            <div className="hist-act">
              <button
                type="button"
                className="hist-act-btn"
                onClick={() => resync(t)}
                disabled={!!busyId}
                aria-label={`Kirim ulang ${t.preset}`}
              >
                <Icon name="reset" size={16} />
                <span>{busyId === t.id && !confirmDel ? 'Mengirim…' : 'Kirim ulang'}</span>
              </button>
              <button
                type="button"
                className="hist-act-btn hist-act-btn--del"
                onClick={() => setConfirmDel(t)}
                disabled={!!busyId}
                aria-label={`Hapus ${t.preset}`}
              >
                <Icon name="trash" size={16} />
                <span>Hapus</span>
              </button>
            </div>
          </li>
        ))}
        {loaded && rows.length === 0 && (
          <li className="hist-empty">
            {all.length === 0 ? (
              'Belum ada transaksi.'
            ) : (
              <>
                Tidak ada transaksi yang cocok.
                <br />
                <button type="button" className="hist-reset hist-reset--lg" onClick={reset}>
                  <Icon name="reset" size={15} />
                  Atur ulang filter
                </button>
              </>
            )}
          </li>
        )}
        {rows.length > LIMIT && (
          <li className="hist-more">
            Menampilkan {LIMIT} pertama dari {rows.length} hasil. Persempit pencarian, atau Ekspor
            Excel untuk semua hasil.
          </li>
        )}
      </ul>

      {confirmDel && (
        <div className="hist-confirm-back" onClick={() => setConfirmDel(null)}>
          <div
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="del-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="del-title" className="modal-title">
              Hapus transaksi ini?
            </h2>
            <p className="modal-sub">
              {confirmDel.preset} · {rupiah(confirmDel.total)}
            </p>
            <p className="hist-del-time">{fmtDateTime(confirmDel.createdAt)}</p>
            <p className="hist-del-note">{DELETE_NOTE[confirmDel.status]}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setConfirmDel(null)}
                autoFocus
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={doDelete}
                disabled={!!busyId}
              >
                Ya, hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
