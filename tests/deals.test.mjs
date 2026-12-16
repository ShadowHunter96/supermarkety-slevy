import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parseLeafletPage, parseLeafletValidity } from '../scripts/deals/albertLayout.mjs'
import { classifyProduct, toDeal } from '../scripts/deals/classify.mjs'
import { parseKauflandPage } from '../scripts/deals/kaufland.mjs'
import { parseLidlPage } from '../scripts/deals/lidl.mjs'
import { mergePennyDeals, pennyLeafletFolders, pennyPageValidity } from '../scripts/deals/penny.mjs'
import { parsePennyLeafletPage, parsePennyValidity } from '../scripts/deals/pennyLeaflet.mjs'

async function leafletPage(number) {
  const items = JSON.parse(await readFile(new URL(`./fixtures/albert-page-${number}.json`, import.meta.url), 'utf8'))
  return new Map(parseLeafletPage(items).map((offer) => [offer.name, offer]))
}

const offer = (overrides) => ({ store: 'kaufland', name: 'Kuře bez drobů', quantityText: 'cena za 1 kg', price: 59.9, url: 'https://example.test', ...overrides })

test('raw offal of any animal gets its own category, processed liver products do not', () => {
  assert.deepEqual(classifyProduct('Kuřecí játra 500 g'), { category: 'offal', kind: 'liver' })
  assert.deepEqual(classifyProduct('KUŘECÍ JÁTRA'), { category: 'offal', kind: 'liver' })
  assert.deepEqual(classifyProduct('Vepřová játra'), { category: 'offal', kind: 'liver' })
  assert.deepEqual(classifyProduct('Kuřecí srdce'), { category: 'offal', kind: 'hearts' })
  assert.deepEqual(classifyProduct('Kuřecí žaludky'), { category: 'offal', kind: 'gizzards' })
  assert.deepEqual(classifyProduct('Vepřové ledvinky'), { category: 'offal', kind: 'other' })
  assert.deepEqual(classifyProduct('Hovězí dršťky'), { category: 'offal', kind: 'other' })
  assert.deepEqual(classifyProduct('Vepřový jazyk'), { category: 'offal', kind: 'other' })
  assert.deepEqual(classifyProduct('Kuřecí prsa'), { category: 'chicken', kind: 'breast' })
  assert.deepEqual(classifyProduct('Kuře bez drobů'), { category: 'chicken', kind: 'whole' })
  assert.deepEqual(classifyProduct('Krůta s droby mražená'), { category: 'turkey', kind: 'whole' })
  for (const name of ['Játrová paštika', 'Kuřecí játrová paštika', 'Játrovky', 'Dršťková polévka', 'Fazole ledvinové', 'Játrové knedlíčky', 'Vepřová játra na cibulce s rýží', 'Dr. Oetker Srdíčka', 'Super srdíčka Emco']) {
    assert.equal(classifyProduct(name), null, name)
  }
  assert.equal(toDeal(offer({ name: 'Kuřecí játra', quantityText: '500 g', price: 39.9 })).unitPrice, 79.8)
})

