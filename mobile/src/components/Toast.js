import { Pressable, StyleSheet, Text, View } from 'react-native'
import Icon from './Icon'
import { colors, fonts, shadow } from '../theme'

// Toast kanan-atas yang bisa ditutup dengan X. Dirender di setiap lapisan layar
// (utama, layar bayar, riwayat) karena Modal React Native menutupi view di belakangnya.
export default function Toast({ toast, onClose, insets }) {
  if (!toast) return null
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { top: (insets?.top || 0) + 16, right: (insets?.right || 0) + 16 },
      ]}
    >
      {/* box-none: ketukan menembus badan toast ke tombol di bawahnya (Riwayat/harga/tutup);
          hanya tombol X yang menangkap sentuhan. */}
      <View
        pointerEvents="box-none"
        style={[styles.toast, !toast.ok && styles.err]}
        accessibilityLiveRegion="polite"
      >
        {toast.ok && <Icon name="check" size={18} color={colors.foam} />}
        <Text style={styles.text}>{toast.text}</Text>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Tutup pemberitahuan"
          style={({ pressed }) => [styles.x, pressed && styles.xPressed]}
        >
          <Icon name="close" size={16} color={colors.foam} />
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', zIndex: 100, maxWidth: '90%', alignItems: 'flex-end' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.espresso,
    paddingVertical: 10,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: 16,
    ...shadow,
  },
  err: { backgroundColor: '#a4452a' },
  text: { flexShrink: 1, fontFamily: fonts.body700, fontSize: 15, color: colors.foam },
  x: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  xPressed: { backgroundColor: 'rgba(255,255,255,0.28)' },
})
