import type { StoreId } from './types'

const NAMES: Record<StoreId, string> = { lidl: 'Lidl', kaufland: 'Kaufland', albert: 'albert', penny: 'PENNY', makro: 'makro' }

/** A wordmark in the store's colours; the official logo artwork is a trademark and is not copied. */
export function StoreLogo({ store, size = 'regular' }: { store: StoreId; size?: 'regular' | 'large' }) {
  return (
    <span className={`store-logo store-logo-${store} store-logo-${size}`}>
      <span className="store-logo-mark" aria-hidden="true" />
      {NAMES[store]}
    </span>
  )
}