test('raw beef, pork and turkey cuts get their own categories, processed meat does not', () => {
  const cases = {
    'Hovězí zadní bez kosti – kýta': ['beef', 'hind'],
    'Hovězí nízká roštěná': ['beef', 'hind'],
    'Hovězí svíčková': ['beef', 'hind'],
    'K-Mistři od fochu Hovězí přední': ['beef', 'fore'],
    'Hovězí hrudí bez kosti': ['beef', 'fore'],
    'Hovězí falešná svíčková': ['beef', 'fore'],
    'Irská hovězí kližka pultový prodej': ['beef', 'shank'],
    'Hovězí maso na guláš': ['beef', 'other'],
    'Hovězí mleté maso': ['beef', 'other'],
    'Vepřová krkovice bez kosti, v celku': ['pork', 'neck'],
    'Krkovice bez kosti': ['pork', 'neck'],
    'Vepřová kotleta s kostí': ['pork', 'chop'],
    'VEPŘOVÁ PEČENĚ': ['pork', 'chop'],
    'Vepřová plec': ['pork', 'shoulder'],
    'Vepřová kýta bez kosti': ['pork', 'shoulder'],
    'Vepřový bůček': ['pork', 'belly'],
    'VEPŘOVÝ BOK S KOSTÍ': ['pork', 'belly'],
    'K-Mistři od fochu Vepřová žebírka': ['pork', 'belly'],
    'Mleté vepřové maso': ['pork', 'other'],
    'Mleté maso vepřové a hovězí': ['pork', 'other'],
    'Vepřová panenská svíčková': ['pork', 'other'],
    'Krůtí prsa XXL': ['turkey', 'breast'],
    'Krůtí spodní stehna paličky': ['turkey', 'thighs'],
    'Krůtí řízky': ['turkey', 'other'],
  }
  for (const [name, [category, kind]] of Object.entries(cases)) {
    assert.deepEqual(classifyProduct(name), { category, kind }, name)
  }
  assert.deepEqual(classifyProduct('K-Mistři od fochu Vepřová plec', 's kůží, na pečení'), { category: 'pork', kind: 'shoulder' })
  assert.deepEqual(classifyProduct('Vepřová játra'), { category: 'offal', kind: 'liver' })
  assert.deepEqual(classifyProduct('Krůtí játra'), { category: 'offal', kind: 'liver' })
  for (const name of ['Vepřová šunka', 'Krůtí šunka', 'Krůtí párky', 'Anglická slanina', 'Vepřová slanina', 'Kostelecké uzeniny Vepřové klobásy',
    'K-Mistři od fochu Uzená vepřová kýta', 'UZENÁ KRKOVICE ŘEZNÍKŮV TALÍŘ', 'Vepřové sádlo', 'Škvařené vepřové sádlo', 'Hovězí jerky',
    'Hovězí guláš', 'Hovězí vývar', 'Vepřová pečená kýta', 'Trhané vepřové', 'Excellent Krůtí roláda', 'Lasagne s hovězím masem',
    'VEPŘOVÝ BURGER PENNY TO GO', 'Croissant s krůtím párkem', 'Svíčková na smetaně', 'Krůtí salám', 'Vepřová paštika']) {
    assert.equal(classifyProduct(name), null, name)
  }
  assert.equal(classifyProduct('K-Jarmark Vepřové', 've vlastní šťávě'), null)
  assert.equal(classifyProduct('VEPŘOVÉ, KRŮTÍ MASO MEINING', 'sterilované 400 g'), null)
  assert.deepEqual(classifyProduct('Kuřecí prsní řízky'), { category: 'chicken', kind: 'breast' })
  assert.equal(toDeal(offer({ name: 'Vepřová krkovice', price: 92.9 })).unitPrice, 92.9)
})

test('only raw chicken, beef, pork, turkey, salmon/tuna, squid/octopus, milk and pizza are followed', () => {
  assert.deepEqual(classifyProduct('K-Purland Kuře bez drobů', 'balené'), { category: 'chicken', kind: 'whole' })
  assert.deepEqual(classifyProduct('Kuřecí stehenní řízky'), { category: 'chicken', kind: 'thighs' })
  assert.deepEqual(classifyProduct('Kuřecí prsní řízky'), { category: 'chicken', kind: 'breast' })
  assert.deepEqual(classifyProduct('Kuřecí špalíčky XXL'), { category: 'chicken', kind: 'other' })
  assert.deepEqual(classifyProduct('Sun&Sea Tuňák'), { category: 'fish', kind: 'tuna' })
  assert.deepEqual(classifyProduct('K-Gold Edition Chobotnice', '2 chapadla'), { category: 'seafood', kind: 'octopus' })
  assert.deepEqual(classifyProduct('Kalamáry kroužky v těstíčku'), { category: 'seafood', kind: 'squid' })
  assert.deepEqual(classifyProduct('Olihně čištěné, mražené'), { category: 'seafood', kind: 'squid' })
  assert.deepEqual(classifyProduct('Pragolaktos Mléko trvanlivé'), { category: 'milk', kind: 'uht' })
  assert.deepEqual(classifyProduct('Dr.Oetker Pizza Ristorante', 'Prosciutto'), { category: 'pizza', kind: 'pizza' })

  for (const name of ['Vodňanské kuřecí párky', 'Giana Tuňákový salát', 'Krajanka Kefírové mléko', 'Felix s lososem', 'Těsto na pizzu', 'Hovězí vývar', 'Chobotnice plyšová', 'Salát s kalamáry']) {
    assert.equal(classifyProduct(name), null, name)
  }
})

