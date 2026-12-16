import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cheapestDeal, currentDeals, formatValidity } from '../src/deals/dealsData.ts'
import type { Deal } from '../src/deals/types.ts'

function deal(name: string, unitPrice: number, validFrom: string | null, validTo: string | null): Deal {
  return {
    store: 'lidl', category: 'chicken', kind: 'whole', name, detail: '', packageText: '', price: unitPrice,
    oldPrice: null, discountPercent: null, loyaltyPrice: null, unitPrice, loyaltyUnitPrice: null, unitLabel: 'kg',
    validFrom, validTo, url: 'https://example.test', estimated: false,
  }
}

const today = '2026-12-12'
const expired = deal('expired', 40, '2026-12-01', '2026-12-11')
const upcoming = deal('upcoming', 50, '2026-12-17', '2026-12-24')
const running = deal('running', 60, '2026-12-09', '2026-12-15')
const lastDay = deal('last day', 60, '2026-12-09', '2026-12-12')

test('expired offers are hidden and the cheapest one is something you can buy today', () => {
  const shown = currentDeals([running, expired, lastDay, upcoming], today)

  assert.deepEqual(shown.map((item) => item.name), ['upcoming', 'running', 'last day'])
  assert.equal(cheapestDeal([running, expired, upcoming], today), running)
  assert.equal(cheapestDeal([expired, upcoming], today), upcoming)
  assert.equal(cheapestDeal([expired], today), undefined)
})

test('validity tells running, ending and upcoming offers apart', () => {
  assert.equal(formatValidity(running, today), 'do 15. 12.')
  assert.equal(formatValidity(lastDay, today), 'končí dnes')
  assert.equal(formatValidity(upcoming, today), 'od 17. 12. do 24. 12.')
})
