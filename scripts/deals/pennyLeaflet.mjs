// Turns the positioned text of one Penny leaflet page (PDF text items) into offers.
//
// A product is a column of small text lines (upper-case name, description, package size, printed
// unit price, "< lowest price in 30 days") and its price is a separate large badge below it or to
// its right. A badge is paired with a product when the product's printed unit price confirms the
// badge's price; badges no unit price can confirm are paired by position, only when the product
// and the badge are each other's nearest candidate.

const BADGE = /^(\d{1,4}),(\d{2})$/
const BADGE_MIN_HEIGHT = 15
const LINE_MIN_HEIGHT = 3.5
const LINE_MAX_HEIGHT = 8.5
// Where a badge may sit relative to the top-left corner of its product's text.
const BADGE_DX = [-20, 130]
const BADGE_DY = [-15, 120]
const NUMBER = String.raw`\d+(?:,\d+)?`
const UNIT_PRICE = new RegExp(String.raw`(?:cena za\s+)?(${NUMBER})\s*(kg|g|ml|l)\s+(${NUMBER})(?:\s*\/\s*(${NUMBER}))?\s*Kč`, 'iu')
const PACKAGE = new RegExp(String.raw`(?:(\d+)\s*[x×]\s*)?(${NUMBER})(?:\s*\/\s*(${NUMBER}))?\s*(kg|g|ml|l)(?![\p{L}\d])`, 'giu')
const BASE_UNITS = { kg: ['g', 1000], g: ['g', 1], l: ['ml', 1000], ml: ['ml', 1] }

const number = (text) => Number(text.replace(',', '.'))
const isUpperCaseName = (text) => /\p{Lu}/u.test(text) && text === text.toLocaleUpperCase('cs-CZ')
// Name lines continue with brand lines and figures such as "1,5%", but not with a package size.
const continuesName = (text) => !/\p{Ll}/u.test(text) && !/\d\s*(?:kg|g|ml|l|ks)\b/i.test(text)

/** Joins text items that sit on one baseline next to each other into lines. */
export function textLines(items) {
  const sorted = items
    .filter((item) => item.h >= LINE_MIN_HEIGHT && item.h <= LINE_MAX_HEIGHT)
    .sort((a, b) => a.y - b.y || a.x - b.x)
  const lines = []
  for (const item of sorted) {
    const line = lines.find((candidate) => Math.abs(candidate.y - item.y) <= 1.2 &&
      item.x >= candidate.x1 - 1 && item.x - candidate.x1 < 6)
    if (line) {
      line.parts.push(item)
      line.x1 = item.x + item.w
    } else {
      lines.push({ x: item.x, y: item.y, x1: item.x + item.w, parts: [item] })
    }
  }
  return lines.map((line) => ({ x: line.x, y: line.y, s: line.parts.map((part) => part.s).join(' ').replace(/\s+/g, ' ') }))
}

/** Groups lines that start at the same x, one under another, into product blocks that start with a name. */
function productBlocks(lines) {
  const blocks = []
  const used = new Set()
  for (const start of lines) {
    if (used.has(start) || !isUpperCaseName(start.s) || !/\p{L}{3}/u.test(start.s)) continue
    const rows = [start]
    for (;;) {
      const last = rows[rows.length - 1]
      const next = lines.find((line) => !used.has(line) && !rows.includes(line) &&
        Math.abs(line.x - start.x) < 0.8 && line.y - last.y > 3 && line.y - last.y < 9.5)
      if (!next) break
      rows.push(next)
    }
    const nameRows = []
    for (const row of rows) {
      if (!continuesName(row.s) || nameRows.length < rows.indexOf(row)) break
      nameRows.push(row)
    }
    if (nameRows.length === rows.length) continue
    rows.forEach((row) => used.add(row))
    blocks.push({ x: start.x, y: start.y, bottom: rows[rows.length - 1].y, nameRows, rest: rows.slice(nameRows.length) })
  }
  return blocks
}