test('deals are compared by a unit price derived from the printed package', () => {
  const tuna = toDeal(offer({ name: 'Sun&Sea Tuňák', quantityText: '3x70 g JVP-80 g/3x56 g', price: 64.9, oldPrice: 145.9, discountPercent: 55 }))
  assert.equal(tuna.unitPrice, 30.9)
  assert.equal(tuna.unitLabel, '100 g')

  // A package range is priced by its smallest size so the comparison never flatters the offer.
  const pizza = toDeal(offer({ name: 'Dr.Oetker Pizza Ristorante', quantityText: '295 g-360 g', price: 54.9, oldPrice: 89.9, loyaltyPrice: 49.9 }))
  assert.equal(pizza.unitPrice, 18.61)
  assert.equal(pizza.loyaltyUnitPrice, 16.92)
  assert.equal(pizza.discountPercent, 39)

  assert.equal(toDeal(offer({ name: 'LEGO Minecraft Kuřecí žokej', quantityText: 'cena za 1 kus' })), null)
  assert.equal(toDeal(offer({ name: 'Dřevěná pizza', quantityText: 'cena za 1 sadu' })), null)
  assert.equal(toDeal(offer({ name: 'Pizza šunková', quantityText: '75 g', price: 17.9 })), null)
})

test('leaflet prices are paired with the right product in a dense page', async () => {
  const offers = await leafletPage(21)

  // Verified through the printed unit price even though another badge is closer.
  const organic = offers.get("Nature's Promise Bio Kuřecí spodní stehna")
  assert.deepEqual([organic.price, organic.oldPrice, organic.verified], [109.9, 139.9, true])

  // Neighbouring tiles: each badge sits between two product names.
  assert.equal(offers.get('Hovězí zadní bez kosti – kýta').price, 299)
  assert.equal(offers.get('Hovězí nízká roštěná').price, 379)
  assert.equal(offers.get('Tilápie – filet').price, 23.9)
  assert.deepEqual([offers.get('Tuňák – steak').price, offers.get('Tuňák – steak').discountPercent], [35.9, 10])

  assert.equal(offers.get('Albertovo čerstvé Kuře bez drobů a 2 čtvrtky').price, 59.9)
  assert.equal(offers.get('Albertovo čerstvé Kuřecí horní a spodní stehna mix').price, 89.9)
  assert.deepEqual([offers.get('Kuřecí prsní řízky').price, offers.get('Kuřecí prsní řízky').oldPrice], [99.9, 229])
})

test('leaflet app prices and weekend-only offers are told apart', async () => {
  const offers = await leafletPage(9)

  const milk = offers.get('Trvanlivé mléko 3,5%')
  assert.deepEqual([milk.price, milk.appPrice, milk.oldPrice], [16.9, 11.9, 27.9])
  assert.equal(milk.validTo, null)

  const quarters = offers.get('Albertovo čerstvé Kuřecí zadní čtvrtky')
  assert.deepEqual([quarters.price, quarters.oldPrice, quarters.discountPercent], [54.9, 109.9, 50])
  assert.deepEqual([quarters.validFrom, quarters.validTo], ['2026-12-11', '2026-12-13'])

  // "▼ 7,90 Kč" is the lowest price of the past 30 days, not the offer.
  assert.equal(offers.get('Trvanlivé mléko 1,5%').price, 8.9)
})

test('leaflet validity is read from the cover, including a New Year overlap', () => {
  assert.deepEqual(parseLeafletValidity('Od 9. 12. do 15. 12. 2026 www.albert.cz'), { validFrom: '2026-12-09', validTo: '2026-12-15' })
  assert.deepEqual(parseLeafletValidity('Od 30. 12. do 5. 1. 2027'), { validFrom: '2026-12-30', validTo: '2027-01-05' })
})

