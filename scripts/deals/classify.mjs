// Decides which offers belong on the page (chicken, beef, pork, turkey, offal, salmon/tuna, squid/octopus, milk, pizza)
// and makes them comparable.
import { parseQuantity, roundPrice } from './units.mjs'

/** What each category is compared by: price per `amount` of `unit`. */
export const COMPARISON = {
  chicken: { unit: 'g', amount: 1000, label: 'kg' },
  beef: { unit: 'g', amount: 1000, label: 'kg' },
  pork: { unit: 'g', amount: 1000, label: 'kg' },
  turkey: { unit: 'g', amount: 1000, label: 'kg' },
  offal: { unit: 'g', amount: 1000, label: 'kg' },
  fish: { unit: 'g', amount: 100, label: '100 g' },
  seafood: { unit: 'g', amount: 100, label: '100 g' },
  milk: { unit: 'ml', amount: 1000, label: 'l' },
  pizza: { unit: 'g', amount: 100, label: '100 g' },
}

const NOT_FOOD = /krmiv|kapsick|granul|pamlsk|pro kock|pro psy|hrack|plys|lego|\bsada\b|stavebnic|kosmetik|whiskas|felix|kitekat|sheba|purina|friskies|pedigree|chappi|propesko|dreamies/
const PIZZA_EXCLUDED = /test[oa]|koreni\b|na pizzu|omack|mouk|kamen|krajec|panev|plech|kapsa|rohlik|stangl|baget|baguett|\bsnek|tycink|chips|krekr|drozd/
const FISH_EXCLUDED = /salat|pomazank|remulad|pastik|sendvic|baget|wrap|sushi|\bolej\b/
const MILK_EXCLUDED = /kefir|kondenz|zahust|susen|kokos|mandl|ovesn|sojov|ryzov|telov|pletov|opalov|cistic|kojeneck|pokracovac|batol|zakys|acidofil|ochucen|kakao|cokolad|banan|jahod|vanilk|podmasl|napoj|\brez\b/
const CHICKEN_EXCLUDED = /park|sunk|salam|pastik|klobas|spekac|nuget|strips|kebab|gyros|vyvar|bujon|pomazank|konzerv|aspik|tlacenk|salat|baget|sendvic|wrap|polevka|burger|karbanat|smazen[aey]\b|obalovan|debrecin|sekan|rolad|uzen|hotov|instant|koreni\b|zalivk|chips|snack|zokej/
// Raw offal of any animal, named with the animal it comes from ("Srdíčka" alone are sweets or cereal).
// "Kuře bez drobů" or "Krůta s droby" is a whole bird, and liver pâté, játrovky, liver dumplings, tripe
// soup or ready meals are processed products: the adjective forms (játrová, dršťková) do not match,
// CHICKEN_EXCLUDED and OFFAL_EXCLUDED drop the rest.
const OFFAL = /\bjat(ra|er)\b|\bsrd(ce|ck|ic)|\bzaludk|\bledvin|\bdrst(ky|ek)\b|\bjazyk|(?<!(bez|s) )\bdrob(y|u)\b|\bplic(e|ky)?\b|\bbrzlik|\bmozec/
const OFFAL_EXCLUDED = /fazol|polevk|\bryz|knedl|brambor|hranolk|testovin/
const OFFAL_ANIMAL = /\bkur|\bvepr|\bhovez|\bkru[tc]|\bdrubez|\btelec|\bkachn|\bhus[ie]|\bjehne|\bkrali/
// Raw beef, pork and turkey cuts. The animal is named in the title, except for cuts that only pork
// (krkovice, bůček) or beef (roštěnec) has. Mixed mince goes to the animal named first.
const MEAT_ANIMALS = [
  ['beef', /\bhovez|\brostenec/],
  ['pork', /\bvepr|\bkrkovic|\bb[uo]cek\b|\bb[uo]cku\b/],
  ['turkey', /\bkru[tc][aiyeu]|\bkrocan/],
]
// Processed meat, ready meals and dishes "with beef" are left out, on top of CHICKEN_EXCLUDED. "Na guláš"
// is a raw cut, a guláš alone is a ready meal; "pečeně" is a raw loin, "pečená/pečený" is cooked.
const MEAT_EXCLUDED = /slanin|par(ek|ky|ecky|kov)|uzen|\budi|sadl|skvar|jerky|steril|susen|(?<!na )gulas|pecen[ay]\b|vypeck|jitrnic|jelit|tlacen|kabanos|cabanos|chorizo|fuet|vurst|mortadel|trhan|pulled|sous|vlastni stav|lasagn|tortell|raviol|knedl|plnen|omack|smetan|\bluj\b|\bs[e]? (hovez|vepr|kru)/
const MIN_PIZZA_GRAMS = 200

