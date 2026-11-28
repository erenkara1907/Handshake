/** Two price tags meeting point to point: the buyer's and the seller's. */
export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 40 28" aria-hidden="true" focusable="false">
      <g className="brand-mark__buyer" transform="rotate(-10 12 14)">
        <path d="M2 7h14l7 7-7 7H2a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 2 7z" />
        <circle className="brand-mark__hole" cx="6" cy="14" r="1.8" />
      </g>
      <g className="brand-mark__seller" transform="rotate(-10 28 14)">
        <path d="M38 7H24l-7 7 7 7h14a1.5 1.5 0 0 0 1.5-1.5v-11A1.5 1.5 0 0 0 38 7z" />
        <circle className="brand-mark__hole" cx="34" cy="14" r="1.8" />
      </g>
    </svg>
  )
}
