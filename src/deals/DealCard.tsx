import { STORES, formatPrice, formatValidity, isUpcoming } from './dealsData'
import type { OfferStats } from './priceHistory'
import { StoreLogo } from './StoreLogo'
import type { Deal } from './types'

const BIG_DISCOUNT_PERCENT = 40

type Props = { deal: Deal; today: string; best: boolean; stats: OfferStats | null; onOpenHistory: (deal: Deal) => void }

/** The flag shown on the card when the price history says something about the discount. */
function historyBadge(stats: OfferStats | null) {
  if (!stats) return null
  if (stats.regularRaised) return { tone: 'warn', label: 'Navýšená běžná cena' }
  if (stats.lowest) return { tone: 'good', label: 'Nejnižší cena v historii' }
  if (stats.notCheaper) return { tone: 'warn', label: 'Není levnější než obvykle' }
  return null
}

export function DealCard({ deal, today, best, stats, onOpenHistory }: Props) {
  const upcoming = isUpcoming(deal, today)
  const store = STORES.find((candidate) => candidate.id === deal.store)
  const packageText = deal.detail.toLowerCase().includes(deal.packageText.toLowerCase()) ? '' : deal.packageText
  const description = [deal.detail, packageText].filter(Boolean).join(' · ')
  const classes = ['deal-card', best && 'deal-card-best', upcoming && 'deal-card-upcoming'].filter(Boolean).join(' ')
  const badge = historyBadge(stats)

  return (
    <article
      className={classes}
      onClick={(event) => {
        // The whole card opens the price history; links and buttons inside keep their own action.
        if (!(event.target as HTMLElement).closest('a, button')) onOpenHistory(deal)
      }}
    >
      {best && <span className="deal-ribbon">Nejnižší cena</span>}
      <div className="deal-card-top">
        <StoreLogo store={deal.store} />
        <span className={`deal-validity ${deal.validTo === today ? 'deal-validity-last' : ''}`}>
          {formatValidity(deal, today)}
        </span>
      </div>

      {badge && <span className={`deal-history-badge deal-history-badge-${badge.tone}`}>{badge.label}</span>}
      <h3>{deal.name}</h3>
      {description && <p className="deal-detail">{description}</p>}

      <div className="deal-price-row">
        <strong className="deal-price">{formatPrice(deal.price)}</strong>
        {deal.oldPrice !== null && <s className="deal-old-price">{formatPrice(deal.oldPrice)}</s>}
        {deal.discountPercent !== null && (
          <span className={`deal-discount ${deal.discountPercent >= BIG_DISCOUNT_PERCENT ? 'deal-discount-big' : ''}`}>
            −{deal.discountPercent} %
          </span>
        )}
      </div>
      <p className="deal-unit">
        <strong>{formatPrice(deal.unitPrice)}</strong> za {deal.unitLabel}
      </p>

      {deal.loyaltyPrice !== null && deal.loyaltyUnitPrice !== null && (
        <p className="deal-loyalty">
          S {store?.loyalty}: <strong>{formatPrice(deal.loyaltyPrice)}</strong>
          <span> ({formatPrice(deal.loyaltyUnitPrice)} za {deal.unitLabel})</span>
        </p>
      )}
      {deal.estimated && (
        <p className="deal-estimated" title="Cena byla k produktu přiřazena automaticky podle rozložení stránky letáku.">
          Cena přečtena z letáku automaticky, ověř ji v letáku.
        </p>
      )}

      <div className="deal-actions">
        <a className="deal-link" href={deal.url} target="_blank" rel="noreferrer">
          {deal.estimated ? 'Otevřít stranu letáku' : store?.linkLabel} <span aria-hidden="true">↗</span>
        </a>
        <button type="button" className="deal-history-button" onClick={() => onOpenHistory(deal)} aria-haspopup="dialog">
          Historie ceny
        </button>
      </div>
    </article>
  )
}
