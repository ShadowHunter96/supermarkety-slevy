import { toDeal } from './classify.mjs'
import { getText } from './http.mjs'
import { setTimeout as sleep } from 'node:timers/promises'

const BASE = 'https://www.lidl.cz'
export const SOURCE_URL = `${BASE}/c/potraviny-a-napoje/s10068374`

// Category pages list current and upcoming offers. robots.txt forbids the search and paging URLs,
// so only these plain category pages are read.
const CATEGORY_SLUGS = /^\/h\/(maso|ryby|syry-mlecne|pekarna|oleje|mrazene)/
const REQUEST_PAUSE_MS = 400

function decodeAttribute(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

function pragueDate(epochSeconds) {
  if (!Number.isFinite(epochSeconds)) return null
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format(new Date(epochSeconds * 1000))
}

function discountPercent(product) {
  const regional = Object.values(product.regionsPrices ?? {})[0]?.currentPrice?.discount
  for (const discount of [product.price?.discount, regional]) {
    if (discount?.percentageDiscount > 0) return discount.percentageDiscount
    const printed = /(\d{1,2})\s?%/.exec(discount?.discountText ?? '')
    if (printed) return Number(printed[1])
  }
  return null
}

/** Offers embedded in a category page as `data-grid-data` JSON attributes. */
export function parseLidlPage(html) {
  return [...html.matchAll(/data-grid-data="([^"]*)"/g)].map((match) => {
    const product = JSON.parse(decodeAttribute(match[1]))
    const price = product.price ?? {}
    // "1 kg = 99,60 Kč" is a unit price, not the package size.
    const basePrice = price.basePrice?.text?.includes('=') ? null : price.basePrice?.text
    const packageText = price.packaging?.text ?? basePrice ?? ''
    return {
      store: 'lidl',
      name: (product.fullTitle ?? product.title ?? '').replace(/^[-–\s]+/, ''),
      detail: (product.keyfacts?.description ?? '').replace(/<[^>]+>/g, ' '),
      quantityText: packageText,
      packageText,
      price: price.price,
      oldPrice: price.oldPrice ?? null,
      discountPercent: discountPercent(product),
      loyaltyPrice: product.lidlPlus?.[0]?.price?.price ?? null,
      validFrom: pragueDate(product.storeStartDate),
      validTo: pragueDate(product.storeEndDate),
      url: BASE + (product.canonicalUrl ?? ''),
    }
  })
}

export async function scrapeLidl() {
  const overview = await getText(SOURCE_URL)
  const pages = [...new Set([...overview.matchAll(/href="(\/h\/[^"?#]+)"/g)].map((match) => match[1]))]
    .filter((path) => CATEGORY_SLUGS.test(path))
  if (pages.length === 0) throw new Error('Na stránce Lidlu nejsou odkazy na kategorie potravin.')

  const offers = []
  for (const path of pages) {
    await sleep(REQUEST_PAUSE_MS)
    offers.push(...parseLidlPage(await getText(BASE + path)))
  }
  return { offersSeen: offers.length, deals: offers.map(toDeal).filter(Boolean) }
}
