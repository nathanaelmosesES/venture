import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AppState,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import * as SplashScreen from 'expo-splash-screen'
import { useFonts } from 'expo-font'
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context'
// Impor per-bobot (bukan dari index paket) supaya hanya 6 file font yang ikut ter-bundle.
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold'
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold'
import { SpaceGrotesk_400Regular } from '@expo-google-fonts/space-grotesk/400Regular'
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium'
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold'
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold'

import { INGREDIENTS, PRESETS, CUP_MAX_ML } from './src/data/menu'
import {
  calcPrice,
  estimateCaffeine,
  priceBreakdown,
  setIngredient,
  strengthOf,
  totalMl,
  rupiah,
} from './src/utils/coffee'
import CupPreview from './src/components/CupPreview'
import VerticalSlider from './src/components/VerticalSlider'
import Icon from './src/components/Icon'
import useCountUp from './src/hooks/useCountUp'
import useSyncState from './src/hooks/useSyncState'
import useAutoUpdate from './src/hooks/useAutoUpdate'
import HistoryScreen from './src/components/HistoryScreen'
import Toast from './src/components/Toast'
import { addTransaction } from './src/storage/transactions'
import { syncEngine, syncConfigured } from './src/sync'
import { colors, fonts, radius, shadow } from './src/theme'

// Tahan splash native sampai font siap (dipanggil di global scope, tanpa await).
SplashScreen.preventAutoHideAsync()

