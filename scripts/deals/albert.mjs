import { parseLeafletPage, parseLeafletValidity } from './albertLayout.mjs'
import { toDeal } from './classify.mjs'
import { getText, httpGet } from './http.mjs'
import { readPdfPages } from './pdf.mjs'

export const SOURCE_URL = 'https://www.albert.cz/aktualni-letaky'
const LEAFLET_HOST = 'https://letaky.albert.cz'

function describe(description) {
  return description.split('•').map((part) => part.trim()).filter(Boolean).join(', ')
}

/**
 * Albert publishes offers only as a PDF leaflet (its online shop closed in 2025), so prices are
 * read from the leaflet's text layout; see albertLayout.mjs.
 */
export async function scrapeAlbert() {
  const overview = await getText(SOURCE_URL)
  const slug = /letaky\.albert\.cz\/(\d+hm_akcni_letak)\b/.exec(overview)?.[1]
  if (!slug) throw new Error('Na webu Albertu není odkaz na aktuální leták hypermarketů.')

  const leafletUrl = `${LEAFLET_HOST}/${slug}`
  const viewer = await getText(`${leafletUrl}/`)
  const pdfUrl = /"downloadPdfUrl":("(?:[^"\\]|\\.)*")/.exec(viewer)?.[1]
  if (!pdfUrl) throw new Error('Leták Albertu nenabízí PDF ke stažení.')
  const pdf = await httpGet(JSON.parse(pdfUrl), { accept: 'application/pdf' })
  if (pdf.status !== 200) throw new Error(`PDF letáku Albertu vrátilo HTTP ${pdf.status}.`)

  const pages = await readPdfPages(pdf.body)
  const validity = parseLeafletValidity(pages[0]?.items.map((item) => item.s).join(' '))
  const offers = pages.flatMap((page) => parseLeafletPage(page.items).map((offer) => ({
    store: 'albert',
    name: offer.name,
    detail: describe(offer.description),
    quantityText: offer.description,
    price: offer.price,
    oldPrice: offer.oldPrice,
    discountPercent: offer.discountPercent,
    loyaltyPrice: offer.appPrice,
    validFrom: offer.validFrom ?? validity?.validFrom ?? null,
    validTo: offer.validTo ?? validity?.validTo ?? null,
    url: `${leafletUrl}/page/${page.number}`,
    // Without a printed unit price the price was matched to the product by position only.
    estimated: !offer.verified,
  })))
  return { offersSeen: offers.length, deals: offers.map(toDeal).filter(Boolean) }
}
