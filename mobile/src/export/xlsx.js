// Pembuat file Excel (.xlsx) minimal untuk riwayat transaksi. Dipakai bersama oleh
// web dan mobile (file ini identik di kedua proyek). Hanya butuh `fflate` untuk zip.
//
// Hasil: Uint8Array berisi 2 sheet:
//   "Transaksi" - satu baris per transaksi (Total berupa ANGKA, bisa di-SUM di Excel)
//   "Ringkasan" - total omzet, jumlah per status, dan penjualan per jenis pesanan
import { strToU8, zipSync } from 'fflate'
import { fmtStamp, STATUS_LABEL } from '../utils/format.js'

// Karakter kontrol XML 1.0 yang tidak boleh ada (Excel menganggap file rusak).
// eslint-disable-next-line no-control-regex
const ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g
const esc = (s) =>
  String(s)
    .replace(ILLEGAL, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

// 0 -> A, 25 -> Z, 26 -> AA
function colName(i) {
  let n = i + 1
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

// Style index (lihat styles.xml di bawah): 0 biasa, 1 header, 2 angka ribuan, 3 tebal
const S_HEADER = 1
const S_NUM = 2
const S_BOLD = 3

function cell(ref, v, style = 0) {
  const s = style ? ` s="${style}"` : ''
  if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`
  if (v === null || v === undefined || v === '') return `<c r="${ref}"${s}/>`
  // inlineStr = selalu teks (tidak pernah dievaluasi sebagai rumus, aman dari "=...").
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`
}

// rows: array of array of (value | { v, s })
function sheetXml(rows, { widths, freezeHeader = false, filter = false } = {}) {
  const sd = rows
    .map((row, r) => {
      const cells = row
        .map((c, i) => {
          const o = c !== null && typeof c === 'object' ? c : { v: c }
          return cell(`${colName(i)}${r + 1}`, o.v, o.s || 0)
        })
        .join('')
      return `<row r="${r + 1}">${cells}</row>`
    })
    .join('')
  const lastCol = colName(Math.max(0, (rows[0]?.length || 1) - 1))
  const view = freezeHeader
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : ''
  const cols = widths
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : ''
  const af = filter && rows.length > 1 ? `<autoFilter ref="A1:${lastCol}${rows.length}"/>` : ''
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `${view}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${sd}</sheetData>${af}</worksheet>`
  )
}

const STYLES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFF6ECDD"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="4">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
  '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '</cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '</styleSheet>'

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)

export function buildTransactionsXlsx(transactions, now = new Date()) {
  // Urut dari yang paling lama ke terbaru (kronologis).
  const txs = [...transactions].sort((a, b) =>
    String(a.createdAt).localeCompare(String(b.createdAt)),
  )

  const header = [
    'No',
    'Tanggal & jam',
    'Pesanan',
    'Espresso (ml)',
    'Susu (ml)',
    'Gula (ml)',
    'Air (ml)',
    'Total (Rp)',
    'Status sync',
    'Waktu sync',
    'Keterangan',
    'ID transaksi',
  ].map((v) => ({ v, s: S_HEADER }))

  const rows = [header]
  txs.forEach((t, i) => {
    const lv = t.levels || {}
    rows.push([
      i + 1,
      fmtStamp(t.createdAt),
      t.preset || '',
      num(lv.espresso),
      num(lv.susu),
      num(lv.gula),
      num(lv.air),
      { v: num(t.total), s: S_NUM },
      STATUS_LABEL[t.status] || String(t.status || ''),
      t.syncedAt ? fmtStamp(t.syncedAt) : '',
      t.status === 'rejected' ? t.error || '' : '',
      t.id || '',
    ])
  })

  // ---- Ringkasan ----
  const by = { pending: 0, synced: 0, rejected: 0 }
  let omzet = 0
  const perPesanan = new Map()
  for (const t of txs) {
    if (t.status in by) by[t.status] += 1
    omzet += num(t.total)
    const key = t.preset || '-'
    const cur = perPesanan.get(key) || { n: 0, sum: 0 }
    cur.n += 1
    cur.sum += num(t.total)
    perPesanan.set(key, cur)
  }
  const summary = [
    [{ v: 'Ringkasan Transaksi Yu Ngopi', s: S_BOLD }, ''],
    ['Diekspor pada', fmtStamp(now.toISOString())],
    ['', ''],
    [{ v: 'Jumlah transaksi', s: S_BOLD }, { v: txs.length, s: S_NUM }],
    [{ v: 'Total omzet (Rp)', s: S_BOLD }, { v: omzet, s: S_NUM }],
    ['Tersinkron', { v: by.synced, s: S_NUM }],
    ['Belum terkirim', { v: by.pending, s: S_NUM }],
    ['Ditolak server', { v: by.rejected, s: S_NUM }],
    ['', ''],
    [
      { v: 'Pesanan', s: S_HEADER },
      { v: 'Jumlah', s: S_HEADER },
      { v: 'Omzet (Rp)', s: S_HEADER },
    ],
    ...[...perPesanan.entries()]
      .sort((a, b) => b[1].sum - a[1].sum)
      .map(([name, x]) => [name, { v: x.n, s: S_NUM }, { v: x.sum, s: S_NUM }]),
  ]

  const files = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    ),
    'xl/workbook.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Transaksi" sheetId="1" r:id="rId1"/><sheet name="Ringkasan" sheetId="2" r:id="rId2"/></sheets>' +
        '</workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>',
    ),
    'xl/styles.xml': strToU8(STYLES_XML),
    'xl/worksheets/sheet1.xml': strToU8(
      sheetXml(rows, {
        widths: [6, 20, 24, 14, 11, 11, 11, 14, 16, 20, 36, 38],
        freezeHeader: true,
        filter: true,
      }),
    ),
    'xl/worksheets/sheet2.xml': strToU8(sheetXml(summary, { widths: [30, 22, 16] })),
  }

  return zipSync(files, { level: 6 })
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// Nama file: yu-ngopi-transaksi-2026-11-21.xlsx (tanggal lokal)
export function xlsxFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `yu-ngopi-transaksi-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.xlsx`
}