function Kiosk() {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()

  const [activePreset, setActivePreset] = useState(PRESETS[0]) // Americano
  const [levels, setLevels] = useState({ ...PRESETS[0].levels })

  const loadPreset = (preset) => {
    setActivePreset(preset)
    setLevels({ ...preset.levels })
  }
  // Menggeser satu bahan hanya mengubah bahan itu (snap per langkah, total <= 200 ml).
  // Bahan lain tidak pernah ikut berubah.
  const setLevel = useCallback(
    (key, val) => setLevels((prev) => setIngredient(prev, key, val)),
    [],
  )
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
  const sync = useSyncState()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null) // { ok, text }
  const [payment, setPayment] = useState(null) // layar QRIS: { name, total, items }
  const [historyOpen, setHistoryOpen] = useState(false) // layar Riwayat Transaksi
  const orderName = isCustom ? `${activePreset.name} (custom)` : activePreset.name
  const canOrder = total > 0

  // Tulis ke SQLite dulu; sync ke Supabase jalan di belakang dan TIDAK ditunggu,
  // jadi kasir tidak tertahan walau internet mati.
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
      setToast({ ok: false, text: 'Gagal menyimpan transaksi. Coba lagi.' })
    } finally {
      setSaving(false)
      setConfirmOpen(false)
    }
  }

  // Update OTA: begitu update siap, tampilkan dialog "Update sekarang" (kecuali
  // sedang konfirmasi/menyimpan pesanan). Kalau tablet menganggur >= 90 detik
  // tanpa ada yang menjawab, update dimuat ulang otomatis.
  const lastTouch = useRef(Date.now())
  const canReloadRef = useRef(() => false)
  const canPromptRef = useRef(() => false)
  // Tidak pernah mengganggu saat konfirmasi, menyimpan, atau layar bayar QRIS tampil
  // (sentuhan di Modal tidak tercatat di lastTouch, jadi harus diblok eksplisit).
  canPromptRef.current = () => !confirmOpen && !saving && !payment && !historyOpen
  canReloadRef.current = () =>
    !confirmOpen &&
    !saving &&
    !payment &&
    !historyOpen &&
    Date.now() - lastTouch.current >= 90 * 1000
  const update = useAutoUpdate({ canReloadRef, canPromptRef })

  // Mulai sync saat app dibuka & setiap kali app kembali aktif.
  useEffect(() => {
    syncEngine.start()
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') syncEngine.kick()
    })
    return () => {
      sub.remove()
      syncEngine.stop()
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  const priceA = useCountUp(unitPrice)
  const caffA = useCountUp(caffeine)
  const strengthA = useCountUp(strength)

  const gutter = Math.min(30, Math.max(16, width * 0.024))
  const glassHeight = height < 780 ? 140 : 182

  return (
    <View
      style={styles.root}
      onTouchStartCapture={() => {
        lastTouch.current = Date.now()
      }}
    >
      <LinearGradient
        colors={['#fbe9d4', colors.cream, '#efd9bd']}
        start={{ x: 1, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          styles.kiosk,
          {
            paddingTop: Math.max(insets.top, 0) + 18,
            paddingBottom: Math.max(insets.bottom, 0) + 20,
            paddingLeft: Math.max(insets.left, 0) + gutter,
            paddingRight: Math.max(insets.right, 0) + gutter,
          },
        ]}
      >
        <View style={styles.topbar}>
          <View style={styles.brand}>
            <Image
              source={require('./assets/logo.png')}
              style={styles.brandMark}
              resizeMode="contain"
              accessibilityLabel="Yu Ngopi"
            />
            <Text style={styles.brandName}>Yu Ngopi</Text>
          </View>
          <View style={styles.topRight}>
            <SyncBadge sync={sync} />
            {/* Navigasi sengaja halus (ghost): untuk kasir, bukan pelanggan. */}
            <Pressable
              onPress={() => setHistoryOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Riwayat transaksi"
              style={({ pressed }) => [styles.histBtn, pressed && styles.histBtnPressed]}
            >
              <Icon name="list" size={18} color={colors.coffeeSoft} />
              <Text style={styles.histBtnText}>Riwayat</Text>
              {(sync.pending > 0 || sync.rejected > 0) && (
                <View style={[styles.histDot, sync.rejected > 0 && styles.histDotBad]} />
              )}
            </Pressable>
            <Pressable
              onPress={() => setConfirmOpen(true)}
              disabled={!canOrder}
              accessibilityRole="button"
              accessibilityLabel={`Pesan, total ${rupiah(unitPrice)}`}
              style={({ pressed }) => [
                styles.priceTag,
                !canOrder && styles.priceTagOff,
                pressed && styles.priceTagPressed,
              ]}
            >
              <Icon name="tag" size={18} color={colors.foam} />
              <Text style={styles.priceTagText}>{rupiah(priceA)}</Text>
            </Pressable>
          </View>
        </View>

        {/* Preset chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={styles.chips}
        >
          {PRESETS.map((p) => {
            const on = activePreset.id === p.id
            return (
              <Pressable
                key={p.id}
                onPress={() => loadPreset(p)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [
                  styles.chip,
                  on && styles.chipOn,
                  pressed && styles.chipPressed,
                ]}
              >
                {on && (
                  <LinearGradient
                    colors={[colors.accentSoft, colors.accent]}
                    style={StyleSheet.absoluteFill}
                  />
                )}
                <Icon name={p.icon} size={20} color={on ? '#fff' : colors.coffee} />
                <Text style={[styles.chipText, on && styles.chipTextOn]}>
                  {p.name}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>

        <View style={styles.stage}>
          {/* KIRI: preview + statistik animasi */}
          <View style={[styles.card, styles.cardPreview]}>
            <CupPreview
              levels={levels}
              name={activePreset.name}
              glassHeight={glassHeight}
            />

            <View style={styles.stats}>
              <View style={styles.stat}>
                <View style={styles.statTop}>
                  <Icon name="tag" size={16} color={colors.coffeeSoft} />
                  <Text style={styles.statCap}>Harga</Text>
                </View>
                <Text style={styles.statNum}>{rupiah(priceA)}</Text>
              </View>
              <View style={styles.stat}>
                <View style={styles.statTop}>
                  <Icon name="bolt" size={16} color={colors.coffeeSoft} />
                  <Text style={styles.statCap}>Kafein</Text>
                </View>
                <Text style={styles.statNum}>{Math.round(caffA)} mg</Text>
              </View>
            </View>

            <View style={styles.meter}>
              <View style={styles.meterHead}>
                <Text style={styles.meterLabel}>Kekuatan</Text>
                <Text style={styles.meterPct}>{Math.round(strengthA)}%</Text>
              </View>
              <View style={styles.meterTrack}>
                <LinearGradient
                  colors={[colors.caramel, colors.accent]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.meterFill, { width: `${strengthA}%` }]}
                />
              </View>
            </View>

            <View style={styles.breakdown}>
              {breakdown.map((b) => (
                <View key={b.key} style={styles.bdRow}>
                  <View style={styles.bdLabelWrap}>
                    <Text style={styles.bdLabel}>{b.label}</Text>
                    <Text style={styles.bdDetail}>{b.detail}</Text>
                  </View>
                  <Text style={styles.bdAmount}>{rupiah(b.amount)}</Text>
                </View>
              ))}
              <View style={[styles.bdRow, styles.bdTotal]}>
                <Text style={styles.bdTotalLabel}>Total</Text>
                <Text style={styles.bdTotalAmount}>{rupiah(unitPrice)}</Text>
              </View>
            </View>
          </View>

          {/* KANAN: slider vertikal */}
          <View style={[styles.card, styles.cardMix]}>
            <View style={styles.mixHead}>
              <View style={styles.mixTitleWrap}>
                <Text style={styles.mixTitle}>Racik Takaran</Text>
                <Text style={styles.mixSub}>{activePreset.tagline}</Text>
              </View>
              <View style={styles.mixSide}>
                {isCustom && (
                  <Pressable
                    onPress={resetRacikan}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.resetBtn,
                      pressed && styles.resetBtnPressed,
                    ]}
                  >
                    <Icon name="reset" size={16} color={colors.accent} />
                    <Text style={styles.resetText}>Reset</Text>
                  </Pressable>
                )}
              </View>
            </View>

            {/* Progress total racikan (maks 200 ml) */}
            <View style={styles.cap}>
              <View style={styles.capHead}>
                <Text style={[styles.capLabel, full && styles.capLabelFull]}>
                  {full ? 'Gelas penuh' : 'Total racikan'}
                </Text>
                <Text style={styles.capNum}>
                  <Text style={styles.capNumStrong}>{total}</Text> / {CUP_MAX_ML} ml
                </Text>
              </View>
              <View
                style={styles.capTrack}
                accessibilityRole="progressbar"
                accessibilityLabel="Total racikan"
                accessibilityValue={{ min: 0, max: CUP_MAX_ML, now: total }}
              >
                <LinearGradient
                  colors={full ? [colors.accentSoft, '#a4452a'] : [colors.caramel, colors.accent]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.capFill, { width: `${(total / CUP_MAX_ML) * 100}%` }]}
                />
              </View>
            </View>

            <View style={styles.mixer}>
              {INGREDIENTS.map((ing) => (
                <VerticalSlider
                  key={ing.key}
                  ingredient={ing}
                  value={levels[ing.key]}
                  onChange={setLevel}
                />
              ))}
            </View>

            <Text style={styles.mixFoot}>
              Geser tiap bahan per langkah. Total maksimal {CUP_MAX_ML} ml — kalau
              sudah penuh, bahan lain tidak ikut berubah.
            </Text>
          </View>
        </View>
      </View>

      {/* Modal konfirmasi pesanan */}
      <Modal
        visible={confirmOpen}
        transparent
        animationType="fade"
        supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}
        onRequestClose={() => setConfirmOpen(false)}
      >
        <Pressable style={styles.modalBack} onPress={() => setConfirmOpen(false)}>
          {/* Pressable kosong menahan tap di dalam kartu agar tidak menutup modal */}
          <Pressable style={styles.modal} onPress={() => {}} accessibilityViewIsModal>
            <Text style={styles.modalTitle} accessibilityRole="header">
              Simpan pesanan ini?
            </Text>
            <Text style={styles.modalSub}>{orderName}</Text>
            <View style={styles.modalList}>
              {breakdown.map((b) => (
                <View key={b.key} style={styles.modalRow}>
                  <Text style={styles.modalRowText}>
                    {b.label} <Text style={styles.modalRowDetail}>{b.detail}</Text>
                  </Text>
                  <Text style={styles.modalRowText}>{rupiah(b.amount)}</Text>
                </View>
              ))}
              <View style={[styles.modalRow, styles.modalTotalRow]}>
                <Text style={styles.modalTotalLabel}>Total</Text>
                <Text style={styles.modalTotalAmount}>{rupiah(unitPrice)}</Text>
              </View>
            </View>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setConfirmOpen(false)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnGhost,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.btnGhostText}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={confirmOrder}
                disabled={saving}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnPrimary,
                  (pressed || saving) && styles.btnPressed,
                ]}
              >
                <Text style={styles.btnPrimaryText}>Ya, simpan</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Layar bayar QRIS: dipegang kasir tapi dibaca pelanggan -> nominal SANGAT besar.
          QRIS ini statis (tanpa nominal), jadi pelanggan mengetik nominal sendiri. */}
      <Modal
        visible={payment !== null}
        animationType="fade"
        statusBarTranslucent
        supportedOrientations={['landscape', 'landscape-left', 'landscape-right', 'portrait']}
        onRequestClose={() => setPayment(null)}
      >
        {payment && (
          <PayScreen
            payment={payment}
            onDone={() => setPayment(null)}
            insets={insets}
            width={width}
            height={height}
            toast={toast}
            onToastClose={() => setToast(null)}
          />
        )}
      </Modal>

      {/* Layar Riwayat Transaksi (status sync + ekspor Excel) */}
      <Modal
        visible={historyOpen}
        animationType="fade"
        statusBarTranslucent
        supportedOrientations={['landscape', 'landscape-left', 'landscape-right', 'portrait']}
        onRequestClose={() => setHistoryOpen(false)}
      >
        {historyOpen && (
          <HistoryScreen
            sync={sync}
            onClose={() => setHistoryOpen(false)}
            onToast={setToast}
            toast={toast}
            onToastClose={() => setToast(null)}
            insets={insets}
          />
        )}
      </Modal>

      {/* Dialog update OTA */}
      <Modal
        visible={update.prompt}
        transparent
        animationType="fade"
        supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}
        onRequestClose={update.snooze}
      >
        <View style={styles.modalBack}>
          <View style={styles.modal} accessibilityViewIsModal>
            <Text style={styles.modalTitle} accessibilityRole="header">
              Pembaruan tersedia
            </Text>
            <Text style={styles.modalSub}>
              Versi baru Yu Ngopi sudah siap. Aplikasi akan dimuat ulang sebentar;
              transaksi yang sudah tersimpan tetap aman.
            </Text>
            <View style={[styles.modalActions, styles.updateActions]}>
              <Pressable
                onPress={update.snooze}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnGhost,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.btnGhostText}>Nanti</Text>
              </Pressable>
              <Pressable
                onPress={update.apply}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnPrimary,
                  pressed && styles.btnPressed,
                ]}
              >
                <Text style={styles.btnPrimaryText}>Update sekarang</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Toast di layar utama (di layar bayar & riwayat dirender di dalam Modal masing-masing,
          karena Modal menutupi view di belakangnya). Bisa ditutup dengan X. */}
      {!payment && !historyOpen && (
        <Toast toast={toast} onClose={() => setToast(null)} insets={insets} />
      )}
    </View>
  )
}

