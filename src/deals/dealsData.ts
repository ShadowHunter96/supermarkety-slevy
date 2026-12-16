import type { CategoryId, Deal, StoreId } from './types'

export const CATEGORIES: { id: CategoryId; title: string; comparedBy: string; kinds: { id: string; label: string }[] }[] = [
  {
    id: 'chicken',
    title: 'Kuře',
    comparedBy: 'cena za 1\u00a0kg',
    kinds: [
      { id: 'whole', label: 'Celé kuře' },
      { id: 'thighs', label: 'Stehna a čtvrtky' },
      { id: 'breast', label: 'Prsa' },
      { id: 'wings', label: 'Křídla' },
      { id: 'other', label: 'Ostatní' },
    ],
  },
  {
    id: 'beef',
    title: 'Hovězí',
    comparedBy: 'cena za 1\u00a0kg',
    kinds: [
      { id: 'hind', label: 'Zadní' },
      { id: 'fore', label: 'Přední' },
      { id: 'shank', label: 'Kližka' },
      { id: 'other', label: 'Ostatní' },
    ],
  },
  {
    id: 'pork',
    title: 'Vepřové',
    comparedBy: 'cena za 1\u00a0kg',
    kinds: [
      { id: 'neck', label: 'Krkovice' },
      { id: 'chop', label: 'Kotleta a pečeně' },
      { id: 'shoulder', label: 'Plec a kýta' },
      { id: 'belly', label: 'Bůček a žebra' },
      { id: 'other', label: 'Ostatní' },
    ],
  },
  {
    id: 'turkey',
    title: 'Krůtí',
    comparedBy: 'cena za 1\u00a0kg',
    kinds: [
      { id: 'whole', label: 'Celá krůta' },
      { id: 'breast', label: 'Prsa' },
      { id: 'thighs', label: 'Stehna' },
      { id: 'other', label: 'Ostatní' },
    ],
  },
  {
    id: 'offal',
    title: 'Vnitřnosti',
    comparedBy: 'cena za 1\u00a0kg',
    kinds: [
      { id: 'liver', label: 'Játra' },
      { id: 'hearts', label: 'Srdce' },
      { id: 'gizzards', label: 'Žaludky' },
      { id: 'other', label: 'Ostatní' },
    ],
  },
  {
    id: 'fish',
    title: 'Losos a tuňák',
    comparedBy: 'cena za 100\u00a0g',
    kinds: [
      { id: 'salmon', label: 'Losos' },
      { id: 'tuna', label: 'Tuňák' },
    ],
  },
  {
    id: 'seafood',
    title: 'Kalamáry a chobotnice',
    comparedBy: 'cena za 100\u00a0g',
    kinds: [
      { id: 'squid', label: 'Kalamáry' },
      { id: 'octopus', label: 'Chobotnice' },
    ],
  },
  {
    id: 'milk',
    title: 'Mléko',
    comparedBy: 'cena za 1\u00a0litr',
    kinds: [
      { id: 'uht', label: 'Trvanlivé' },
      { id: 'fresh', label: 'Čerstvé' },
      { id: 'other', label: 'Ostatní' },
    ],
  },
  { id: 'pizza', title: 'Pizza', comparedBy: 'cena za 100\u00a0g', kinds: [] },
]

export const STORES: { id: StoreId; name: string; loyalty: string; linkLabel: string }[] = [
  { id: 'lidl', name: 'Lidl', loyalty: 'Lidl Plus', linkLabel: 'Zobrazit v Lidlu' },
  { id: 'kaufland', name: 'Kaufland', loyalty: 'Kaufland Card', linkLabel: 'Otevřít nabídku Kauflandu' },
  { id: 'albert', name: 'Albert', loyalty: 'aplikací Můj Albert', linkLabel: 'Otevřít stranu letáku' },
  { id: 'penny', name: 'Penny', loyalty: 'PENNY kartou', linkLabel: 'Zobrazit v Penny' },
  { id: 'makro', name: 'Makro', loyalty: 'kartou Makro', linkLabel: 'Otevřít leták Makro' },
]

export function todayIso(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function isUpcoming(deal: Deal, today: string) {
  return deal.validFrom !== null && deal.validFrom > today
}

/** Offers that have not expired yet, cheapest per comparison unit first. */
export function currentDeals(deals: Deal[], today: string) {
  return deals
    .filter((deal) => deal.validTo === null || deal.validTo >= today)
    .sort((a, b) => a.unitPrice - b.unitPrice || Number(isUpcoming(a, today)) - Number(isUpcoming(b, today)))
}

/** The cheapest offer you can buy today; an upcoming one only when nothing is running yet. */
export function cheapestDeal(deals: Deal[], today: string) {
  const sorted = currentDeals(deals, today)
  return sorted.find((deal) => !isUpcoming(deal, today)) ?? sorted[0]
}

const priceFormat = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function formatPrice(value: number) {
  return `${priceFormat.format(value)} Kč`
}

function shortDate(iso: string) {
  const [, month, day] = iso.split('-')
  return `${Number(day)}. ${Number(month)}.`
}

export function formatValidity(deal: Deal, today: string) {
  if (!deal.validTo) return deal.validFrom && deal.validFrom > today ? `od ${shortDate(deal.validFrom)}` : 'bez uvedené platnosti'
  if (isUpcoming(deal, today)) return `od ${shortDate(deal.validFrom!)} do ${shortDate(deal.validTo)}`
  return deal.validTo === today ? 'končí dnes' : `do ${shortDate(deal.validTo)}`
}

export function formatDay(iso: string) {
  return new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(iso))
}

export function formatOfferCount(count: number) {
  return `${count} ${count === 1 ? 'nabídka' : count >= 2 && count <= 4 ? 'nabídky' : 'nabídek'}`
}
