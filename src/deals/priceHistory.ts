// Price history of the tracked offers: how it is stored and merged (used by scripts/update-deals.mjs
// and scripts/backfill-price-history.mjs) and the statistics the deals page shows for one offer.
// Kept free of runtime imports so that Node can load it directly from the scripts.
import type { CategoryId, Deal, StoreId } from './types'

/** One offer period of one product. */
export type HistoryOffer = {
  /** First and last day (YYYY-MM-DD) a scrape saw this offer. */
  firstSeen: string
  lastSeen: string
  validFrom: string | null
  validTo: string | null
  price: number
  oldPrice: number | null
  loyaltyPrice: number | null
  unitPrice: number
}

export type HistoryProduct = {
  store: StoreId
  name: string
  category: CategoryId
  unitLabel: string
  /** Oldest first. */
  offers: HistoryOffer[]
}

export type PriceHistory = {
  updatedAt: string | null
  products: Record<string, HistoryProduct>
}

/** Offers with no validity are one offer as long as the price stays and the gap between sightings is shorter than this. */
const UNDATED_OFFER_GAP_DAYS = 8
export const HISTORY_KEEP_DAYS = 730
/** The regular price counts as raised when it is this much above the usual one. */
export const RAISED_REGULAR_RATIO = 1.1
const PRICE_EPSILON = 0.005

export function emptyHistory(): PriceHistory {
  return { updatedAt: null, products: {} }
}

function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** The package size (e.g. "500 g", "1,5 l", "4 ks") mentioned in the offer, normalized; '' when there is none. */
function packageSize(deal: Pick<Deal, 'packageText' | 'detail'>) {
  const match = `${deal.packageText} ${deal.detail}`
    .toLowerCase()
    .match(/(\d+(?:[.,]\d+)?)\s*(?:x\s*(\d+(?:[.,]\d+)?)\s*)?(kg|g|ml|l|ks)\b/)
  if (!match) return ''
  const [, amount, perPiece, unit] = match
  return `${amount.replace(',', '.')}${perPiece ? `x${perPiece.replace(',', '.')}` : ''}${unit}`
}

