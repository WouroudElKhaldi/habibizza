/** The pizza man on his way to you. Drawn here in the colours of the page. */
export function Scooter() {
  return (
    <span className="scooter">
      <img src="/brand/man-tassel.png" className="man-tassel" alt="" /><img src="/brand/man-body.png" alt="" />
      <svg viewBox="0 0 220 130" aria-hidden="true">
        <g className="sc-box"><rect x="6" y="8" width="62" height="50" rx="7" /><path d="M6 24h62" /></g>
        <path className="sc-body" d="M22 92C20 70 34 62 52 62h52c8 0 10 6 12 14l3 10h22l14-52h16l-10 44c-4 14-2 20 6 26h-12c-6 6-12 8-22 8H70c0-14-10-20-20-20S28 98 28 104Z" />
        <path className="sc-line" d="M150 34l-14-10M163 78l18 26" /><circle className="sc-lamp" cx="164" cy="44" r="7" />
        {[50, 182].map((x) => <g key={x} className="sc-wheel" style={{ transformOrigin: `${x}px 106px` }}><circle cx={x} cy="106" r="20" /><circle className="sc-hub" cx={x} cy="106" r="8" /><path d={`M${x} 90v32M${x - 16} 106h32`} /></g>)}
      </svg>
    </span>
  )
}
