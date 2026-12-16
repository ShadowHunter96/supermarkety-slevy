import { useCallback, useEffect, useMemo, useState } from 'react'
import '../index.css'
import './deals.css'
import { DealCard } from './DealCard'
import { CATEGORIES, STORES, cheapestDeal, currentDeals, formatDay, formatOfferCount, formatPrice, isUpcoming, todayIso } from './dealsData'
import { offerStats, type PriceHistory } from './priceHistory'
import { PriceHistoryPanel } from './PriceHistoryPanel'
import { SiteNav } from '../site/SiteNav'
import { SitePromo } from '../site/SitePromo'
import { StoreLogo } from './StoreLogo'
import { applyTheme, currentTheme } from './theme'
import type { CategoryId, Deal, DealsData, StoreId } from './types'

const ALL_KINDS = 'all'

export function DealsApp() {
  const [data, setData] = useState<DealsData | null>(null)
  const [error, setError] = useState('')
  const [hiddenStores, setHiddenStores] = useState<StoreId[]>([])
  const [kinds, setKinds] = useState<Partial<Record<CategoryId, string>>>({})
  const [theme, setTheme] = useState(currentTheme)
  const [history, setHistory] = useState<PriceHistory | null>(null)
  const [historyState, setHistoryState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [openDeal, setOpenDeal] = useState<Deal | null>(null)
  const closeHistory = useCallback(() => setOpenDeal(null), [])
  const today = useMemo(() => todayIso(), [])

  useEffect(() => {
    let cancelled = false
    fetch(new URL('data/deals.json', document.baseURI), { cache: 'no-cache' })
      .then((response) => {
        if (!response.ok) throw new Error(`Nabídky se nepodařilo načíst (${response.status}).`)
        return response.json() as Promise<DealsData>
      })
      .then((loaded) => {
        if (!cancelled) setData(loaded)
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Nabídky se nepodařilo načíst.')
      })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    fetch(new URL('data/price-history.json', document.baseURI), { cache: 'no-cache' })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status))
        return response.json() as Promise<PriceHistory>
      })
      .then((loaded) => {
        if (!cancelled) {
          setHistory(loaded)
          setHistoryState('ready')
        }
      })
      .catch(() => {
        if (!cancelled) setHistoryState('failed')
      })
    return () => { cancelled = true }
  }, [])

  const statsByDeal = useMemo(
    () => new Map((data?.deals ?? []).map((deal) => [deal, history ? offerStats(deal, history) : null])),
    [data, history],
  )

  const deals = useMemo(
    () => currentDeals(data?.deals ?? [], today).filter((deal) => !hiddenStores.includes(deal.store)),
    [data, hiddenStores, today],
  )

  // Stores that answered fine but have none of the tracked products on sale right now.
  const storesWithoutDeals = useMemo(() => {
    if (!data) return []
    const withDeals = new Set(currentDeals(data.deals, today).map((deal) => deal.store))
    return STORES.filter((store) => {
      const status = data.stores.find((candidate) => candidate.id === store.id)
      return status?.ok && status.fetchedAt && !withDeals.has(store.id)
    })
  }, [data, today])

  const toggleStore = (store: StoreId) => {
    setHiddenStores((current) => current.includes(store) ? current.filter((id) => id !== store) : [...current, store])
  }

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next)
    setTheme(next)
  }

  return (
    <div className="deals-shell">
      <header className="deals-topbar">
        <a className="deals-brand" href="./" aria-label="Slevy v supermarketech">
          <span className="deals-brand-mark" aria-hidden="true">%</span>
          <span>Slevy <strong>v supermarketech</strong></span>
        </a>
        <div className="deals-topbar-actions">
          <button
            type="button"
            className="deals-theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
            title={theme === 'dark' ? 'Světlý režim' : 'Tmavý režim'}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {theme === 'dark' ? (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </>
              ) : (
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              )}
            </svg>
          </button>
        </div>
      </header>

      <div className="promo-layout">
      <main>
        <section className="deals-hero">
          <p className="deals-eyebrow">Akční nabídky Lidlu, Kauflandu, Albertu, Penny a Makra</p>
          <h1>Kde je teď <span>nejlevněji?</span></h1>
          <p className="deals-hero-text">
            Kuře, hovězí, vepřové, krůtí, vnitřnosti, losos a tuňák, kalamáry a chobotnice, mléko a pizza v aktuálních akcích, přepočítané
            na stejnou jednotku, aby šly ceny mezi obchody porovnat.
          </p>
          <div className="deals-highlights">
            {CATEGORIES.map((category) => {
              const best = cheapestDeal(deals.filter((deal) => deal.category === category.id), today)
              return (
                <a className="deals-highlight" href={`#${category.id}`} key={category.id}>
                  <span className="deals-highlight-title">{category.title}</span>
                  {best ? (
                    <>
                      <strong>{formatPrice(best.unitPrice)}</strong>
                      <span className="deals-highlight-unit">za {best.unitLabel}{isUpcoming(best, today) ? ' · brzy' : ''}</span>
                      <StoreLogo store={best.store} />
                    </>
                  ) : (
                    <span className="deals-highlight-unit">{data ? 'teď bez akce' : 'načítám…'}</span>
                  )}
                </a>
              )
            })}
          </div>
        </section>

        <section className="deals-toolbar" aria-label="Obchody">
          <span className="deals-toolbar-label">Zobrazit obchody</span>
          <div className="deals-store-toggles">
            {STORES.map((store) => {
              const status = data?.stores.find((candidate) => candidate.id === store.id)
              const shown = !hiddenStores.includes(store.id)
              return (
                <button
                  type="button"
                  key={store.id}
                  className={`deals-store-toggle ${shown ? 'is-on' : ''}`}
                  aria-pressed={shown}
                  onClick={() => toggleStore(store.id)}
                >
                  <StoreLogo store={store.id} size="large" />
                  <span className={`deals-store-status ${status && !status.ok ? 'is-stale' : ''}`}>
                    {!status ? '…'
                      : !status.fetchedAt ? 'data zatím nejsou'
                        : status.ok ? `aktualizováno ${formatDay(status.fetchedAt)}`
                          : `poslední data z ${formatDay(status.fetchedAt)}`}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {storesWithoutDeals.length > 0 && (
          <ul className="deals-notes">
            {storesWithoutDeals.map((store) => (
              <li key={store.id}>{store.name} tento týden nemá v akci žádný ze sledovaných produktů.</li>
            ))}
          </ul>
        )}

        {error && <div className="deals-alert" role="alert">{error}</div>}
        {!data && !error && <div className="deals-empty">Načítám nabídky…</div>}

        {data && (
          <nav className="deals-nav" aria-label="Kategorie">
            {CATEGORIES.map((category) => (
              <a key={category.id} href={`#${category.id}`}>
                {category.title}
                <span>{deals.filter((deal) => deal.category === category.id).length}</span>
              </a>
            ))}
          </nav>
        )}

        {data && CATEGORIES.map((category) => {
          const inCategory = deals.filter((deal) => deal.category === category.id)
          const availableKinds = category.kinds.filter((kind) => inCategory.some((deal) => deal.kind === kind.id))
          const selected = availableKinds.some((kind) => kind.id === kinds[category.id]) ? kinds[category.id] : ALL_KINDS
          const shown = selected === ALL_KINDS ? inCategory : inCategory.filter((deal) => deal.kind === selected)
          const best = cheapestDeal(shown, today)
          return (
            <section className="deals-category" id={category.id} key={category.id}>
              <div className="deals-category-heading">
                <div>
                  <h2>{category.title}</h2>
                  <p>Seřazeno od nejlevnějšího · {category.comparedBy}</p>
                </div>
                <span className="deals-count">{formatOfferCount(shown.length)}</span>
              </div>

              {availableKinds.length > 1 && (
                <div className="deals-chips" role="group" aria-label={`Druh: ${category.title}`}>
                  {[{ id: ALL_KINDS, label: 'Vše' }, ...availableKinds].map((kind) => (
                    <button
                      type="button"
                      key={kind.id}
                      className={`deals-chip ${selected === kind.id ? 'is-on' : ''}`}
                      aria-pressed={selected === kind.id}
                      onClick={() => setKinds((current) => ({ ...current, [category.id]: kind.id }))}
                    >
                      {kind.label}
                    </button>
                  ))}
                </div>
              )}

              {shown.length === 0 ? (
                <div className="deals-empty">Ve vybraných obchodech teď není žádná akce.</div>
              ) : (
                <div className="deals-grid">
                  {shown.map((deal) => (
                    <DealCard
                      key={`${deal.store}|${deal.name}|${deal.price}|${deal.validFrom}|${deal.validTo}`}
                      deal={deal}
                      today={today}
                      best={deal === best}
                      stats={statsByDeal.get(deal) ?? null}
                      onOpenHistory={setOpenDeal}
                    />
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </main>
      <SitePromo />
      </div>

      <footer className="deals-footer">
        <SiteNav current="slevy" />
        <p>
          Ceny pocházejí z veřejných nabídek obchodů{data ? ` (stav k ${formatDay(data.generatedAt)})` : ''} a mohou se
          v jednotlivých prodejnách lišit. U balení s rozsahem hmotnosti se jednotková cena počítá z nejmenšího balení.
        </p>
        <p>
          Albert nemá nabídky ve strojově čitelné podobě, proto se jeho ceny čtou automaticky z letáku pro
          hypermarkety; u označených položek si cenu ověř přímo v letáku.
        </p>
        <p>
          Penny zahrnuje veřejné online akce a k nim položky automaticky přečtené z tištěného letáku (ty si ověř v letáku). Makro zahrnuje pouze veřejný leták
          Nonstop nízké ceny; ceny jsou s DPH, automaticky přečtené a je třeba je ověřit. Nákup v Makru vyžaduje registraci.
        </p>
        <p>
          Kliknutím na nabídku se otevře historie ceny: průměrná akční a běžná cena z minulých akcí a upozornění, když je
          přeškrtnutá cena uměle navýšená nebo akce není levnější než obvykle.
        </p>
      </footer>

      {openDeal && (
        <PriceHistoryPanel
          deal={openDeal}
          stats={offerStats(openDeal, history)}
          historyState={historyState}
          onClose={closeHistory}
        />
      )}
    </div>
  )
}