function normalize(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

/**
 * @returns {{ category: keyof typeof COMPARISON, kind: string } | null}
 */
export function classifyProduct(name, detail = '') {
  const title = normalize(name)
  const text = `${title} ${normalize(detail)}`
  if (NOT_FOOD.test(text)) return null

  if (/\bpizz/.test(title)) {
    return PIZZA_EXCLUDED.test(text) ? null : { category: 'pizza', kind: 'pizza' }
  }
  if (/\blosos|\btunak/.test(title)) {
    if (FISH_EXCLUDED.test(text)) return null
    return { category: 'fish', kind: /\blosos/.test(title) ? 'salmon' : 'tuna' }
  }
  // Squid is sold as kalamáry, kalmary, olihně or krakatice.
  if (/\bkalam|\bkalmar|\bolih[ne]|\bkrakatic|\bchobotnic/.test(title)) {
    if (FISH_EXCLUDED.test(text)) return null
    return { category: 'seafood', kind: /\bchobotnic/.test(title) ? 'octopus' : 'squid' }
  }
  if (/\bmleko\b/.test(title)) {
    if (MILK_EXCLUDED.test(text)) return null
    return { category: 'milk', kind: /trvanliv/.test(text) ? 'uht' : /cerstv/.test(text) ? 'fresh' : 'other' }
  }
  if (OFFAL.test(title) && OFFAL_ANIMAL.test(title)) {
    if (CHICKEN_EXCLUDED.test(text) || OFFAL_EXCLUDED.test(text)) return null
    const kind = /\bjat(ra|er)\b/.test(title) ? 'liver'
      : /\bsrd(ce|ck|ic)/.test(title) ? 'hearts'
        : /\bzaludk/.test(title) ? 'gizzards'
          : 'other'
    return { category: 'offal', kind }
  }
  const meat = MEAT_ANIMALS
    .map(([category, pattern]) => ({ category, index: title.search(pattern) }))
    .filter(({ index }) => index >= 0)
    .sort((a, b) => a.index - b.index)[0]
  if (meat) {
    if (CHICKEN_EXCLUDED.test(text) || MEAT_EXCLUDED.test(text)) return null
    return { category: meat.category, kind: meatKind(meat.category, title) }
  }
  if (/\bkur(e|eci|ata|at)\b/.test(title)) {
    if (CHICKEN_EXCLUDED.test(text)) return null
    const kind = /\bkur(e|ata|at)\b/.test(title) ? 'whole'
      : /steh(n|en)|ctvrtk|\bpalick/.test(title) ? 'thighs'
        : /prsa|prsni/.test(title) ? 'breast'
          : /kridl/.test(title) ? 'wings'
            : 'other'
    return { category: 'chicken', kind }
  }
  return null
}

function meatKind(category, title) {
  if (category === 'beef') {
    return /zadni|rosten|kyt|(?<!falesna )svickov|\bsal\b|spick|rump|roastbeef|ribeye|rib eye|t-?bone/.test(title) ? 'hind'
      : /predni|plec|falesna|\bkrk|hrud|zebr|podplec/.test(title) ? 'fore'
        : /klizk/.test(title) ? 'shank'
          : 'other'
  }
  if (category === 'pork') {
    return /krkovic|\bkrk/.test(title) ? 'neck'
      : /kotlet|pecene|\bkare\b/.test(title) ? 'chop'
        : /plec|kyt|orech|frck|vrchni|spodni/.test(title) ? 'shoulder'
          : /b[uo]c(ek|ku)|\bbok|zebr|zebir/.test(title) ? 'belly'
            : 'other'
  }
  return /prs/.test(title) ? 'breast'
    : /steh|palick/.test(title) ? 'thighs'
      : /\bkruta\b|\bkrocan\b|\bcel[aey]\b/.test(title) ? 'whole'
        : 'other'
}

/**
 * Builds a deal from a store offer, or returns null when the product is not one we follow or its
 * package size cannot be compared (for example "cena za 1 kus").
 * @param {{ store: string, name: string, detail?: string, quantityText: string, packageText?: string,
 *   price: number, oldPrice?: number | null, discountPercent?: number | null, loyaltyPrice?: number | null,
 *   validFrom?: string | null, validTo?: string | null, url: string, estimated?: boolean }} offer
 */
export function toDeal(offer) {
  const name = offer.name.replace(/\s+/g, ' ').trim()
  const detail = (offer.detail ?? '').replace(/\s+/g, ' ').trim()
  const product = classifyProduct(name, detail)
  if (!product || !(offer.price > 0)) return null

  const comparison = COMPARISON[product.category]
  const quantity = parseQuantity(offer.quantityText)
  if (!quantity || quantity.unit !== comparison.unit) return null
  if (product.category === 'pizza' && quantity.amount < MIN_PIZZA_GRAMS) return null

  const perUnit = (price) => roundPrice(price / quantity.amount * comparison.amount)
  const oldPrice = offer.oldPrice > offer.price ? offer.oldPrice : null
  const loyaltyPrice = offer.loyaltyPrice > 0 && offer.loyaltyPrice < offer.price ? offer.loyaltyPrice : null
  const computedDiscount = oldPrice === null ? null : Math.round((1 - offer.price / oldPrice) * 100)
  return {
    store: offer.store,
    category: product.category,
    kind: product.kind,
    name,
    detail,
    packageText: (offer.packageText ?? '').replace(/\s+/g, ' ').trim(),
    price: roundPrice(offer.price),
    oldPrice,
    discountPercent: offer.discountPercent > 0 ? offer.discountPercent : computedDiscount,
    loyaltyPrice,
    unitPrice: perUnit(offer.price),
    loyaltyUnitPrice: loyaltyPrice === null ? null : perUnit(loyaltyPrice),
    unitLabel: comparison.label,
    validFrom: offer.validFrom ?? null,
    validTo: offer.validTo ?? null,
    url: offer.url,
    estimated: offer.estimated === true,
  }
}

/** Removes repeated offers (the same product printed on several leaflet pages or in several lists). */
export function uniqueDeals(deals) {
  const seen = new Set()
  return deals.filter((deal) => {
    const key = [deal.store, normalize(deal.name), deal.price, deal.validFrom, deal.validTo].join('|')
    return !seen.has(key) && seen.add(key)
  })
}
