import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import * as Updates from 'expo-updates'

const CHECK_EVERY_MS = 2 * 60 * 1000 // periksa update tiap 2 menit (+ saat app dibuka/aktif)
const POLL_MS = 3 * 1000 // evaluasi "tampilkan dialog / muat ulang?" tiap 3 detik
const SNOOZE_MS = 5 * 60 * 1000 // tombol "Nanti" menunda dialog 5 menit

// Update OTA (EAS Update) untuk tablet kiosk.
// 1. Memeriksa update saat app dibuka, saat kembali aktif, dan tiap 2 menit.
// 2. Begitu ada, update diunduh di latar belakang lalu `prompt` menjadi true ->
//    layar menampilkan dialog "Update sekarang / Nanti".
// 3. Cadangan untuk tablet tanpa pengawasan: kalau tidak disentuh (canReload true,
//    mis. menganggur >= 90 detik) update langsung dimuat ulang tanpa menunggu.
// Data transaksi ada di SQLite, jadi muat ulang tidak menghilangkan apa pun.
//
// Di Expo Go / mode dev, Updates.isEnabled = false -> hook ini diam saja.
// `checkAutomatically` di app.json = NEVER; semua pemeriksaan dilakukan di sini.
export default function useAutoUpdate({ canReloadRef, canPromptRef }) {
  const [prompt, setPrompt] = useState(false)
  const controls = useRef({ apply: () => {}, snooze: () => {} })

  useEffect(() => {
    if (!Updates.isEnabled) return undefined

    let busy = false
    let pending = false // update sudah diunduh, menunggu dimuat ulang
    let stopped = false
    let snoozeUntil = 0

    const check = async () => {
      if (busy || pending) return
      busy = true
      try {
        const res = await Updates.checkForUpdateAsync()
        if (res.isAvailable) {
          await Updates.fetchUpdateAsync()
          if (!stopped) pending = true
        }
      } catch {
        // offline / server error: normal, coba lagi di putaran berikutnya
      } finally {
        busy = false
      }
    }

    const reload = () => {
      pending = false
      setPrompt(false)
      Updates.reloadAsync().catch(() => {
        pending = true // gagal memuat ulang: coba lagi nanti
      })
    }

    controls.current = {
      apply: reload,
      snooze: () => {
        snoozeUntil = Date.now() + SNOOZE_MS
        setPrompt(false)
      },
    }

    check()
    const checkTimer = setInterval(check, CHECK_EVERY_MS)
    const pollTimer = setInterval(() => {
      if (!pending) return
      if (canReloadRef.current()) return reload() // menganggur: langsung muat ulang
      setPrompt(Date.now() >= snoozeUntil && canPromptRef.current())
    }, POLL_MS)
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check()
    })

    return () => {
      stopped = true
      clearInterval(checkTimer)
      clearInterval(pollTimer)
      sub.remove()
    }
  }, [canReloadRef, canPromptRef])

  return {
    prompt,
    apply: () => controls.current.apply(),
    snooze: () => controls.current.snooze(),
  }
}
