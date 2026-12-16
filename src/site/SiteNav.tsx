import './site-nav.css'

export type SitePage = 'eurojackpot' | 'slevy' | 'letenky'

// Every project is published from its own repository, so each has its own address.
const PAGES: { id: SitePage; url: string; title: string; description: string }[] = [
  { id: 'eurojackpot', url: 'https://shadowhunter96.github.io/eurojackpot-prehled/', title: 'Eurojackpot přehled', description: 'Výsledky losování a statistiky čísel' },
  { id: 'slevy', url: 'https://shadowhunter96.github.io/supermarkety-slevy/', title: 'Slevy v supermarketech', description: 'Nejlevnější akce v Lidlu, Kauflandu a dalších' },
  { id: 'letenky', url: 'https://shadowhunter96.github.io/letenky/', title: 'Letenky z Prahy', description: 'Nejlevnější jednosměrné lety do 300 Kč' },
]

type Props = {
  current: SitePage
}

/** Links between the projects, shown in every page's footer. */
export function SiteNav({ current }: Props) {
  return (
    <nav className="site-nav" aria-label="Další stránky">
      <span className="site-nav-label">Další stránky</span>
      <ul>
        {PAGES.map((page) => (
          <li key={page.id}>
            {page.id === current ? (
              <span className="site-nav-link is-current" aria-current="page">
                <strong>{page.title}</strong>
                <span>{page.description}</span>
              </span>
            ) : (
              <a className="site-nav-link" href={page.url}>
                <strong>{page.title} <span aria-hidden="true">→</span></strong>
                <span>{page.description}</span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}