const QRIS_RATIO = 1129 / 1600 // lebar / tinggi gambar qris.png

function PayScreen({ payment, onDone, insets, width, height, toast, onToastClose }) {
  const portrait = width < 900
  const padV = 20
  const padH = Math.min(40, Math.max(16, width * 0.03))

  // Ukuran QR: landscape = mengisi tinggi layar (maks 46% lebar); portrait = di bawah nominal.
  let qrW
  let qrH
  if (portrait) {
    qrW = Math.min(width * 0.78, 420)
    qrH = qrW / QRIS_RATIO
  } else {
    const availH = height - insets.top - insets.bottom - padV * 2
    qrH = Math.min(availH, (width * 0.46) / QRIS_RATIO)
    qrW = qrH * QRIS_RATIO
  }
  const amountSize = portrait
    ? Math.min(110, Math.max(52, width * 0.17))
    : Math.min(132, Math.max(52, width * 0.082))

  const qrBlock = (
    <View key="qr">
      <Image
        source={require('./assets/qris.png')}
        style={{ width: qrW, height: qrH, borderRadius: 22, backgroundColor: '#fff' }}
        resizeMode="contain"
        accessibilityLabel="QRIS Yu Ngopi — scan untuk membayar"
      />
    </View>
  )

  const infoBlock = (
    <View key="info" style={[styles.payInfo, portrait ? styles.payInfoFull : styles.payInfoFlex]}>
      <View style={styles.paySaved}>
        <Icon name="check" size={18} color="#3d6b2a" />
        <Text style={styles.paySavedText}>Pesanan tersimpan</Text>
      </View>
      <Text style={styles.payLabel}>Total yang harus dibayar</Text>
      <Text
        style={[styles.payAmount, { fontSize: amountSize, lineHeight: amountSize * 1.1 }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityLiveRegion="polite"
      >
        {rupiah(payment.total)}
      </Text>
      <Text style={styles.payOrder}>{payment.name}</Text>
      <View style={styles.payList}>
        {payment.items
          .filter((i) => i.amount > 0)
          .map((i) => (
            <View key={i.key} style={styles.payRow}>
              <Text style={styles.payRowText}>
                {i.label} <Text style={styles.payRowDetail}>{i.detail}</Text>
              </Text>
              <Text style={styles.payRowText}>{rupiah(i.amount)}</Text>
            </View>
          ))}
      </View>
      <Text style={styles.payHint}>
        Scan QRIS, lalu masukkan nominal{' '}
        <Text style={styles.payHintStrong}>{rupiah(payment.total)}</Text>
      </Text>
      <Pressable
        onPress={onDone}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.btn,
          styles.btnPrimary,
          styles.payDone,
          pressed && styles.btnPressed,
        ]}
      >
        <Text style={[styles.btnPrimaryText, { fontSize: 22 }]}>Selesai</Text>
      </Pressable>
    </View>
  )

  return (
    <View style={styles.payRoot}>
      <ScrollView
        style={styles.payRoot}
        contentContainerStyle={[
          styles.payContent,
          {
            flexDirection: portrait ? 'column' : 'row',
            paddingTop: insets.top + padV,
            paddingBottom: insets.bottom + padV,
            paddingLeft: insets.left + padH,
            paddingRight: insets.right + padH,
            gap: portrait ? 18 : Math.min(48, Math.max(20, width * 0.03)),
          },
        ]}
        scrollEnabled={portrait}
      >
        {/* Landscape: QR di kiri, nominal di kanan. Portrait: nominal di atas, QR di bawah. */}
        {portrait ? [infoBlock, qrBlock] : [qrBlock, infoBlock]}
      </ScrollView>
      <Toast toast={toast} onClose={onToastClose} insets={insets} />
    </View>
  )
}

