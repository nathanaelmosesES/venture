// Mengirim file ke share sheet Android/iOS (simpan ke Drive/File, kirim via WhatsApp/email).
// Web memakai unduhan browser (lihat src/export/download.js di proyek web).
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

export async function shareFile(bytes, fileName, mimeType, dialogTitle) {
  // Cache dipakai karena file ini sementara; kalau sudah ada, ditimpa.
  const file = new File(Paths.cache, fileName)
  file.create({ overwrite: true })
  await file.write(bytes)

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Berbagi file tidak tersedia di perangkat ini')
  }
  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle,
    UTI: 'org.openxmlformats.spreadsheetml.sheet', // iOS
  })
}
