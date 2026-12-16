import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { toDeal } from './classify.mjs'
import { getText, httpGet } from './http.mjs'

export const SOURCE_URL = 'https://letaky.makro.cz/'

export function parseMakroValidity(text) {
  const match = /(\d{1,2})\.\s*(\d{1,2})\.\s*[–-]\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(text)
  if (!match) return null
  const [, startDay, startMonth, endDay, endMonth, year] = match
  const iso = (y, m, d) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  return {
    validFrom: iso(Number(startMonth) > Number(endMonth) ? Number(year) - 1 : year, startMonth, startDay),
    validTo: iso(year, endMonth, endDay),
  }
}

// Only include tiles whose printed price with VAT and price unit can both be matched unambiguously.
export function parseMakroPage(items, validity, url) {
  const quantities = items.filter((item) => /^•?\s*cena za\s+\d+\s*(?:kg|g|l|ml)\b/i.test(item.s))
  const offers = []
  for (const quantity of quantities) {
    if (items.some((item) => /^PLATNOST\b/i.test(item.s) &&
      item.x >= quantity.x && item.x - quantity.x < 185 && item.y > quantity.y && item.y - quantity.y < 180)) continue
    const titles = items.filter((item) => Math.abs(item.x - quantity.x) < 3 &&
      item.y > quantity.y && item.y - quantity.y < 65 && item.h >= 10 && item.h <= 16 &&
      /\p{L}/u.test(item.s) && item.s === item.s.toLocaleUpperCase('cs-CZ'))
      .sort((a, b) => b.y - a.y)
    const cents = items.filter((item) => /^\d{2}\s*\*$/.test(item.s) &&
      item.x > quantity.x && item.x - quantity.x < 165 && Math.abs(item.y - quantity.y) < 35)
    if (!titles.length || cents.length !== 1) continue
    const integers = items.filter((item) => /^\d+$/.test(item.s.trim()) && item.h >= 10 && item.h <= 17 &&
      item.x < cents[0].x && cents[0].x - item.x < 30 && Math.abs(item.y - cents[0].y) < 8)
    if (integers.length !== 1) continue
    const price = Number(`${integers[0].s.trim()}.${cents[0].s.replace(/\D/g, '')}`)
    const packaging = items.find((item) => Math.abs(item.x - quantity.x) < 3 &&
      item.y > quantity.y && item.y - quantity.y < 40 && /^•?\s*bal\.:/i.test(item.s))
    offers.push({
      store: 'makro',
      name: titles.map((item) => item.s).join(' '),
      detail: [packaging?.s.replace(/^•\s*/, ''), 'Cena s DPH; pro nákup je nutná registrace Makro.'].filter(Boolean).join(' · '),
      quantityText: quantity.s,
      packageText: quantity.s.replace(/^•\s*/, ''),
      price,
      validFrom: validity.validFrom,
      validTo: validity.validTo,
      url,
      estimated: true,
    })
  }
  return offers
}

export async function scrapeMakro() {
  const viewer = await getText(SOURCE_URL)
  const pdfUrl = /"downloadPdfUrl":("(?:[^"\\]|\\.)*")/.exec(viewer)?.[1]
  if (!pdfUrl) throw new Error('Veřejný leták Makro nenabízí PDF.')
  const pdf = await httpGet(JSON.parse(pdfUrl), { accept: 'application/pdf' })
  if (pdf.status !== 200) throw new Error(`PDF letáku Makro vrátilo HTTP ${pdf.status}.`)
  const document = await getDocument({ data: new Uint8Array(pdf.body), verbosity: 0 }).promise
  const pages = []
  for (let number = 1; number <= document.numPages; number++) {
    const page = await document.getPage(number)
    const content = await page.getTextContent()
    pages.push(content.items.filter((item) => item.str?.trim()).map((item) => ({
      s: item.str.trim(), x: item.transform[4], y: item.transform[5],
      h: Math.hypot(item.transform[2], item.transform[3]),
    })))
  }
  const validity = parseMakroValidity(pages[0]?.map((item) => item.s).join(' ') ?? '')
  if (!validity) throw new Error('V letáku Makro chybí rozpoznatelná platnost.')
  const offers = pages.flatMap((items, index) => parseMakroPage(items, validity, `${SOURCE_URL}page/${index + 1}`))
  return { offersSeen: offers.length, deals: offers.map(toDeal).filter(Boolean) }
}
