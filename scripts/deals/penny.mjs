import { toDeal } from './classify.mjs'
import { getText, httpGet } from './http.mjs'
import { readPdfPages } from './pdf.mjs'
import { parsePennyLeafletPage, parsePennyValidity } from './pennyLeaflet.mjs'

export const SOURCE_URL = 'https://www.penny.cz/category/vsechny-akce-99000000'
const LEAFLETS_URL = 'https://www.penny.cz/letaky'
const LEAFLET_HOST = 'https://files.rewe.co.at/PennyIntLeaflet/CZ'

// Nuxt serializes its server-rendered state as an array of references.
function decodeNuxt(values, index, cache = new Map()) {
  if (index < 0) return null
  if (cache.has(index)) return cache.get(index)
  const value = values[index]
  if (Array.isArray(value)) {
    if (typeof value[0] === 'string') {
      if (!['ShallowReactive', 'Reactive', 'Ref', 'EmptyRef'].includes(value[0])) {
        throw new Error(`Neznámý typ dat Penny: ${value[0]}`)
      }
      return decodeNuxt(values, value[1], cache)
    }
    const result = []
    cache.set(index, result)
    value.forEach((item) => result.push(decodeNuxt(values, item, cache)))
    return result
  }
  if (value && typeof value === 'object') {
    const result = {}
    cache.set(index, result)
    for (const [key, item] of Object.entries(value)) result[key] = decodeNuxt(values, item, cache)
    return result
  }
  return value
}

export function parsePennyPage(html) {
  const match = /<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)<\/script>/s.exec(html)
  if (!match) throw new Error('Na stránce Penny chybí data nabídek.')
  const values = JSON.parse(match[1])
  const rootIndex = values[0]?.[1]
  const dataIndex = values[values[rootIndex]?.data]?.[1]
  const entry = Object.entries(values[dataIndex] ?? {}).find(([key]) =>
    key.startsWith('page-with-products-/api/product-discovery/categories/vsechny-akce-99000000/products-'))
  const data = entry ? decodeNuxt(values, entry[1]) : null
  if (!data || !Array.isArray(data.products) || !Number.isInteger(data.pages) || data.pages < 1) {
    throw new Error('Stránkování nabídek Penny má neočekávaný formát.')
  }
  return data
}

export function pennyOffer(product) {
  const units = { gr: 'g', kg: 'kg', ml: 'ml', lt: 'l', l: 'l' }
  const unit = units[product.volumeLabelKey]
  const quantity = unit && product.amount ? `${product.amount} ${unit}` : ''
  const price = product.price ?? {}
  return {
    store: 'penny',
    name: product.name ?? '',
    detail: product.descriptionShort ?? '',
    quantityText: quantity,
    packageText: quantity,
    price: price.regular?.value / 100,
    oldPrice: price.crossed / 100,
    discountPercent: price.discountPercentage < 0 ? -price.discountPercentage : null,
    loyaltyPrice: price.loyalty?.value / 100,
    validFrom: price.validityStart ?? null,
    validTo: price.validityEnd ?? null,
    url: product.slug ? `https://www.penny.cz/products/${encodeURIComponent(product.slug)}` : SOURCE_URL,
  }
}

/** Folder names of the leaflets linked from penny.cz/letaky, such as "09_12_2026_ls". */
export function pennyLeafletFolders(html) {
  const folders = [...html.matchAll(/PennyIntLeaflet(?:\/|\\u002F)CZ(?:\/|\\u002F)(\d{2}_\d{2}_\d{4}_ls)\b/g)].map((match) => match[1])
  return [...new Set(folders)]
}

/** Validity of each page: the page's own dates when it states one range, else the leaflet's usual range. */
export function pennyPageValidity(pages, folder) {
  const [, day, month, year] = /^(\d{2})_(\d{2})_(\d{4})/.exec(folder)
  const perPage = pages.map((page) => parsePennyValidity(page.items.map((item) => item.s).join(' '), year))
  const counts = new Map()
  for (const ranges of perPage) for (const range of ranges) {
    const key = `${range.validFrom}|${range.validTo}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const usual = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0].split('|')
  const start = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  const fallback = { validFrom: start.toISOString().slice(0, 10), validTo: new Date(start.getTime() + 6 * 86400000).toISOString().slice(0, 10) }
  const leaflet = usual ? { validFrom: usual[0], validTo: usual[1] } : fallback
  return perPage.map((ranges) => ranges.length === 1 ? ranges[0] : leaflet)
}

/**
 * The printed leaflet holds many more offers than the online list (meat and fish often only there).
 * It has no machine-readable prices, so they are read from the PDF's text layout; see pennyLeaflet.mjs.
 */
export async function scrapePennyLeaflets() {
  const folders = pennyLeafletFolders(await getText(LEAFLETS_URL))
  if (folders.length === 0) throw new Error('Na webu Penny není odkaz na leták.')
  const offers = []
  for (const folder of folders) {
    const base = `${LEAFLET_HOST}/${folder}`
    const title = /FBInit\.TITLE\s*=\s*"([^"]+)"/.exec(await getText(`${base}/`))?.[1] ?? folder.replace(/_ls$/, '')
    const pdf = await httpGet(`${base}/files/assets/common/downloads/${encodeURIComponent(title)}.pdf`, { accept: 'application/pdf' })
    if (pdf.status !== 200) throw new Error(`PDF letáku Penny vrátilo HTTP ${pdf.status}.`)
    const pages = await readPdfPages(pdf.body)
    const validity = pennyPageValidity(pages, folder)
    pages.forEach((page, index) => {
      for (const offer of parsePennyLeafletPage(page.items)) {
        offers.push({
          store: 'penny',
          name: offer.name,
          detail: offer.detail,
          quantityText: offer.quantityText,
          packageText: offer.packageText,
          price: offer.price,
          oldPrice: offer.oldPrice,
          loyaltyPrice: offer.loyaltyPrice,
          ...validity[index],
          url: `${base}/${page.number}/`,
          // Read from the leaflet's layout, so the price is worth checking on the leaflet page.
          estimated: true,
        })
      }
    })
  }
  return offers
}

export async function scrapePenny() {
  const first = parsePennyPage(await getText(SOURCE_URL))
  const products = [...first.products]
  for (let page = 2; page <= first.pages; page++) {
    const next = parsePennyPage(await getText(`${SOURCE_URL}?page=${page}`))
    if (next.pages !== first.pages || next.products.length === 0) throw new Error('Nabídka Penny se během čtení změnila.')
    products.push(...next.products)
  }
  const online = products.map(pennyOffer).map(toDeal).filter(Boolean)

  // The online offers stand on their own; a leaflet that cannot be read only leaves its offers out.
  let leafletOffers = []
  try {
    leafletOffers = await scrapePennyLeaflets()
  } catch (error) {
    console.warn(`::warning::Penny: leták se nepodařilo přečíst (${error.message}). Zůstávají jen online akce.`)
  }
  return { offersSeen: products.length + leafletOffers.length, deals: mergePennyDeals(online, leafletOffers.map(toDeal).filter(Boolean)) }
}

/** Leaflet deals that the online list already has (same category and price) are left out. */
export function mergePennyDeals(online, leaflet) {
  return [...online, ...leaflet.filter((deal) =>
    !online.some((known) => known.category === deal.category && known.price === deal.price))]
}
