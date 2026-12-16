import './site-promo.css'

/**
 * A tip for the author's restaurant website. On wide screens it is a panel in the free margin right
 * of the content; otherwise a compact banner above the content.
 */
export function SitePromo({ wide = false }: { wide?: boolean }) {
  return (
    <aside className={wide ? 'site-promo site-promo--wide' : 'site-promo'} aria-label="Doporučujeme">
      <a className="site-promo-link" href="https://hualongzhai.cz/" target="_blank" rel="noopener">
        <span className="site-promo-mark" aria-hidden="true">龍</span>
        <span className="site-promo-text">
          <span className="site-promo-label">Tip na jídlo</span>
          <strong>Restaurace Hua Long Zhai</strong>
          <span className="site-promo-description">Domácí čínská kuchyně podle rodinných receptů, Vladislavova 50/11, Praha – Nové Město</span>
        </span>
        <span className="site-promo-cta">hualongzhai.cz <span aria-hidden="true">↗</span></span>
      </a>
    </aside>
  )
}