test('Kaufland offers skip non-food sections and respect section sale dates', () => {
  const section = (name, offers, dates = {}) => ({ name, salesFrom: '2026-12-09', salesTo: '2026-12-15', ...dates, offers })
  const item = (klNr, title, extra = {}) => ({ klNr, title, subtitle: '', price: 10, unit: '1 kg', dateFrom: '2026-12-09', dateTo: '2026-12-15', ...extra })
  const data = {
    component: 'OfferTemplate',
    props: { offerData: { cycles: [{ categories: [
      section('01_Maso__drůbež__uzeniny', [
        item('1', 'K-Purland', { subtitle: 'Kuře bez drobů\nbalené', formattedOldPrice: '89,90', loyaltyFormattedPrice: '8,90' }),
        item('4', 'Krůta s droby', { subtitle: 'mražená', price: 407.6, unit: 'cena za 1 kg', formattedBasePrice: '(=1 kg 119,89)' }),
      ]),
      section('09_Drogerie__dětská_výživa_a_péče__krmiva', [item('2', 'Krmivo s kuřecím')]),
      section('CZ261211S', [item('2', 'Krmivo s kuřecím'), item('3', 'Kuřecí křídla')], { salesFrom: '2026-12-11', salesTo: '2026-12-13' }),
    ] }] } },
  }
  const html = `<script>window.SSR = window.SSR || {}; window.SSR['abc'] = ${JSON.stringify(data)};</script>`

  const offers = parseKauflandPage(html)

  assert.deepEqual(offers.map((entry) => entry.name.trim()), ['K-Purland Kuře bez drobů', 'Krůta s droby mražená', 'Kuřecí křídla'])
  // A whole turkey priced per piece although listed "cena za 1 kg": its weight comes from the base price.
  assert.deepEqual([offers[1].quantityText, offers[1].packageText], ['3400 g', 'kus cca 3,4 kg'])
  assert.equal(toDeal(offers[1]).unitPrice, 119.88)
  assert.deepEqual([offers[0].detail, offers[0].oldPrice, offers[0].loyaltyPrice], ['balené', 89.9, 8.9])
  assert.deepEqual([offers[2].validFrom, offers[2].validTo], ['2026-12-11', '2026-12-13'])
})

test('Lidl offers come from the product tiles embedded in a category page', () => {
  const tile = (product) => `<div data-grid-data="${JSON.stringify(product).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></div>`
  const html = tile({
    fullTitle: '- Kuřecí zadní čtvrtky',
    canonicalUrl: '/p/kureci-zadni-ctvrtky/p1',
    keyfacts: { description: '<ul><li>chlazené</li></ul>' },
    price: { price: 59.9, basePrice: { text: 'cena za 1 kg' } },
    regionsPrices: { 1: { currentPrice: { discount: { discountText: 'Ušetřete* 25%' } } } },
    storeStartDate: 1797202800,
    storeEndDate: 1798153199,
  }) + tile({
    fullTitle: 'MILKPOL Máslo',
    price: { price: 24.9, oldPrice: 39.9, packaging: { text: '250 g' }, basePrice: { text: '1 kg = 99,60 Kč' }, discount: { percentageDiscount: 38 } },
  })

  const [chicken, butter] = parseLidlPage(html)

  assert.deepEqual(
    [chicken.name, chicken.quantityText, chicken.discountPercent, chicken.validFrom, chicken.validTo, chicken.url],
    ['Kuřecí zadní čtvrtky', 'cena za 1 kg', 25, '2026-12-14', '2026-12-24', 'https://www.lidl.cz/p/kureci-zadni-ctvrtky/p1'],
  )
  assert.deepEqual([butter.quantityText, butter.oldPrice, butter.discountPercent], ['250 g', 39.9, 38])
})

async function pennyLeaflet() {
  return JSON.parse(await readFile(new URL('./fixtures/penny-leaflet-pages.json', import.meta.url), 'utf8'))
}