// Indikator antrean sync (kecil). Kasir tidak perlu bertindak; kalau angkanya
// menumpuk berhari-hari berarti koneksi/konfigurasi tablet bermasalah.
function SyncBadge({ sync }) {
  const { pending, rejected, syncing } = sync
  if (!syncConfigured) {
    return (
      <Text style={styles.syncText}>
        Sync belum diatur{pending > 0 ? ` · ${pending} tersimpan lokal` : ''}
      </Text>
    )
  }
  if (rejected > 0) {
    return (
      <Text style={[styles.syncText, styles.syncBad]}>
        {rejected} transaksi ditolak server
        {pending > 0 ? ` · ${pending} menunggu` : ''}
      </Text>
    )
  }
  if (pending > 0) {
    return (
      <Text style={styles.syncText}>
        {syncing ? 'Mengirim… ' : ''}
        {pending} transaksi belum terkirim
      </Text>
    )
  }
  return null
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  })
  const ready = fontsLoaded || !!fontError

  useEffect(() => {
    if (ready) SplashScreen.hide()
  }, [ready])

  if (!ready) return null

  return (
    <SafeAreaProvider>
      <StatusBar hidden />
      <Kiosk />
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream },
  // Kanvas dioptimalkan untuk iPad landscape (±1080–1194 × 810–834), tanpa scroll.
  kiosk: {
    flex: 1,
    width: '100%',
    maxWidth: 1180,
    alignSelf: 'center',
    gap: 14,
  },

  // ---------- Topbar ----------
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  brandMark: { width: 56, height: 56 },
  brandName: {
    fontFamily: fonts.display800,
    fontSize: 30,
    letterSpacing: -1,
    color: colors.espresso,
  },
  priceTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.espresso,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 999,
    ...shadow,
  },
  priceTagText: { fontFamily: fonts.body700, fontSize: 18, color: colors.foam },
  priceTagPressed: { transform: [{ scale: 0.96 }] },
  priceTagOff: { opacity: 0.45 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  syncText: { fontFamily: fonts.body600, fontSize: 12.5, color: colors.inkSoft },
  syncBad: { color: '#a4452a' },

  // ---------- Preset chips ----------
  chipsScroll: { flexGrow: 0, flexShrink: 0, overflow: 'visible' },
  chips: { gap: 10, paddingVertical: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.foam,
    overflow: 'hidden',
  },
  chipOn: {
    borderColor: colors.accent,
    shadowColor: colors.accent,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  chipPressed: { transform: [{ scale: 0.97 }] },
  chipText: { fontFamily: fonts.body700, fontSize: 14.5, color: colors.coffee },
  chipTextOn: { color: '#fff' },

  // ---------- Stage ----------
  stage: { flex: 1, flexDirection: 'row', gap: 16, minHeight: 0 },
  card: {
    backgroundColor: colors.foam,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius,
    padding: 20,
    ...shadow,
  },
  cardPreview: { flex: 0.82 },
  cardMix: { flex: 1 },

  // ---------- Stats ----------
  stats: { flexDirection: 'row', gap: 12, marginTop: 8 },
  stat: {
    flex: 1,
    backgroundColor: colors.cream2,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statCap: { fontFamily: fonts.body700, fontSize: 12.5, color: colors.coffeeSoft },
  statNum: {
    marginTop: 4,
    fontFamily: fonts.display700,
    fontSize: 20,
    color: colors.accent,
  },

  // ---------- Meter ----------
  meter: { marginTop: 12 },
  meterHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  meterLabel: { fontFamily: fonts.body700, fontSize: 13, color: colors.espresso },
  meterPct: { fontFamily: fonts.body700, fontSize: 13, color: colors.accent },
  meterTrack: {
    height: 12,
    borderRadius: 999,
    backgroundColor: '#ecdec8',
    overflow: 'hidden',
  },
  meterFill: { height: '100%', borderRadius: 999 },

  // ---------- Rincian harga ----------
  breakdown: {
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    borderStyle: 'dashed',
    gap: 3,
  },
  bdRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  bdLabelWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  bdLabel: { fontFamily: fonts.body600, fontSize: 12, color: colors.coffee },
  bdDetail: { fontFamily: fonts.body400, fontSize: 10.5, color: colors.inkSoft },
  bdAmount: { fontFamily: fonts.body600, fontSize: 12, color: colors.coffee },
  bdTotal: {
    marginTop: 3,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  bdTotalLabel: { fontFamily: fonts.body700, fontSize: 13, color: colors.espresso },
  bdTotalAmount: { fontFamily: fonts.body700, fontSize: 13, color: colors.accent },

  // ---------- Mixer ----------
  mixHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 10,
  },
  mixTitleWrap: { flexShrink: 1 },
  mixTitle: { fontFamily: fonts.display700, fontSize: 22, color: colors.espresso },
  mixSub: {
    marginTop: 2,
    fontFamily: fonts.body600,
    fontSize: 13,
    color: colors.coffeeSoft,
  },
  mixSide: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Progress total racikan (maks 200 ml)
  cap: { marginTop: 8, marginBottom: 4 },
  capHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 6,
  },
  capLabel: { fontFamily: fonts.body700, fontSize: 13, color: colors.espresso },
  capLabelFull: { color: colors.accent },
  capNum: { fontFamily: fonts.body600, fontSize: 13, color: colors.inkSoft },
  capNumStrong: { fontFamily: fonts.display800, fontSize: 17, color: colors.accent },
  capTrack: {
    height: 14,
    borderRadius: 999,
    backgroundColor: '#ecdec8',
    overflow: 'hidden',
  },
  capFill: { height: '100%', borderRadius: 999 },

  // ---------- Modal konfirmasi ----------
  modalBack: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(46, 28, 18, 0.55)',
  },
  modal: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.foam,
    borderRadius: radius,
    padding: 24,
  },
  modalTitle: { fontFamily: fonts.display800, fontSize: 24, color: colors.espresso },
  modalSub: {
    marginTop: 2,
    fontFamily: fonts.body600,
    fontSize: 15,
    color: colors.coffeeSoft,
  },
  modalList: {
    marginTop: 16,
    marginBottom: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
    borderStyle: 'dashed',
    gap: 6,
  },
  modalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  modalRowText: { fontFamily: fonts.body600, fontSize: 15, color: colors.coffee },
  modalRowDetail: { fontFamily: fonts.body400, fontSize: 12.5, color: colors.inkSoft },
  modalTotalRow: { marginTop: 6 },
  modalTotalLabel: { fontFamily: fonts.body700, fontSize: 19, color: colors.espresso },
  modalTotalAmount: { fontFamily: fonts.body700, fontSize: 19, color: colors.accent },
  modalActions: { flexDirection: 'row', gap: 12 },
  updateActions: { marginTop: 20 },
  btn: {
    flex: 1,
    minHeight: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  btnGhost: {
    backgroundColor: colors.cream2,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  btnGhostText: { fontFamily: fonts.body700, fontSize: 17, color: colors.coffee },
  btnPrimary: { backgroundColor: colors.accent },
  btnPrimaryText: { fontFamily: fonts.body700, fontSize: 17, color: '#fff' },
  btnPressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },

  // ---------- Layar bayar QRIS ----------
  payRoot: { flex: 1, backgroundColor: colors.cream },
  payContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  payInfo: { alignItems: 'center', gap: 8, minWidth: 0 },
  payInfoFlex: { flex: 1 },
  payInfoFull: { width: '100%' },
  paySaved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#e4f0da',
  },
  paySavedText: { fontFamily: fonts.body700, fontSize: 14, color: '#3d6b2a' },
  payLabel: {
    marginTop: 10,
    fontFamily: fonts.body700,
    fontSize: 24,
    color: colors.coffeeSoft,
    textAlign: 'center',
  },
  payAmount: {
    fontFamily: fonts.display800,
    letterSpacing: -3,
    color: colors.espresso,
    textAlign: 'center',
    alignSelf: 'stretch',
  },
  payOrder: {
    marginTop: 6,
    fontFamily: fonts.display700,
    fontSize: 26,
    color: colors.coffee,
    textAlign: 'center',
  },
  payList: {
    width: '100%',
    maxWidth: 420,
    marginTop: 6,
    marginBottom: 4,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
    borderStyle: 'dashed',
    gap: 4,
  },
  payRow: { flexDirection: 'row', justifyContent: 'space-between' },
  payRowText: { fontFamily: fonts.body600, fontSize: 15, color: colors.coffee },
  payRowDetail: { fontFamily: fonts.body400, fontSize: 12.5, color: colors.inkSoft },
  payHint: {
    marginTop: 6,
    maxWidth: 420,
    textAlign: 'center',
    fontFamily: fonts.body600,
    fontSize: 20,
    color: colors.inkSoft,
  },
  payHintStrong: { fontFamily: fonts.body700, color: colors.accent },
  payDone: { marginTop: 14, width: '100%', maxWidth: 420, minHeight: 68, flex: 0 },

  // ---------- Tombol navigasi Riwayat (sengaja halus) ----------
  histBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  histBtnPressed: { backgroundColor: colors.cream2 },
  histBtnText: { fontFamily: fonts.body700, fontSize: 13, color: colors.coffeeSoft },
  histDot: {
    position: 'absolute',
    top: 3,
    right: 5,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.accentSoft,
    borderWidth: 2,
    borderColor: colors.cream,
  },
  histDotBad: { backgroundColor: '#c0392b' },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.cream2,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  resetBtnPressed: { borderColor: colors.accent },
  resetText: { fontFamily: fonts.body700, fontSize: 13, color: colors.accent },
  mixer: { flex: 1, flexDirection: 'row', gap: 10, marginTop: 6, minHeight: 0 },
  mixFoot: {
    marginTop: 12,
    textAlign: 'center',
    fontFamily: fonts.body600,
    fontSize: 12,
    color: colors.inkSoft,
  },
})
