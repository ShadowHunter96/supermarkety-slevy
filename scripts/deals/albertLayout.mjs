// Turns the positioned text of one Albert leaflet page (PDF text items) into offers.
//
// The leaflet has no machine-readable prices: a product is a text block (name lines followed by
// "•" description lines) and its price is a separate badge somewhere nearby. Prices are paired
// with products by the printed unit price where the leaflet states one, otherwise by position.
import { parseQuantity, parseUnitPrice } from './units.mjs'

const OLD_WITH_DISCOUNT = /^(\d{1,4})(?:,(\d{2})|,-)\/\s*-\s?(\d{1,2})\s?%$/
const OLD_ONLY = /^(\d{1,4}),(\d{2}|-)\/?$/
const DISCOUNT_ONLY = /^-\s?(\d{1,2})\s?%$/
const WHOLE = /^(\d{1,4})(,-)?$/
const CENTS = /^\d{2}$/
const DATE = /(\d{1,2})\s?\.\s?(\d{1,2})\s?\.\s?(\d{4})/g

const MAIN_PRICE_MIN_HEIGHT = 26
const MAX_VERIFIED_DISTANCE = 220
const MAX_POSITION_DISTANCE = 130

function amount(whole, cents) {
  return Number(whole) + (cents && cents !== '-' ? Number(cents) / 100 : 0)
}

/** Finds the two-digit superscript that completes a price such as "149" + "90". */
function findCents(items, whole, used) {
  return items.find((item) =>
    !used.has(item) &&
    CENTS.test(item.s) &&
    item.h < whole.h && item.h >= whole.h * 0.35 &&
    item.x >= whole.x + whole.w - 6 && item.x <= whole.x + whole.w + 10 &&
    item.y <= whole.y && item.y >= whole.y - whole.h * 0.8)
}

function readPrice(items, whole, used) {
  const [, digits, round] = WHOLE.exec(whole.s)
  if (round) {
    return { value: Number(digits), x1: whole.x + whole.w }
  }
  const cents = findCents(items, whole, used)
  if (!cents) return null
  used.add(cents)
  return { value: amount(digits, cents.s), x1: cents.x + cents.w }
}

function findPriceBadges(items) {
  const used = new Set()
  const badges = []
  for (const main of items) {
    if (main.h < MAIN_PRICE_MIN_HEIGHT || !WHOLE.test(main.s)) continue
    const price = readPrice(items, main, used)
    if (!price) continue
    used.add(main)
    badges.push({
      price: price.value,
      main,
      box: { x0: main.x, x1: price.x1, y0: main.y - main.h * 0.8, y1: main.y },
      appFreePrice: null,
      oldPrice: null,
      discountPercent: null,
    })
  }

  for (const badge of badges) {
    const { main, box } = badge
    // A smaller price printed right below the badge is the price without the Albert app.
    const below = items
      .filter((item) => !used.has(item) && WHOLE.test(item.s) && !item.s.includes(',') &&
        item.h >= 12 && item.h < MAIN_PRICE_MIN_HEIGHT &&
        item.y > main.y + 4 && item.y <= main.y + Math.max(45, main.h) &&
        item.x >= box.x0 - 30 && item.x <= box.x1 + 30)
      .sort((a, b) => a.y - b.y)[0]
    if (below) {
      const price = readPrice(items, below, used)
      if (price) {
        used.add(below)
        badge.appFreePrice = price.value
        box.y1 = below.y
        box.x1 = Math.max(box.x1, price.x1)
      }
    }

    const above = items.filter((item) => !used.has(item) && item.h >= 6 && item.h < MAIN_PRICE_MIN_HEIGHT &&
      item.y <= main.y - main.h * 0.5 && item.y >= main.y - main.h - 40 &&
      item.x >= box.x0 - 40 && item.x <= box.x1 + 40)
    const nearest = (pattern) => above
      .filter((item) => pattern.test(item.s))
      .sort((a, b) => Math.hypot(a.x - main.x, a.y - main.y) - Math.hypot(b.x - main.x, b.y - main.y))[0]

    const combined = nearest(OLD_WITH_DISCOUNT)
    const oldOnly = combined ? null : nearest(OLD_ONLY)
    const discountOnly = combined ? null : nearest(DISCOUNT_ONLY)
    let oldPrice = null
    let discountPercent = null
    if (combined) {
      const [, whole, cents, percent] = OLD_WITH_DISCOUNT.exec(combined.s)
      oldPrice = amount(whole, cents)
      discountPercent = Number(percent)
    } else {
      if (oldOnly) {
        const [, whole, cents] = OLD_ONLY.exec(oldOnly.s)
        oldPrice = amount(whole, cents)
      }
      if (discountOnly) discountPercent = Number(DISCOUNT_ONLY.exec(discountOnly.s)[1])
    }
    for (const item of [combined, oldOnly, discountOnly]) {
      if (!item) continue
      used.add(item)
      box.y0 = Math.min(box.y0, item.y - item.h)
      box.x0 = Math.min(box.x0, item.x)
      box.x1 = Math.max(box.x1, item.x + item.w)
    }

    // The printed discount always refers to the badge price; anything else is a mismatched pairing.
    if (oldPrice !== null && oldPrice <= badge.price) oldPrice = null
    if (oldPrice !== null && discountPercent !== null) {
      const expected = oldPrice * (1 - discountPercent / 100)
      if (Math.abs(expected - badge.price) > Math.max(1, badge.price * 0.03)) {
        oldPrice = null
        discountPercent = null
      }
    }
    badge.oldPrice = oldPrice
    badge.discountPercent = oldPrice === null ? null : discountPercent
  }
  return { badges, used }
}