test('Penny leaflet badges are paired with their products', async () => {
  const pages = new Map((await pennyLeaflet()).map((page) => [page.number, new Map(parsePennyLeafletPage(page.items).map((offer) => [offer.name, offer]))]))
  const pick = (page, name, ...keys) => keys.map((key) => pages.get(page).get(name)?.[key])

  // Sold by weight with the price per 100 g on the badge, confirmed by "cena za 1 kg 199 Kč".
  assert.deepEqual(pick(1, 'LOSOS FILET S KŮŽÍ', 'price', 'quantityText', 'verified'), [19.9, '100 g', true])
  // No unit price to confirm it: paired by position, like the confirmed badges on the page.
  assert.deepEqual(pick(1, 'KUŘECÍ PRSA S KOSTÍ', 'price', 'oldPrice', 'quantityText', 'verified'), [89.9, 139.9, '1000 g', false])
  assert.deepEqual(pick(7, 'ČERSTVÉ MLÉKO 1,5% KARLOVA KORUNA', 'price', 'oldPrice', 'quantityText'), [17.9, 21.9, '1000 ml'])
  assert.deepEqual(pick(7, 'MLÉKO ACIDOFILNÍ KARLOVA KORUNA', 'price', 'verified'), [25.9, true])
  // The unit price is per drained weight, which tells which badge belongs to the tuna.
  assert.deepEqual(pick(14, 'TUŇÁK STEAK MARINNA', 'price', 'oldPrice', 'quantityText'), [32.9, 49.9, '140 g'])
  // "Super Cena!" badge to the right of the text; the badge on the left belongs to the ice cream.
  assert.deepEqual(pick(9, 'PIZZA', 'price', 'quantityText', 'packageText'), [29.9, '275 g', '275/305 g'])
  // A PENNY Karta badge shows the card price; the regular price is printed under it.
  assert.deepEqual(pick(9, 'BROKOLICE MRAZIVÁ ČERSTVOST', 'price', 'loyaltyPrice', 'detail'), [29.9, 19.9, 'mražená | 450 g (běžně za 66,44 Kč)'])

  const deal = toDeal({ store: 'penny', ...pages.get(1).get('KUŘECÍ PRSA S KOSTÍ'), url: 'https://example.test', estimated: true })
  assert.deepEqual([deal.category, deal.kind, deal.unitPrice, deal.estimated], ['chicken', 'breast', 89.9, true])
})

test('Penny leaflet: an ambiguous badge is left out rather than guessed', async () => {
  const [page] = await pennyLeaflet()
  // Two products, no unit price and badges in an unusual place: no pair beats a wrong pair.
  assert.equal(parsePennyLeafletPage(page.items).some((offer) => offer.name === 'KÁVA JIHLAVANKA STANDARD'), false)
})

test('Penny leaflet links, validity and merging with online offers', async () => {
  assert.deepEqual(pennyLeafletFolders('href="https://files.rewe.co.at/PennyIntLeaflet/CZ/09_12_2026_ls" "https:\\u002F\\u002Ffiles.rewe.co.at\\u002FPennyIntLeaflet\\u002FCZ\\u002F09_12_2026_ls"'), ['09_12_2026_ls'])
  assert.deepEqual(parsePennyValidity('Nabídka platná od středy 9. 12. do úterý 15. 12. 2026 Platnost: 9. 12. – 15. 12.', '2026'),
    [{ validFrom: '2026-12-09', validTo: '2026-12-15' }])
  assert.deepEqual(parsePennyValidity('Nabídka platná od středy 30. 12. do úterý 5. 1. 2027', '2026'), [{ validFrom: '2026-12-30', validTo: '2027-01-05' }])

  const page = (text) => ({ items: [{ s: text }] })
  const validity = pennyPageValidity([
    page('Nabídka platná od středy 9. 12. do úterý 15. 12. 2026'),
    page('Nabídka platí od pondělí 14. 12. do úterý 15. 12. 2026'),
    page('Nabídka platná od středy 9. 12. do neděle 13. 12. 2026 Nabídka platná od středy 9. 12. do úterý 15. 12. 2026'),
    page('bez data'),
    page('Platnost: 9. 12. – 15. 12.'),
  ], '09_12_2026_ls')
  assert.deepEqual(validity.map((range) => range.validTo), ['2026-12-15', '2026-12-15', '2026-12-15', '2026-12-15', '2026-12-15'])
  assert.equal(validity[1].validFrom, '2026-12-14')

  const online = [{ category: 'milk', price: 17.9, name: 'Mléko čerstvé' }]
  const leaflet = [{ category: 'milk', price: 17.9, name: 'ČERSTVÉ MLÉKO' }, { category: 'chicken', price: 89.9, name: 'KUŘECÍ PRSA' }]
  assert.deepEqual(mergePennyDeals(online, leaflet).map((deal) => deal.name), ['Mléko čerstvé', 'KUŘECÍ PRSA'])
})
