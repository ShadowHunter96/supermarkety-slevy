import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyHistory, mergeHistory, offerStats, offerVerdict, productKey, pruneHistory, serializeHistory } from '../src/deals/priceHistory.ts'
import type { Deal } from '../src/deals/types.ts'

function deal(overrides: Partial<Deal> = {}): Deal {
  return {
    store: 'kaufland', category: 'chicken', kind: 'breast', name: 'Kuřecí prsní řízky', detail: 'chlazené, 500 g', packageText: '',
    price: 89.9, oldPrice: 129.9, discountPercent: 31, loyaltyPrice: null, unitPrice: 179.8, loyaltyUnitPrice: null, unitLabel: 'kg',
    validFrom: '2026-12-09', validTo: '2026-12-15', url: 'https://example.test', estimated: false,
    ...overrides,
  }
}

/** A history with one past offer per given [sale, regular] pair, a week apart, before December 2026. */
function historyOf(prices: [number, number | null][]) {
  let history = emptyHistory()
  prices.forEach(([price, oldPrice], index) => {
    const from = `2026-11-${String(index * 7 + 1).padStart(2, '0')}`
    const to = `2026-11-${String(index * 7 + 6).padStart(2, '0')}`
    history = mergeHistory(history, [deal({ price, oldPrice, validFrom: from, validTo: to })], from)
  })
  return history
}

test('the product key ignores case, accents and punctuation but keeps the store and package size', () => {
  assert.equal(productKey(deal()), 'kaufland|kureci prsni rizky|500g')
  assert.equal(productKey(deal({ name: 'KUŘECÍ  prsní řízky!' })), productKey(deal()))
  assert.notEqual(productKey(deal({ detail: 'chlazené, 1 kg' })), productKey(deal()))
  assert.notEqual(productKey(deal({ store: 'lidl' })), productKey(deal()))
  assert.equal(productKey(deal({ detail: '', packageText: '1,5 l' })), 'kaufland|kureci prsni rizky|1.5l')
})

test('the same offer seen on Wednesday and Saturday is recorded once', () => {
  const wednesday = mergeHistory(emptyHistory(), [deal()], '2026-12-09')
  const saturday = mergeHistory(wednesday, [deal({ price: 84.9 })], '2026-12-12')
  const offers = saturday.products[productKey(deal())].offers

  assert.equal(offers.length, 1)
  assert.deepEqual(offers[0], {
    firstSeen: '2026-12-09', lastSeen: '2026-12-12', validFrom: '2026-12-09', validTo: '2026-12-15',
    price: 84.9, oldPrice: 129.9, loyaltyPrice: null, unitPrice: 179.8,
  })
  // The input history is left as it was.
  assert.equal(wednesday.products[productKey(deal())].offers[0].lastSeen, '2026-12-09')
})

test('a new offer period of the same product adds an entry, oldest first', () => {
  const history = mergeHistory(
    mergeHistory(emptyHistory(), [deal()], '2026-12-12'),
    [deal({ validFrom: '2026-11-25', validTo: '2026-12-01', price: 99.9 })],
    '2026-11-26',
  )
  assert.deepEqual(history.products[productKey(deal())].offers.map((offer) => offer.price), [99.9, 89.9])
})

test('offers without validity are one offer while the price stays and sightings are close', () => {
  const undated = deal({ validFrom: null, validTo: null })
  let history = mergeHistory(emptyHistory(), [undated], '2026-12-02')
  history = mergeHistory(history, [undated], '2026-12-05')
  assert.equal(history.products[productKey(undated)].offers.length, 1)
  history = mergeHistory(history, [{ ...undated, price: 79.9 }], '2026-12-09')
  history = mergeHistory(history, [undated], '2026-12-30')
  assert.equal(history.products[productKey(undated)].offers.length, 3)
})

