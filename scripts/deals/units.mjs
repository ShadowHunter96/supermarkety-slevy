// Package sizes and unit prices as printed by the stores ("cena za 1 kg", "4 x 120 g", "295 g-360 g").

const BASE_UNITS = { kg: ['g', 1000], g: ['g', 1], l: ['ml', 1000], ml: ['ml', 1] }
const NUMBER = String.raw`\d+(?:[.,]\d+)?`
const UNIT = String.raw`(kg|g|ml|l)(?![\p{L}\d])`
const QUANTITY = new RegExp(
  String.raw`(?:(\d+)\s*[x×]\s*)?(${NUMBER})(?:\s*(?:kg|g|ml|l))?\s*(?:[–-]\s*(${NUMBER})\s*)?${UNIT}`,
  'iu',
)
const UNIT_PRICE = new RegExp(String.raw`(${NUMBER})\s*${UNIT}\s*(?:=|od)\s*(${NUMBER})`, 'iu')

export function parseNumber(text) {
  return Number(String(text).replace(/\s/g, '').replace(',', '.'))
}

/**
 * Reads the first package size in the text. For ranges ("390–415 g") `amount` is the smallest
 * package, so unit prices derived from it are never better than what the shopper gets.
 */
export function parseQuantity(text) {
  const match = QUANTITY.exec(text ?? '')
  if (!match) return null
  const [, multiplier, first, second, unitName] = match
  const [unit, factor] = BASE_UNITS[unitName.toLowerCase()]
  const count = multiplier ? Number(multiplier) : 1
  const low = parseNumber(first) * factor * count
  const high = second ? parseNumber(second) * factor * count : low
  if (!(low > 0)) return null
  return { unit, amount: Math.min(low, high), maxAmount: Math.max(low, high) }
}

/** Reads a printed unit price such as "1 kg = 244,23 Kč" or "100 g od 14,44 Kč". */
export function parseUnitPrice(text) {
  const match = UNIT_PRICE.exec(text ?? '')
  if (!match) return null
  const [unit, factor] = BASE_UNITS[match[2].toLowerCase()]
  return { unit, amount: parseNumber(match[1]) * factor, price: parseNumber(match[3]) }
}

export function roundPrice(value) {
  return Math.round(value * 100) / 100
}
