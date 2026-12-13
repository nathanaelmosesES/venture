import { useEffect, useRef } from 'react'
import { Animated, Easing, StyleSheet, Text, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { tasteNote, totalMl } from '../utils/coffee'
import { CUP_MAX_ML } from '../data/menu'
import { colors, fonts } from '../theme'

const LAYER_COLORS = {
  espresso: ['#4a2f1c', '#2e1c12'],
  air: ['#7c5636', '#5f3f26'],
  susu: ['#f3e7d4', '#e4d0b3'],
}

// Satu layer isi gelas; tingginya beranimasi halus (0.45s) saat racikan berubah.
function Layer({ kind, pct }) {
  const anim = useRef(new Animated.Value(pct)).current
  useEffect(() => {
    Animated.timing(anim, {
      toValue: pct,
      duration: 450,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false, // height tidak didukung native driver
    }).start()
  }, [pct, anim])

  const height = anim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
    extrapolate: 'clamp',
  })

  return (
    <Animated.View style={{ width: '100%', height, overflow: 'hidden' }}>
      <LinearGradient colors={LAYER_COLORS[kind]} style={StyleSheet.absoluteFill} />
    </Animated.View>
  )
}

// Uap panas — 3 garis naik berulang.
function Steam() {
  const anims = useRef([0, 1, 2].map(() => new Animated.Value(0))).current
  useEffect(() => {
    const loops = anims.map((a, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 600),
          Animated.timing(a, {
            toValue: 1,
            duration: 3000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ),
    )
    loops.forEach((l) => l.start())
    return () => loops.forEach((l) => l.stop())
  }, [anims])

  return (
    <View style={styles.steam} pointerEvents="none">
      {anims.map((a, i) => (
        <Animated.View
          key={i}
          style={[
            styles.steamLine,
            {
              opacity: a.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.7, 0] }),
              transform: [
                { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [6, -16] }) },
                { scaleX: a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  )
}

// Tinggi tiap layer = ml / 200 ml (kapasitas gelas), jadi gelas terlihat penuh
// persis saat total mencapai batas. Gula larut, tidak jadi layer.
export default function CupPreview({ levels, name, glassHeight = 182 }) {
  const pct = (ml) => (ml / CUP_MAX_ML) * 100
  const hasLiquid = totalMl(levels) > 0

  return (
    <View style={styles.wrap}>
      <View style={styles.cup}>
        {hasLiquid && <Steam />}
        <View style={[styles.glass, { height: glassHeight }]}>
          <LinearGradient
            colors={['rgba(255,255,255,0.55)', 'rgba(255,255,255,0.12)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.liquid}>
            {levels.susu > 0 && <Layer kind="susu" pct={pct(levels.susu)} />}
            {levels.air > 0 && <Layer kind="air" pct={pct(levels.air)} />}
            {levels.espresso > 0 && <Layer kind="espresso" pct={pct(levels.espresso)} />}
          </View>
        </View>
        <View style={styles.base} />
      </View>
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.note}>{tasteNote(levels)}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingTop: 8, paddingBottom: 4 },
  cup: { alignItems: 'center' },
  glass: {
    width: 122,
    borderWidth: 3,
    borderTopWidth: 0,
    borderColor: '#efe1cd',
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  liquid: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: 6,
    bottom: 8,
    flexDirection: 'column',
    justifyContent: 'flex-end',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
  },
  base: {
    width: 104,
    height: 12,
    backgroundColor: '#e2d1b8',
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    shadowColor: 'rgb(90, 55, 25)',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  name: { marginTop: 14, fontFamily: fonts.display700, fontSize: 21, color: colors.espresso },
  note: {
    marginTop: 2,
    fontFamily: fonts.body600,
    fontSize: 13,
    color: colors.coffeeSoft,
    textTransform: 'capitalize',
  },
  steam: { position: 'absolute', top: -24, flexDirection: 'row', gap: 13, zIndex: 2 },
  steamLine: {
    width: 6,
    height: 24,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
})