function toLines(items) {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const lines = []
  for (const item of sorted) {
    const line = lines.findLast((candidate) =>
      Math.abs(candidate.y - item.y) <= 1.5 && item.x >= candidate.x1 - 2 && item.x - candidate.x1 <= 10)
    if (line) {
      line.text += ` ${item.s}`
      line.x1 = item.x + item.w
    } else {
      lines.push({ text: item.s, x: item.x, x1: item.x + item.w, y: item.y, h: item.h })
    }
  }
  return lines
}

function findProductBlocks(items, used) {
  const lines = toLines(items.filter((item) => !used.has(item) && item.h >= 7 && item.h <= 16))
    .sort((a, b) => a.x - b.x || a.y - b.y)
  const columns = []
  for (const line of lines) {
    const column = columns.find((candidate) => Math.abs(candidate.x - line.x) <= 3)
    if (column) column.lines.push(line)
    else columns.push({ x: line.x, lines: [line] })
  }

  const blocks = []
  for (const column of columns) {
    column.lines.sort((a, b) => a.y - b.y)
    let current = null
    for (const line of column.lines) {
      const isBullet = line.text.startsWith('•')
      const isName = !isBullet && line.h >= 9.5
      const continues = current && line.y - current.lastY <= 14 && !(isName && current.description.length > 0)
      if (!continues) {
        current = { name: [], description: [], x0: line.x, x1: line.x1, y0: line.y - line.h, lastY: line.y }
        blocks.push(current)
      }
      if (isName && current.description.length === 0) current.name.push(line.text)
      else if (isBullet || current.description.length > 0) current.description.push(line.text)
      current.x1 = Math.max(current.x1, line.x1)
      current.lastY = line.y
    }
  }

  return blocks
    .filter((block) => block.description.length > 0 && /\p{L}{3}/u.test(block.name.join(' ')))
    .map((block) => ({
      name: block.name.join(' ').replace(/\s+/g, ' ').trim(),
      // The last bullet with a bare price ("▼ 64,90 Kč") is the lowest price of the past 30 days.
      description: block.description.join(' ').replace(/•\s*\d+(?:,\d+)?\s*Kč\s*$/u, '').replace(/\s+/g, ' ').trim(),
      box: { x0: block.x0, x1: block.x1, y0: block.y0, y1: block.lastY },
    }))
}

function distance(a, b) {
  const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1)
  const dy = Math.max(0, a.y0 - b.y1, b.y0 - a.y1)
  return Math.hypot(dx, dy)
}

/**
 * Gap between a product block and a price badge. The leaflet prints a price beside, above or
 * below its product, but a badge to the left of the name usually belongs to the previous tile.
 */
function pairingGap(block, badge) {
  const gap = distance(block.box, badge.box)
  return badge.box.x1 <= block.box.x0 + 2 ? gap * 3 : gap
}

/** Price range implied by "450 g • 1 kg = 244,23 Kč"; null when the leaflet prints no unit price. */
function expectedPrice(description) {
  const unitPrice = parseUnitPrice(description)
  const quantity = parseQuantity(description)
  if (!unitPrice || !quantity || quantity.unit !== unitPrice.unit) return null
  const perUnit = unitPrice.price / unitPrice.amount
  return { min: quantity.amount * perUnit, max: quantity.maxAmount * perUnit }
}

function matchesExpected(expected, price) {
  const tolerance = Math.max(0.6, price * 0.015)
  return price >= expected.min - tolerance && price <= expected.max + tolerance
}

