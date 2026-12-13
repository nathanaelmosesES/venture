import { useMemo, useRef, useState } from 'react'
import { PanResponder, StyleSheet, Text, View } from 'react-native'
import Icon from './Icon'
import { colors, fonts } from '../theme'

const THUMB_H = 16
const END = 26 // setengah lebar bar: jalur thumb = tinggi bar dikurangi 2*END
const clamp01 = (v) => Math.max(0, Math.min(1, v))

// Slider vertikal 10 langkah (snap) dalam ml. Nilai mentah dari sentuhan dikirim
// ke onChange; pembulatan ke langkah, batas max bar, dan batas total 200 ml
// ditangani setIngredient() — di sini hanya menggambar nilai yang diterima, jadi
// saat batas tercapai thumb berhenti dan bahan lain tidak ikut berubah.
export default function VerticalSlider({ ingredient, value, onChange }) {
  const { key, label, icon, fill, hint, max } = ingredient
  const [barH, setBarH] = useState(0)

  // Ref supaya PanResponder (dibuat sekali) selalu membaca nilai terbaru.
  const live = useRef({ onChange, barH, key, max })
  live.current = { onChange, barH, key, max }
  const startY = useRef(0)

  const emit = (y) => {
    const { onChange: cb, barH: h, key: k, max: m } = live.current
    const travel = h - 2 * END
    if (travel <= 0) return
    // y diukur dari atas; 0 ml di bawah, max di atas (titik tengah thumb).
    const frac = clamp01((h - y - END) / travel)
    cb(k, frac * m)
  }

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          startY.current = e.nativeEvent.locationY
          emit(startY.current)
        },
        // Relatif terhadap titik awal -> stabil walau locationY bergeser.
        onPanResponderMove: (_, g) => emit(startY.current + g.dy),
      }),
    [],
  )

  const frac = max > 0 ? value / max : 0
  const pos = END + frac * Math.max(0, barH - 2 * END) // tinggi dari bawah
  const step = ingredient.step

  return (
    <View style={styles.vsl}>
      <Text style={styles.val}>
        {value}
        <Text style={styles.unit}> ml</Text>
      </Text>

      <View
        style={styles.bar}
        onLayout={(e) => setBarH(e.nativeEvent.layout.height)}
        {...pan.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max, now: value, text: `${value} ml` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          onChange(key, value + (e.nativeEvent.actionName === 'increment' ? step : -step))
        }
      >
        <View
          pointerEvents="none"
          style={[styles.fill, { height: value === 0 ? 0 : pos, backgroundColor: fill }]}
        />
        <View pointerEvents="none" style={[styles.thumb, { bottom: pos - THUMB_H / 2 }]} />
      </View>

      <View style={styles.foot}>
        <Icon name={icon} size={22} color={fill} />
        <Text style={styles.name}>{label}</Text>
        <Text style={styles.max}>maks {max} ml</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  vsl: {
    flex: 1,
    backgroundColor: colors.cream2,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  val: {
    fontFamily: fonts.display800,
    fontSize: 20,
    color: colors.espresso,
    marginBottom: 10,
  },
  unit: { fontFamily: fonts.display700, fontSize: 12, color: colors.accent },
  bar: {
    flex: 1,
    width: 52,
    minHeight: 120,
    borderRadius: 26,
    backgroundColor: '#ecdec8',
    overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  thumb: {
    position: 'absolute',
    left: 3,
    width: 46,
    height: THUMB_H,
    borderRadius: 10,
    backgroundColor: colors.foam,
    borderWidth: 2.5,
    borderColor: colors.accent,
    shadowColor: 'rgb(90, 55, 25)',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 3,
  },
  foot: { alignItems: 'center', gap: 2, marginTop: 12 },
  name: { fontFamily: fonts.body700, fontSize: 14, color: colors.espresso },
  max: { fontFamily: fonts.body700, fontSize: 11.5, color: colors.accent },
  hint: {
    fontFamily: fonts.body400,
    fontSize: 10.5,
    color: colors.inkSoft,
    lineHeight: 13,
    textAlign: 'center',
  },
})