/** Identifies the same product in the same package across scrapes: store, name and package size. */
export function productKey(deal: Pick<Deal, 'store' | 'name' | 'packageText' | 'detail'>) {
  return `${deal.store}|${normalize(deal.name)}|${packageSize(deal)}`
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

function addDays(day: string, days: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

function isDated(offer: Pick<HistoryOffer, 'validFrom' | 'validTo'>) {
  return offer.validFrom !== null || offer.validTo !== null
}

/** Whether a history entry is the offer period of `deal` (as seen on `seenDate`). */
function isSamePeriod(offer: HistoryOffer, deal: Pick<Deal, 'validFrom' | 'validTo' | 'price'>, seenDate: string) {
  if (offer.validFrom !== deal.validFrom || offer.validTo !== deal.validTo) return false
  if (isDated(offer)) return true
  return Math.abs(offer.price - deal.price) < PRICE_EPSILON && daysBetween(offer.lastSeen, seenDate) <= UNDATED_OFFER_GAP_DAYS
}

/**
 * Adds the offers seen on `seenDate` (YYYY-MM-DD) to the history. An offer period that is already
 * recorded (seen on Wednesday and again on Saturday) only moves its `lastSeen`; prices are taken
 * from the latest sighting. Returns a new history; the given one is not changed.
 */
export function mergeHistory(history: PriceHistory, deals: Deal[], seenDate: string, updatedAt = seenDate): PriceHistory {
  const products: Record<string, HistoryProduct> = {}
  for (const [key, product] of Object.entries(history.products)) {
    products[key] = { ...product, offers: product.offers.map((offer) => ({ ...offer })) }
  }

  for (const deal of deals) {
    const key = productKey(deal)
    const product = products[key] ??= { store: deal.store, name: deal.name, category: deal.category, unitLabel: deal.unitLabel, offers: [] }
    product.name = deal.name
    product.category = deal.category
    product.unitLabel = deal.unitLabel
    const prices = { price: deal.price, oldPrice: deal.oldPrice, loyaltyPrice: deal.loyaltyPrice, unitPrice: deal.unitPrice }
    const existing = product.offers.findLast((offer) => isSamePeriod(offer, deal, seenDate))
    if (existing) {
      if (seenDate >= existing.lastSeen) Object.assign(existing, prices, { lastSeen: seenDate })
      if (seenDate < existing.firstSeen) existing.firstSeen = seenDate
    } else {
      product.offers.push({ firstSeen: seenDate, lastSeen: seenDate, validFrom: deal.validFrom, validTo: deal.validTo, ...prices })
    }
    product.offers.sort((a, b) => periodStart(a).localeCompare(periodStart(b)) || a.firstSeen.localeCompare(b.firstSeen))
  }

  return { updatedAt, products }
}

function periodStart(offer: HistoryOffer) {
  return offer.validFrom ?? offer.firstSeen
}

/** Drops offers that ended more than `keepDays` before `today`, and products left without offers. */
export function pruneHistory(history: PriceHistory, today: string, keepDays = HISTORY_KEEP_DAYS): PriceHistory {
  const cutoff = addDays(today, -keepDays)
  const products: Record<string, HistoryProduct> = {}
  for (const [key, product] of Object.entries(history.products)) {
    const offers = product.offers.filter((offer) => (offer.validTo ?? offer.lastSeen) >= cutoff)
    if (offers.length > 0) products[key] = { ...product, offers }
  }
  return { ...history, products }
}

/** One product per line, sorted by key, so that the file stays readable and its diffs small. */
export function serializeHistory(history: PriceHistory) {
  const keys = Object.keys(history.products).sort()
  const lines = keys.map((key) => `    ${JSON.stringify(key)}: ${JSON.stringify(history.products[key])}`)
  return `{\n  "updatedAt": ${JSON.stringify(history.updatedAt)},\n  "products": {\n${lines.join(',\n')}\n  }\n}\n`
}

export type OfferStats = {
  /** Past offer periods of the product, oldest first, without the current one. */
  past: HistoryOffer[]
  pastCount: number
  avgSalePrice: number | null
  minSalePrice: number | null
  maxSalePrice: number | null
  avgRegularPrice: number | null
  medianRegularPrice: number | null
  lastSalePrice: number | null
  lastSeen: string | null
  /** The crossed-out price is notably higher than the regular price in past offers. */
  regularRaised: boolean
  /** How much the crossed-out price is above the usual one, in percent. */
  regularRaisedPercent: number | null
  /** The discount computed against the usual regular price rather than the crossed-out one. */
  realDiscountPercent: number | null
  /** The price is not below the average price of past offers. */
  notCheaper: boolean
  /** The price is below every past offer. */
  lowest: boolean
}

const round2 = (value: number) => Math.round(value * 100) / 100

function average(values: number[]) {
  return values.length === 0 ? null : round2(values.reduce((sum, value) => sum + value, 0) / values.length)
}

function median(values: number[]) {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return round2(sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2)
}

/** Statistics of the past offers of the deal's product, compared with the deal itself. */
export function offerStats(deal: Deal, history: PriceHistory | null): OfferStats {
  const offers = history?.products[productKey(deal)]?.offers ?? []
  // The current offer is in the history too (the scrape that found it recorded it); leave it out.
  const currentIndex = offers.findLastIndex((offer) =>
    offer.validFrom === deal.validFrom && offer.validTo === deal.validTo &&
    (isDated(offer) || Math.abs(offer.price - deal.price) < PRICE_EPSILON))
  const past = offers.filter((_, index) => index !== currentIndex)
  const salePrices = past.map((offer) => offer.price)
  const regularPrices = past.flatMap((offer) => offer.oldPrice === null ? [] : [offer.oldPrice])
  const avgSalePrice = average(salePrices)
  const minSalePrice = salePrices.length ? Math.min(...salePrices) : null
  const avgRegularPrice = average(regularPrices)
  const medianRegularPrice = median(regularPrices)
  const regularRaised = deal.oldPrice !== null && medianRegularPrice !== null && deal.oldPrice > medianRegularPrice * RAISED_REGULAR_RATIO + PRICE_EPSILON
  const last = past.at(-1) ?? null

  return {
    past,
    pastCount: past.length,
    avgSalePrice,
    minSalePrice,
    maxSalePrice: salePrices.length ? Math.max(...salePrices) : null,
    avgRegularPrice,
    medianRegularPrice,
    lastSalePrice: last?.price ?? null,
    lastSeen: last?.lastSeen ?? null,
    regularRaised,
    regularRaisedPercent: regularRaised ? Math.round((deal.oldPrice! / medianRegularPrice! - 1) * 100) : null,
    realDiscountPercent: medianRegularPrice !== null && medianRegularPrice > 0
      ? Math.round((1 - deal.price / medianRegularPrice) * 100)
      : null,
    notCheaper: avgSalePrice !== null && deal.price >= avgSalePrice - PRICE_EPSILON,
    lowest: minSalePrice !== null && deal.price < minSalePrice - PRICE_EPSILON,
  }
}

export type Verdict = { tone: 'none' | 'good' | 'ok' | 'warn'; title: string; text: string }

const czk = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const price = (value: number) => `${czk.format(value)} Kč`

/** A short verdict in Czech on whether the discount is a real one. */
export function offerVerdict(deal: Deal, stats: OfferStats): Verdict {
  if (stats.pastCount === 0) {
    return {
      tone: 'none',
      title: 'Zatím bez historie',
      text: 'Tenhle produkt v tomto balení vidíme poprvé. Porovnání s minulými akcemi bude k dispozici po dalších aktualizacích (středa a sobota).',
    }
  }
  const parts: string[] = []
  if (stats.regularRaised) {
    parts.push(`Přeškrtnutá cena ${price(deal.oldPrice!)} je o ${stats.regularRaisedPercent} % vyšší než běžná cena v minulých akcích (medián ${price(stats.medianRegularPrice!)}), takže sleva vypadá větší, než ve skutečnosti je.`)
    if (stats.realDiscountPercent !== null) {
      parts.push(stats.realDiscountPercent > 0
        ? `Proti obvyklé běžné ceně je sleva jen ${stats.realDiscountPercent} %.`
        : 'Proti obvyklé běžné ceně to není žádná sleva.')
    }
  }
  if (stats.lowest) {
    parts.push(`Nejnižší cena, jakou jsme zatím viděli: dosavadní minimum bylo ${price(stats.minSalePrice!)}.`)
  } else if (stats.notCheaper) {
    parts.push(`Není levnější než obvykle: v minulých akcích stál v průměru ${price(stats.avgSalePrice!)}.`)
  } else {
    parts.push(`Levnější než průměrná cena v minulých akcích (${price(stats.avgSalePrice!)}), ale nejnižší byla ${price(stats.minSalePrice!)}.`)
  }

  if (stats.regularRaised) return { tone: 'warn', title: 'Uměle navýšená běžná cena', text: parts.join(' ') }
  if (stats.lowest) return { tone: 'good', title: 'Nejnižší cena v historii', text: parts.join(' ') }
  if (stats.notCheaper) return { tone: 'warn', title: 'Ve skutečnosti nijak levnější', text: parts.join(' ') }
  return { tone: 'ok', title: 'Skutečná sleva', text: parts.join(' ') }
}