test('offers older than two years are pruned and empty products dropped', () => {
  const history = mergeHistory(
    mergeHistory(emptyHistory(), [deal({ validFrom: '2024-11-01', validTo: '2024-11-07' })], '2024-11-01'),
    [deal({ name: 'Jiný produkt', validFrom: '2024-10-01', validTo: '2024-10-07' })],
    '2024-10-01',
  )
  const pruned = pruneHistory(mergeHistory(history, [deal()], '2026-12-12'), '2026-12-12')
  assert.deepEqual(pruned.products[productKey(deal())].offers.map((offer) => offer.validFrom), ['2026-12-09'])
  assert.equal(pruned.products[productKey(deal({ name: 'Jiný produkt' }))], undefined)
})

test('the serialized history parses back to the same data', () => {
  const history = mergeHistory(emptyHistory(), [deal(), deal({ store: 'lidl' })], '2026-12-12', '2026-12-12T06:30:00.000Z')
  assert.deepEqual(JSON.parse(serializeHistory(history)), history)
})

test('statistics leave out the current offer', () => {
  const current = deal({ price: 79.9, oldPrice: 129.9 })
  const history = mergeHistory(historyOf([[99.9, 129.9], [89.9, 119.9]]), [current], '2026-12-12')
  const stats = offerStats(current, history)

  assert.equal(stats.pastCount, 2)
  assert.equal(stats.avgSalePrice, 94.9)
  assert.equal(stats.avgRegularPrice, 124.9)
  assert.equal(stats.minSalePrice, 89.9)
  assert.equal(stats.maxSalePrice, 99.9)
  assert.equal(stats.lastSalePrice, 89.9)
  assert.equal(stats.lowest, true)
  assert.equal(stats.notCheaper, false)
  assert.equal(stats.regularRaised, false)
})

test('a crossed-out price well above the usual regular price is flagged', () => {
  const history = historyOf([[99.9, 119.9], [94.9, 119.9], [99.9, 124.9]])
  const stats = offerStats(deal({ price: 99.9, oldPrice: 159.9 }), history)

  assert.equal(stats.regularRaised, true)
  assert.equal(stats.regularRaisedPercent, 33)
  assert.equal(stats.realDiscountPercent, 17)
  assert.equal(stats.notCheaper, true)
  assert.equal(offerVerdict(deal({ price: 99.9, oldPrice: 159.9 }), stats).title, 'Uměle navýšená běžná cena')
  // Up to 10 % above the median regular price is not flagged.
  assert.equal(offerStats(deal({ price: 99.9, oldPrice: 131.8 }), history).regularRaised, false)
})

test('a price that is not below the average past sale price is not really cheaper', () => {
  const history = historyOf([[89.9, 129.9], [99.9, 129.9]])
  const same = offerStats(deal({ price: 94.9 }), history)
  assert.equal(same.notCheaper, true)
  assert.equal(same.lowest, false)
  assert.equal(offerVerdict(deal({ price: 94.9 }), same).title, 'Ve skutečnosti nijak levnější')

  const cheaper = offerStats(deal({ price: 92.9 }), history)
  assert.equal(cheaper.notCheaper, false)
  assert.equal(cheaper.lowest, false)
  assert.equal(offerVerdict(deal({ price: 92.9 }), cheaper).title, 'Skutečná sleva')

  assert.equal(offerVerdict(deal({ price: 79.9 }), offerStats(deal({ price: 79.9 }), history)).title, 'Nejnižší cena v historii')
})

test('without past offers there is no verdict and no flag', () => {
  const current = deal()
  const stats = offerStats(current, mergeHistory(emptyHistory(), [current], '2026-12-12'))
  assert.equal(stats.pastCount, 0)
  assert.equal(stats.regularRaised || stats.notCheaper || stats.lowest, false)
  assert.equal(offerVerdict(current, stats).title, 'Zatím bez historie')
  assert.equal(offerStats(current, null).pastCount, 0)
})
