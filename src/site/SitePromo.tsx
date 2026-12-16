import './site-promo.css'

/**
 * A tip for the author's restaurant website. On wide screens it is a sticky sidebar next to the
 * page content; on narrow screens a compact banner above the content.
 */
export function SitePromo() {
  return (
    <aside className="site-promo" aria-label="Doporučujeme">
      <a className="site-promo-link" href="https://hualongzhai.cz/" target="_blank" rel="noopener">
        <span className="site-promo-mark" aria-hidden="true">龍</span>
        <span className="site-promo-text">
          <span className="site-promo-label">Tip na jídlo</span>
          <strong>Restaurace Hua Long Zhai</strong>
          <span className="site-promo-description">Domácí čínská kuchyně podle rodinných receptů, Praha 10 – Vršovice</span>
        </span>
        <span className="site-promo-cta">hualongzhai.cz <span aria-hidden="true">↗</span></span>
      </a>
    </aside>
  )
}