function readBlock(block) {
  const name = block.nameRows.map((row) => row.s).join(' ').replace(/\*+/g, '').replace(/\s+/g, ' ').trim()
  const unitPrices = []
  const quantities = []
  const details = []
  let packageText = ''
  for (const { s } of block.rest) {
    if (s.startsWith('<')) continue
    const unit = UNIT_PRICE.exec(s)
    if (unit) {
      const [, amount, unitName, first, second] = unit
      const [base, factor] = BASE_UNITS[unitName.toLowerCase()]
      const unitAmount = number(amount) * factor
      unitPrices.push(...[first, second].filter(Boolean).map((price) => ({ unit: base, amount: unitAmount, price: number(price) })))
      // "cena za 1 kg 199 Kč": the product is sold by weight and its badge shows the price per unit.
      if (/^cena za/i.test(s)) quantities.push({ unit: base, amount: unitAmount, perUnit: true })
      continue
    }
    if (/^cena za\s/i.test(s)) {
      const match = new RegExp(String.raw`^cena za\s+(${NUMBER})\s*(kg|g|ml|l)\b`, 'iu').exec(s)
      if (match) {
        const [base, factor] = BASE_UNITS[match[2].toLowerCase()]
        quantities.push({ unit: base, amount: number(match[1]) * factor, perUnit: true })
        packageText ||= s
      }
      continue
    }
    for (const match of s.matchAll(PACKAGE)) {
      const [text, multiplier, first, second, unitName] = match
      const [base, factor] = BASE_UNITS[unitName.toLowerCase()]
      const count = multiplier ? Number(multiplier) : 1
      for (const value of [first, second].filter(Boolean)) quantities.push({ unit: base, amount: number(value) * factor * count })
      packageText ||= text
    }
    // The lowest price of the past 30 days can trail a line ("… | < 19,90 Kč"); it is not a detail.
    details.push(s.replace(/\s*\|\s*<?\s*\d+,\d{2}\s*Kč\s*$/, ''))
  }
  return { name, unitPrices, quantities, packageText, detail: details.join(' ').replace(/\s*\|\s*$|^\s*\|\s*/g, '').replace(/,(?=\S)/g, (comma, at, all) => /\d/.test(all[at - 1]) ? comma : ', ') }
}

function readBadges(items) {
  const badges = []
  for (const item of items) {
    const match = BADGE.exec(item.s)
    if (!match || item.h < BADGE_MIN_HEIGHT) continue
    const below = items
      .filter((other) => other !== item && other.h < 8 && other.y - item.y > 3 && other.y - item.y < 12 &&
        other.x >= item.x - 2 && other.x <= item.x + item.w + 2)
      .sort((a, b) => a.y - b.y || a.x - b.x)
    const withoutCard = below.find((other) => /cena bez penny karty/i.test(other.s))
    const smallPrice = (rows) => {
      const text = rows.filter((other) => other !== withoutCard).map((other) => other.s).join('').replace(/\*/g, '')
      const found = /^(\d+),(\d{2})\/?$/.exec(text)
      return found ? number(`${found[1]},${found[2]}`) : null
    }
    const price = number(`${match[1]},${match[2]}`)
    // A "PENNY Karta" badge shows the card price, with the price without the card underneath.
    const regular = withoutCard ? smallPrice(below.filter((other) => other.y > withoutCard.y)) : null
    badges.push({
      x: item.x,
      y: item.y,
      price: regular ?? price,
      loyaltyPrice: regular ? price : null,
      oldPrice: withoutCard ? null : smallPrice(below),
    })
  }
  return badges
}

function nearBy(block, badge) {
  const dx = badge.x - block.x
  const dy = badge.y - block.y
  return dx >= BADGE_DX[0] && dx <= BADGE_DX[1] && dy >= BADGE_DY[0] && dy <= BADGE_DY[1]
}

const distance = (block, badge) => Math.hypot(badge.x - block.x, badge.y - block.y)

/** The package size that makes the printed unit price agree with the badge, if there is one. */
function confirmedQuantity(product, shownPrice) {
  for (const unit of product.unitPrices) {
    const close = (expected) => Math.abs(shownPrice - expected) <= Math.max(0.05, shownPrice * 0.01)
    for (const quantity of product.quantities.filter((candidate) => candidate.unit === unit.unit)) {
      if (close(unit.price * quantity.amount / unit.amount)) return quantity
      // Sold by weight, priced on the badge per 100 g ("cena za 100 g" next to "cena za 1 kg 199 Kč").
      if (quantity.perUnit && unit.unit === 'g' && close(unit.price * 100 / unit.amount)) return { unit: 'g', amount: 100 }
    }
  }
  return null
}

