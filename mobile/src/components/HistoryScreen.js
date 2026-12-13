import { useCallback, useEffect, useMemo, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Icon from './Icon'
import Toast from './Toast'
import * as storage from '../storage/transactions'
import { buildTransactionsXlsx, xlsxFileName, XLSX_MIME } from '../export/xlsx'
import { shareFile } from '../export/shareFile'
import { syncEngine } from '../sync'
import { resyncTransaction } from '../sync/resync'
import { fmtDateTime, itemsSummary, STATUS_LABEL } from '../utils/format'
import {
  applyView,
  DEFAULT_VIEW,
  isViewActive,
  orderOptions,
  RANGES,
  SORTS,
} from '../utils/historyFilter'
import { rupiah } from '../utils/coffee'
import { colors, fonts } from '../theme'

const STATUS_CHIPS = [
  { key: 'all', label: 'Semua', facet: 'total' },
  { key: 'pending', label: 'Belum terkirim', facet: 'pending' },
  { key: 'synced', label: 'Tersinkron', facet: 'synced' },
  { key: 'rejected', label: 'Ditolak', facet: 'rejected' },
]

const BADGE = {
  synced: { bg: '#e4f0da', fg: '#3d6b2a' },
  pending: { bg: '#fbe9c9', fg: '#8a5a10' },
  rejected: { bg: '#f6d9d3', fg: '#a4452a' },
}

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
// hapus per transaksi, dan ekspor Excel (sesuai hasil yang sedang tampil). `sync` = state
// mesin sync, dipakai supaya daftar menyegarkan diri saat status berubah.
export default function HistoryScreen({ sync, onClose, onToast, toast, onToastClose, insets }) {
  const [all, setAll] = useState([]) // semua transaksi, kronologis (lama -> baru)
  const [view, setView] = useState(DEFAULT_VIEW) // { query, range, order, status, sort }
  const [loaded, setLoaded] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [busyId, setBusyId] = useState(null) // transaksi yang sedang dikirim ulang / dihapus
  const [confirmDel, setConfirmDel] = useState(null) // transaksi yang akan dihapus
  const [sheet, setSheet] = useState(null) // 'sort' | 'range' | 'order' | null

  const load = useCallback(async () => {
    try {
      setAll(await storage.listTransactions())
    } catch {
      /* biarkan data lama */
    } finally {
      setLoaded(true)
    }
  }, [])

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

  // Ekspor mengikuti hasil yang sedang tampil (cari/filter).
  const exportExcel = async () => {
    if (exporting || rows.length === 0) return
    setExporting(true)
    try {
      const bytes = buildTransactionsXlsx(rows)
      await shareFile(bytes, xlsxFileName(), XLSX_MIME, 'Ekspor transaksi Yu Ngopi')
      onToast({ ok: true, text: `Ekspor selesai · ${rows.length} transaksi` })
    } catch (e) {
      onToast({ ok: false, text: `Gagal mengekspor Excel. ${e?.message || ''}`.trim() })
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

  const labelOf = (list, key) => list.find((o) => o.key === key)?.label || ''
  const SHEETS = {
    sort: { title: 'Urutkan', options: SORTS, value: view.sort, apply: (k) => set({ sort: k }) },
    range: { title: 'Waktu', options: RANGES, value: view.range, apply: (k) => set({ range: k }) },
    order: { title: 'Jenis pesanan', options: orders, value: view.order, apply: (k) => set({ order: k }) },
  }
  const sheetCfg = sheet ? SHEETS[sheet] : null

  const renderItem = ({ item: t }) => {
    const b = BADGE[t.status] || BADGE.pending
    const busy = busyId === t.id
    return (
      <View style={styles.row}>
        <View style={styles.rowMain}>
          <Text style={styles.name}>{t.preset}</Text>
          <Text style={styles.items}>{itemsSummary(t.levels)}</Text>
          <Text style={styles.time}>{fmtDateTime(t.createdAt)}</Text>
          {t.status === 'rejected' && !!t.error && <Text style={styles.err}>{t.error}</Text>}
        </View>
        <View style={styles.rowSide}>
          <Text style={styles.total}>{rupiah(t.total)}</Text>
          <View style={[styles.badge, { backgroundColor: b.bg }]}>
            {t.status === 'synced' && <Icon name="check" size={14} color={b.fg} />}
            <Text style={[styles.badgeText, { color: b.fg }]}>
              {STATUS_LABEL[t.status] || t.status}
            </Text>
          </View>
        </View>
        <View style={styles.rowAct}>
          <Pressable
            onPress={() => resync(t)}
            disabled={!!busyId}
            accessibilityRole="button"
            accessibilityLabel={`Kirim ulang ${t.preset}`}
            style={({ pressed }) => [
              styles.actBtn,
              !!busyId && styles.actOff,
              pressed && styles.pressed,
            ]}
          >
            <Icon name="reset" size={16} color={colors.coffee} />
            <Text style={styles.actText}>{busy && !confirmDel ? 'Mengirim…' : 'Kirim ulang'}</Text>
          </Pressable>
          <Pressable
            onPress={() => setConfirmDel(t)}
            disabled={!!busyId}
            accessibilityRole="button"
            accessibilityLabel={`Hapus ${t.preset}`}
            style={({ pressed }) => [
              styles.actBtn,
              styles.actDel,
              !!busyId && styles.actOff,
              pressed && styles.pressed,
            ]}
          >
            <Icon name="trash" size={16} color="#a4452a" />
            <Text style={[styles.actText, { color: '#a4452a' }]}>Hapus</Text>
          </Pressable>
        </View>
      </View>
    )
  }

  const selectBtn = ({ id, caption, value, on }) => (
    <Pressable
      key={id}
      onPress={() => setSheet(id)}
      accessibilityRole="button"
      accessibilityLabel={`${caption}: ${value}`}
      style={({ pressed }) => [styles.select, on && styles.selectOn, pressed && styles.pressed]}
    >
      <Text style={[styles.selectCap, on && styles.selectCapOn]}>{caption}</Text>
      <Text style={styles.selectVal} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.selectArrow}>▾</Text>
    </Pressable>
  )

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#fbe9d4', colors.cream, '#efd9bd']}
        start={{ x: 1, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          styles.body,
          {
            paddingTop: insets.top + 18,
            paddingLeft: insets.left + 24,
            paddingRight: insets.right + 24,
          },
        ]}
      >
        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={styles.title} accessibilityRole="header">
              Riwayat Transaksi
            </Text>
            <Text style={styles.sub}>
              {all.length} transaksi · total tercatat {rupiah(omzetAll)}
            </Text>
          </View>
          <View style={styles.actions}>
            <Pressable
              onPress={exportExcel}
              disabled={exporting || rows.length === 0}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.export,
                (exporting || rows.length === 0) && styles.exportOff,
                pressed && styles.pressed,
              ]}
            >
              <Icon name="download" size={18} color="#fff" />
              <Text style={styles.exportText}>
                {exporting ? 'Menyiapkan…' : 'Ekspor Excel'}
                {active && !exporting ? ` (${rows.length})` : ''}
              </Text>
            </Pressable>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Tutup riwayat"
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            >
              <Icon name="close" size={22} color={colors.coffee} />
            </Pressable>
          </View>
        </View>

        {/* Cari + urutkan + filter waktu + filter jenis */}
        <View style={styles.tools}>
          <View style={styles.search}>
            <Icon name="search" size={18} color={colors.coffeeSoft} />
            <TextInput
              value={view.query}
              onChangeText={(q) => set({ query: q })}
              placeholder="Cari pesanan, bahan, nominal, tanggal, status…"
              placeholderTextColor={colors.inkSoft}
              style={styles.searchInput}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel="Cari transaksi"
            />
            {view.query !== '' && (
              <Pressable
                onPress={() => set({ query: '' })}
                accessibilityRole="button"
                accessibilityLabel="Hapus pencarian"
                style={styles.searchX}
              >
                <Icon name="close" size={16} color={colors.coffee} />
              </Pressable>
            )}
          </View>
          {selectBtn({ id: 'sort', caption: 'Urutkan', value: labelOf(SORTS, view.sort), on: view.sort !== DEFAULT_VIEW.sort })}
          {selectBtn({ id: 'range', caption: 'Waktu', value: labelOf(RANGES, view.range), on: view.range !== 'all' })}
          {selectBtn({ id: 'order', caption: 'Jenis', value: labelOf(orders, view.order), on: view.order !== 'all' })}
        </View>

        <View style={styles.filters}>
          {STATUS_CHIPS.map((f) => {
            const on = view.status === f.key
            const bad = f.key === 'rejected' && facets.rejected > 0
            return (
              <Pressable
                key={f.key}
                onPress={() => set({ status: f.key })}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
                <Text
                  style={[
                    styles.chipCount,
                    on && styles.chipCountOn,
                    bad && !on && styles.chipCountBad,
                  ]}
                >
                  {facets[f.facet]}
                </Text>
              </Pressable>
            )
          })}
          {active && (
            <Pressable
              onPress={reset}
              accessibilityRole="button"
              style={({ pressed }) => [styles.reset, pressed && styles.pressed]}
            >
              <Icon name="reset" size={15} color={colors.accent} />
              <Text style={styles.resetText}>Atur ulang</Text>
            </Pressable>
          )}
        </View>

        {active && (
          <Text style={styles.result} accessibilityLiveRegion="polite">
            Menampilkan <Text style={styles.resultStrong}>{rows.length}</Text> dari {all.length}{' '}
            transaksi · {rupiah(omzet)}
          </Text>
        )}

        <FlatList
          data={rows}
          extraData={[busyId, confirmDel]}
          keyExtractor={(t) => t.id}
          renderItem={renderItem}
          style={styles.list}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 24 }]}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          ListEmptyComponent={
            loaded ? (
              <View style={styles.emptyBox}>
                <Text style={styles.empty}>
                  {all.length === 0 ? 'Belum ada transaksi.' : 'Tidak ada transaksi yang cocok.'}
                </Text>
                {all.length > 0 && (
                  <Pressable
                    onPress={reset}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.reset, pressed && styles.pressed]}
                  >
                    <Icon name="reset" size={15} color={colors.accent} />
                    <Text style={styles.resetText}>Atur ulang filter</Text>
                  </Pressable>
                )}
              </View>
            ) : null
          }
        />
      </View>

      {/* Pilihan urutan / waktu / jenis (lembar pilihan di tengah layar, ramah sentuh) */}
      {sheetCfg && (
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheet(null)} />
          <View style={styles.sheet} accessibilityViewIsModal>
            <Text style={styles.sheetTitle}>{sheetCfg.title}</Text>
            {sheetCfg.options.map((o) => {
              const on = o.key === sheetCfg.value
              return (
                <Pressable
                  key={o.key}
                  onPress={() => {
                    sheetCfg.apply(o.key)
                    setSheet(null)
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => [styles.sheetOpt, on && styles.sheetOptOn, pressed && styles.pressed]}
                >
                  <Text style={[styles.sheetOptText, on && styles.sheetOptTextOn]}>{o.label}</Text>
                  {on && <Icon name="check" size={18} color={colors.accent} />}
                </Pressable>
              )
            })}
          </View>
        </View>
      )}

      {/* Konfirmasi hapus */}
      {confirmDel && (
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirmDel(null)} />
          <View style={styles.dialog} accessibilityViewIsModal>
            <Text style={styles.dialogTitle} accessibilityRole="header">
              Hapus transaksi ini?
            </Text>
            <Text style={styles.dialogSub}>
              {confirmDel.preset} · {rupiah(confirmDel.total)}
            </Text>
            <Text style={styles.dialogTime}>{fmtDateTime(confirmDel.createdAt)}</Text>
            <Text style={styles.dialogNote}>{DELETE_NOTE[confirmDel.status]}</Text>
            <View style={styles.dialogActions}>
              <Pressable
                onPress={() => setConfirmDel(null)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.dBtn, styles.dGhost, pressed && styles.pressed]}
              >
                <Text style={styles.dGhostText}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={doDelete}
                disabled={!!busyId}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.dBtn,
                  styles.dDanger,
                  (pressed || !!busyId) && styles.pressed,
                ]}
              >
                <Text style={styles.dDangerText}>Ya, hapus</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      <Toast toast={toast} onClose={onToastClose} insets={insets} />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream },
  body: { flex: 1, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 },
  headText: { flexShrink: 1 },
  title: { fontFamily: fonts.display800, fontSize: 28, color: colors.espresso },
  sub: { marginTop: 2, fontFamily: fonts.body600, fontSize: 14, color: colors.coffeeSoft },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  export: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: colors.accent,
  },
  exportOff: { opacity: 0.45 },
  exportText: { fontFamily: fonts.body700, fontSize: 15, color: '#fff' },
  close: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.foam,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },

  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  search: {
    flex: 1,
    minWidth: 260,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingLeft: 16,
    paddingRight: 6,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.foam,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.body600,
    fontSize: 15,
    color: colors.espresso,
    paddingVertical: 8,
  },
  searchX: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cream2,
  },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    maxWidth: 260,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.foam,
  },
  selectOn: { borderColor: colors.accent, backgroundColor: '#fff3e8' },
  selectCap: { fontFamily: fonts.body700, fontSize: 12, color: colors.inkSoft },
  selectCapOn: { color: colors.accent },
  selectVal: { flexShrink: 1, fontFamily: fonts.body700, fontSize: 14.5, color: colors.espresso },
  selectArrow: { fontSize: 12, color: colors.coffeeSoft },

  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: colors.foam,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  chipOn: { backgroundColor: colors.espresso, borderColor: colors.espresso },
  chipText: { fontFamily: fonts.body700, fontSize: 14, color: colors.coffee },
  chipTextOn: { color: colors.foam },
  chipCount: { fontFamily: fonts.display800, fontSize: 15, color: colors.accent },
  chipCountOn: { color: colors.accentSoft },
  chipCountBad: { color: '#c0392b' },
  reset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.accent,
  },
  resetText: { fontFamily: fonts.body700, fontSize: 13.5, color: colors.accent },
  result: { fontFamily: fonts.body600, fontSize: 13.5, color: colors.coffeeSoft },
  resultStrong: { fontFamily: fonts.body700, color: colors.accent },

  list: { flex: 1 },
  listContent: { flexGrow: 1 },
  sep: { height: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.foam,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
  },
  rowMain: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.display700, fontSize: 18, color: colors.espresso },
  items: { fontFamily: fonts.body600, fontSize: 13.5, color: colors.coffee },
  time: { marginTop: 2, fontFamily: fonts.body400, fontSize: 12.5, color: colors.inkSoft },
  err: { marginTop: 4, fontFamily: fonts.body600, fontSize: 12.5, color: '#a4452a' },
  rowSide: { alignItems: 'flex-end', gap: 6 },
  total: { fontFamily: fonts.display800, fontSize: 20, color: colors.espresso },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  badgeText: { fontFamily: fonts.body700, fontSize: 12 },
  rowAct: { gap: 6 },
  actBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.cream2,
  },
  actDel: { borderColor: '#ecc9c0', backgroundColor: '#fbf0ec' },
  actOff: { opacity: 0.5 },
  actText: { fontFamily: fonts.body700, fontSize: 13, color: colors.coffee },
  emptyBox: { alignItems: 'center', paddingVertical: 28, gap: 12 },
  empty: { textAlign: 'center', fontFamily: fonts.body600, fontSize: 15, color: colors.inkSoft },

  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(46, 28, 18, 0.55)',
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.foam,
    borderRadius: 22,
    padding: 18,
    gap: 6,
  },
  sheetTitle: { fontFamily: fonts.display800, fontSize: 22, color: colors.espresso, marginBottom: 6 },
  sheetOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.cream2,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  sheetOptOn: { borderColor: colors.accent, backgroundColor: '#fff3e8' },
  sheetOptText: { fontFamily: fonts.body700, fontSize: 16, color: colors.coffee },
  sheetOptTextOn: { color: colors.espresso },
  dialog: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.foam,
    borderRadius: 22,
    padding: 24,
  },
  dialogTitle: { fontFamily: fonts.display800, fontSize: 24, color: colors.espresso },
  dialogSub: { marginTop: 2, fontFamily: fonts.body600, fontSize: 15, color: colors.coffeeSoft },
  dialogTime: { marginTop: 2, fontFamily: fonts.body400, fontSize: 13, color: colors.inkSoft },
  dialogNote: {
    marginTop: 14,
    marginBottom: 20,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#fbf0ec',
    fontFamily: fonts.body600,
    fontSize: 14,
    lineHeight: 20,
    color: '#8a3a22',
    overflow: 'hidden',
  },
  dialogActions: { flexDirection: 'row', gap: 12 },
  dBtn: {
    flex: 1,
    minHeight: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dGhost: { backgroundColor: colors.cream2, borderWidth: 1.5, borderColor: colors.line },
  dGhostText: { fontFamily: fonts.body700, fontSize: 17, color: colors.coffee },
  dDanger: { backgroundColor: '#b3402a' },
  dDangerText: { fontFamily: fonts.body700, fontSize: 17, color: '#fff' },
})
