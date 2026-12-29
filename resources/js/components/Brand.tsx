/** The EventDay PH symbol: a calendar page that is also an envelope. The same drawing as public/favicon.svg. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 766 766" aria-hidden="true">
      <path fill="#ff5a45" d="M188 200V57a57 57 0 0 1 114 0v143zM462 200V57a57 57 0 0 1 114 0v143z" />
      <rect x="21.5" y="128" width="723" height="638" rx="138" fill="#ff5a45" />
      <path fill="none" stroke="#faf6ee" strokeWidth="80" strokeLinecap="round" strokeLinejoin="round" d="M125 371 383 593 641 371" />
      <path fill="#faf6ee" d="M383 421 313 351C272 308 290 249 340 249c20 0 36 12 43 28 7-16 23-28 43-28 50 0 68 59 27 102z" />
    </svg>
  );
}

/** The logo. The name takes the color of the text around it, so it reads on light and dark pages. */
export default function Brand({ size }: { size?: number }) {
  return <span className="brand"><BrandMark size={size} /><span>EventDay <b>PH</b></span></span>;
}
