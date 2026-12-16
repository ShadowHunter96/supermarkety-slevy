import { useEffect, useRef } from 'react'
import { formatPrice } from './dealsData'
import { offerVerdict, type HistoryOffer, type OfferStats } from './priceHistory'
import { StoreLogo } from './StoreLogo'
import type { Deal } from './types'

type Props = {
  deal: Deal
  stats: OfferStats
  historyState: 'loading' | 'ready' | 'failed'
  onClose: () => void
}

function shortDate(iso: string | null) {
  if (!iso) return '?'
  const [year, month, day] = iso.split('-')
  return `${Number(day)}. ${Number(month)}. ${year}`
}

function period(offer: Pick<HistoryOffer, 'validFrom' | 'validTo' | 'firstSeen' | 'lastSeen'>) {
  if (offer.validFrom || offer.validTo) return `${shortDate(offer.validFrom)} – ${shortDate(offer.validTo)}`
  return offer.firstSeen === offer.lastSeen ? `viděno ${shortDate(offer.firstSeen)}` : `viděno ${shortDate(offer.firstSeen)} – ${shortDate(offer.lastSeen)}`
}

/** Sale and regular price of past offers and the current one, as two lines over time. */
function Sparkline({ points }: { points: { sale: number; regular: number | null; current: boolean }[] }) {
  const width = 320
  const height = 96
  const pad = 10
  const values = points.flatMap((point) => point.regular === null ? [point.sale] : [point.sale, point.regular])
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const x = (index: number) => points.length === 1 ? width / 2 : pad + (index * (width - 2 * pad)) / (points.length - 1)
  const y = (value: number) => height - pad - ((value - min) / span) * (height - 2 * pad)
  const line = (key: 'sale' | 'regular') => points
    .map((point, index) => [index, point[key]] as const)
    .filter((entry): entry is readonly [number, number] => entry[1] !== null)
    .map(([index, value], order) => `${order === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(value).toFixed(1)}`)
    .join(' ')

  return (
    <svg className="history-sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Vývoj akční a běžné ceny">
      <path className="history-sparkline-regular" d={line('regular')} />
      <path className="history-sparkline-sale" d={line('sale')} />
      {points.map((point, index) => (
        <g key={index}>
          {point.regular !== null && <circle className="history-sparkline-regular-dot" cx={x(index)} cy={y(point.regular)} r={3} />}
          <circle className={point.current ? 'history-sparkline-current' : 'history-sparkline-sale-dot'} cx={x(index)} cy={y(point.sale)} r={point.current ? 5 : 3.5} />
        </g>
      ))}
    </svg>
  )
}

export function PriceHistoryPanel({ deal, stats, historyState, onClose }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const verdict = offerVerdict(deal, stats)
  const points = [
    ...stats.past.map((offer) => ({ sale: offer.price, regular: offer.oldPrice, current: false })),
    { sale: deal.price, regular: deal.oldPrice, current: true },
  ]

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeButton.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.classList.add('history-open')
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('history-open')
      opener?.focus()
    }
  }, [onClose])

  return (
    <div className="history-layer">
      <div className="history-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="history-panel" role="dialog" aria-modal="true" aria-labelledby="history-title">
        <div className="history-handle" aria-hidden="true" />
        <header className="history-header">
          <div>
            <StoreLogo store={deal.store} />
            <h2 id="history-title">{deal.name}</h2>
            {deal.detail && <p className="history-detail">{deal.detail}</p>}
          </div>
          <button ref={closeButton} type="button" className="history-close" onClick={onClose} aria-label="Zavřít historii ceny">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <div className="history-now">
          <span>Teď</span>
          <strong>{formatPrice(deal.price)}</strong>
          {deal.oldPrice !== null && <s>{formatPrice(deal.oldPrice)}</s>}
          {deal.discountPercent !== null && <em>−{deal.discountPercent} %</em>}
        </div>

        {historyState === 'loading' && <p className="history-note">Načítám historii cen…</p>}
        {historyState === 'failed' && <p className="history-note">Historii cen se nepodařilo načíst.</p>}

        {historyState === 'ready' && (
          <>
            <div className={`history-verdict history-verdict-${verdict.tone}`}>
              <strong>{verdict.title}</strong>
              <p>{verdict.text}</p>
            </div>

            {stats.pastCount > 0 && (
              <>
                <dl className="history-stats">
                  <div>
                    <dt>Průměrná akční cena</dt>
                    <dd>{formatPrice(stats.avgSalePrice!)}</dd>
                  </div>
                  <div>
                    <dt>Průměrná běžná cena</dt>
                    <dd>{stats.avgRegularPrice === null ? 'neuvedena' : formatPrice(stats.avgRegularPrice)}</dd>
                  </div>
                  <div>
                    <dt>Nejnižší / nejvyšší</dt>
                    <dd>{formatPrice(stats.minSalePrice!)} / {formatPrice(stats.maxSalePrice!)}</dd>
                  </div>
                  <div>
                    <dt>Naposledy v akci</dt>
                    <dd>{formatPrice(stats.lastSalePrice!)} <span>({shortDate(stats.lastSeen)})</span></dd>
                  </div>
                </dl>
                <p className="history-count">
                  {stats.pastCount === 1 ? '1 minulá akce' : stats.pastCount <= 4 ? `${stats.pastCount} minulé akce` : `${stats.pastCount} minulých akcí`}
                  {' '}téhož produktu v tomto obchodě za poslední 2 roky.
                </p>

                <figure className="history-chart">
                  <Sparkline points={points} />
                  <figcaption>
                    <span className="history-key history-key-sale">akční cena</span>
                    <span className="history-key history-key-regular">běžná (přeškrtnutá) cena</span>
                  </figcaption>
                </figure>

                <table className="history-table">
                  <thead>
                    <tr>
                      <th scope="col">Období</th>
                      <th scope="col">Akční</th>
                      <th scope="col">Běžná</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="is-current">
                      <td>
                        {deal.validFrom || deal.validTo ? period({ validFrom: deal.validFrom, validTo: deal.validTo, firstSeen: '', lastSeen: '' }) : 'bez uvedené platnosti'}
                        {' '}<span>(teď)</span>
                      </td>
                      <td>{formatPrice(deal.price)}</td>
                      <td>{deal.oldPrice === null ? '–' : formatPrice(deal.oldPrice)}</td>
                    </tr>
                    {[...stats.past].reverse().map((offer) => (
                      <tr key={`${offer.firstSeen}|${offer.validFrom}|${offer.validTo}|${offer.price}`}>
                        <td>{period(offer)}</td>
                        <td>{formatPrice(offer.price)}</td>
                        <td>{offer.oldPrice === null ? '–' : formatPrice(offer.oldPrice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}

        <p className="history-footnote">
          Historie vzniká z nabídek načtených při každé aktualizaci (středa a sobota ráno). Stejná akce viděná vícekrát
          se počítá jednou. Produkt se porovnává jen se stejným názvem a balením ve stejném obchodě.
        </p>
      </aside>
    </div>
  )
}