/**
 * @param {{ s: string, x: number, y: number, h: number, w: number }[]} items positioned text, `y` from the top
 * @returns {{ name: string, detail: string, quantityText: string, packageText: string, price: number,
 *   oldPrice: number | null, loyaltyPrice: number | null, verified: boolean }[]}
 */
export function parsePennyLeafletPage(items) {
  const products = productBlocks(textLines(items)).map((block) => ({ block, ...readBlock(block) }))
    .filter((product) => product.name && product.quantities.length > 0)
  const badges = readBadges(items)
  const pairs = new Map()
  const taken = new Set()

  // Pairs confirmed by the printed unit price, closest first.
  const confirmed = []
  for (const product of products) {
    for (const badge of badges) {
      if (!nearBy(product.block, badge)) continue
      const quantity = confirmedQuantity(product, badge.loyaltyPrice ?? badge.price)
      if (quantity) confirmed.push({ product, badge, quantity, distance: distance(product.block, badge) })
    }
  }
  for (const pair of confirmed.sort((a, b) => a.distance - b.distance)) {
    if (pairs.has(pair.product) || taken.has(pair.badge)) continue
    pairs.set(pair.product, { badge: pair.badge, quantity: pair.quantity, verified: true })
    taken.add(pair.badge)
  }

  // The rest only when product and badge are each other's nearest free candidate, the product
  // prints no unit price that would contradict the badge, and the badge sits where confirmed badges
  // on the same page sit relative to their products (the page's layout).
  const offset = (block, badge) => ({ dx: badge.x - block.x, dy: badge.y - block.bottom })
  const layout = [...pairs].map(([product, { badge }]) => offset(product.block, badge))
  const fitsLayout = (block, badge) => {
    const { dx, dy } = offset(block, badge)
    return layout.some((known) => Math.abs(known.dx - dx) <= 16 && Math.abs(known.dy - dy) <= 12)
  }
  const freeProducts = products.filter((product) => !pairs.has(product))
  const freeBadges = badges.filter((badge) => !taken.has(badge))
  const nearest = (from, candidates, measure) => candidates
    .filter((candidate) => measure(from, candidate) !== null)
    .sort((a, b) => measure(from, a) - measure(from, b))[0]
  const measure = (product, badge) => nearBy(product.block, badge) ? distance(product.block, badge) : null
  for (const product of freeProducts) {
    if (product.unitPrices.length > 0) continue
    const badge = nearest(product, freeBadges, measure)
    if (!badge || nearest(badge, freeProducts, (b, p) => measure(p, b)) !== product) continue
    if (!fitsLayout(product.block, badge)) continue
    const quantities = product.quantities
    if (quantities.length !== 1 && !quantities.every((q) => q.amount === quantities[0].amount && q.unit === quantities[0].unit)) continue
    pairs.set(product, { badge, quantity: quantities[0], verified: false })
  }

  return products.filter((product) => pairs.has(product)).map((product) => {
    const { badge, quantity, verified } = pairs.get(product)
    const quantityText = `${quantity.amount} ${quantity.unit}`
    return {
      name: product.name,
      detail: product.detail,
      quantityText,
      packageText: quantity.perUnit || quantity.amount === 100 && product.quantities.some((q) => q.perUnit)
        ? `cena za ${quantity.amount === 1000 ? `1 ${quantity.unit === 'g' ? 'kg' : 'l'}` : quantityText}`
        : product.packageText || quantityText,
      price: badge.price,
      oldPrice: badge.oldPrice,
      loyaltyPrice: badge.loyaltyPrice,
      verified,
    }
  })
}

/** Reads "Nabídka platná od středy 9. 12. do úterý 15. 12. 2026" or "Platnost: 9. 12. – 15. 12.". */
export function parsePennyValidity(text, year) {
  const ranges = new Set()
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const pattern = /(\d{1,2})\.\s?(\d{1,2})\.\s*(?:–|-|do\s+\S+)\s*(\d{1,2})\.\s?(\d{1,2})\.\s*(\d{4})?/g
  for (const [, d1, m1, d2, m2, y2] of text.matchAll(pattern)) {
    const endYear = Number(y2 ?? year)
    const startYear = Number(m1) > Number(m2) ? endYear - 1 : endYear
    ranges.add(`${iso(startYear, m1, d1)}|${iso(endYear, m2, d2)}`)
  }
  return [...ranges].map((range) => {
    const [validFrom, validTo] = range.split('|')
    return { validFrom, validTo }
  })
}
