export type StoreId = 'lidl' | 'kaufland' | 'albert' | 'penny' | 'makro'
export type CategoryId = 'chicken' | 'beef' | 'pork' | 'turkey' | 'offal' | 'fish' | 'seafood' | 'milk' | 'pizza'

export type Deal = {
  store: StoreId
  category: CategoryId
  kind: string
  name: string
  detail: string
  packageText: string
  price: number
  oldPrice: number | null
  discountPercent: number | null
  /** Price with the store's loyalty card or app, when it is lower than `price`. */
  loyaltyPrice: number | null
  /** `price` converted to the category's comparison unit (`unitLabel`). */
  unitPrice: number
  loyaltyUnitPrice: number | null
  unitLabel: string
  validFrom: string | null
  validTo: string | null
  url: string
  /** The price was matched to the product by its position in a leaflet and may be wrong. */
  estimated: boolean
}

export type StoreStatus = {
  id: StoreId
  name: string
  sourceUrl: string
  ok: boolean
  fetchedAt: string | null
  error?: string
}

export type DealsData = {
  generatedAt: string
  stores: StoreStatus[]
  deals: Deal[]
}
