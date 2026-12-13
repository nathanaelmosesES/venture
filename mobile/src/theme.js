// Warna & font — dipindahkan 1:1 dari variabel CSS versi web (src/index.css).
export const colors = {
  espresso: '#2e1c12',
  coffee: '#6f4e37',
  coffeeSoft: '#8a6a4f',
  caramel: '#c19a6b',
  latte: '#e6d2b5',
  cream: '#f6ecdd',
  cream2: '#fbf5ea',
  foam: '#fffaf2',
  accent: '#b5643c',
  accentSoft: '#d98b5f',
  ink: '#3a2a1e',
  inkSoft: '#7a6656',
  line: '#e7d7c1',
}

// React Native tidak memakai fontWeight untuk font kustom — tiap bobot = satu family.
// (Bricolage 900 & Space Grotesk 800 tidak tersedia di Google Fonts -> 800 / 700.)
export const fonts = {
  display700: 'BricolageGrotesque_700Bold',
  display800: 'BricolageGrotesque_800ExtraBold',
  body400: 'SpaceGrotesk_400Regular',
  body500: 'SpaceGrotesk_500Medium',
  body600: 'SpaceGrotesk_600SemiBold',
  body700: 'SpaceGrotesk_700Bold',
}

export const radius = 22

// Bayangan lembut khas kartu (iOS shadow* + Android elevation).
export const shadow = {
  shadowColor: 'rgb(70, 45, 25)',
  shadowOffset: { width: 0, height: 14 },
  shadowOpacity: 0.28,
  shadowRadius: 22,
  elevation: 8,
}