function pairBlocksWithBadges(blocks, badges) {
  const pairs = []
  const freeBlocks = new Set(blocks)
  const freeBadges = new Set(badges)
  const take = (block, badge, verified) => {
    pairs.push({ block, badge, verified })
    freeBlocks.delete(block)
    freeBadges.delete(badge)
  }

  const verifiable = []
  for (const block of blocks) {
    block.expected = expectedPrice(block.description)
    if (!block.expected) continue
    for (const badge of badges) {
      const gap = distance(block.box, badge.box)
      // The printed unit price belongs to the price without the app when both are shown.
      if (gap <= MAX_VERIFIED_DISTANCE && matchesExpected(block.expected, badge.appFreePrice ?? badge.price)) {
        verifiable.push({ block, badge, gap })
      }
    }
  }
  for (const { block, badge } of verifiable.sort((a, b) => a.gap - b.gap)) {
    if (freeBlocks.has(block) && freeBadges.has(badge)) take(block, badge, true)
  }

  // A block whose printed unit price matched no badge must not be paired by position instead.
  const positional = () => [...freeBlocks].filter((block) => !block.expected)
  const nearest = (candidates, gapTo) => {
    let best = null
    for (const candidate of candidates) {
      const gap = gapTo(candidate)
      if (gap <= MAX_POSITION_DISTANCE && (!best || gap < best.gap)) best = { candidate, gap }
    }
    return best?.candidate ?? null
  }
  for (let changed = true; changed;) {
    changed = false
    for (const block of positional()) {
      const badge = nearest(freeBadges, (candidate) => pairingGap(block, candidate))
      if (badge && nearest(positional(), (candidate) => pairingGap(candidate, badge)) === block) {
        take(block, badge, false)
        changed = true
      }
    }
  }
  return pairs
}

function isoDate([, day, month, year]) {
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

/** "PLATÍ POUZE PÁ–NE 11. 12. 2026 / 13. 12. 2026" limits everything printed below it. */
function findLimitedValidity(items) {
  const header = items.find((item) => item.h >= 20 && /^PLATÍ$/u.test(item.s))
  if (!header) return null
  const text = toLines(items.filter((item) => item.h >= 14 && item.h <= 26 && Math.abs(item.y - header.y) <= 60))
    .sort((a, b) => a.y - b.y)
    .map((line) => line.text)
    .join(' ')
  const dates = [...text.matchAll(DATE)].map(isoDate)
  if (dates.length < 2) return null
  return { fromY: header.y, validFrom: dates[0], validTo: dates[1] }
}

/**
 * @param {{ s: string, x: number, y: number, h: number, w: number }[]} items positioned text; `y` is the
 *   baseline measured from the top of the page
 */
export function parseLeafletPage(items) {
  const { badges, used } = findPriceBadges(items)
  const blocks = findProductBlocks(items, used)
  const limited = findLimitedValidity(items)

  return pairBlocksWithBadges(blocks, badges).map(({ block, badge, verified }) => {
    const price = badge.appFreePrice ?? badge.price
    const oldPrice = badge.oldPrice !== null && badge.oldPrice > price ? badge.oldPrice : null
    // The printed percentage refers to the badge price, so it is recomputed for the price without the app.
    const printedDiscount = badge.appFreePrice === null ? badge.discountPercent : null
    const isLimited = limited && block.box.y0 > limited.fromY
    return {
      name: block.name,
      description: block.description,
      price,
      appPrice: badge.appFreePrice === null ? null : badge.price,
      oldPrice,
      discountPercent: oldPrice === null ? null : (printedDiscount ?? Math.round((1 - price / oldPrice) * 100)),
      verified,
      validFrom: isLimited ? limited.validFrom : null,
      validTo: isLimited ? limited.validTo : null,
    }
  })
}

/** Leaflet validity as printed on the cover: "Od 9. 12. do 15. 12. 2026". */
export function parseLeafletValidity(coverText) {
  const match = /Od\s+(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})?\s*do\s+(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/iu.exec(coverText ?? '')
  if (!match) return null
  const [, fromDay, fromMonth, fromYear, toDay, toMonth, toYear] = match
  // The start year is usually omitted; a leaflet running over New Year starts in the previous year.
  const startYear = fromYear ?? (Number(fromMonth) > Number(toMonth) ? String(Number(toYear) - 1) : toYear)
  return {
    validFrom: isoDate([null, fromDay, fromMonth, startYear]),
    validTo: isoDate([null, toDay, toMonth, toYear]),
  }
}
