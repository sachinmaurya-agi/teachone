/** Simple illustration: a volunteer and a learner connected through TeachOne. */
export function HeroIllustration() {
  return (
    <svg viewBox="0 0 420 300" role="img" aria-labelledby="hero-ill-title" className="h-auto w-full max-w-md">
      <title id="hero-ill-title">A volunteer and a learner connecting through a laptop, with a one-hour clock between them</title>
      <defs>
        <clipPath id="hero-card">
          <rect x="10" y="30" width="400" height="250" rx="28" />
        </clipPath>
      </defs>
      <g clipPath="url(#hero-card)">
        <rect x="10" y="30" width="400" height="250" fill="#eef2ff" />
        <rect x="10" y="258" width="400" height="22" fill="#e0e7ff" />
        <path d="M118 140 C 170 80, 250 80, 302 140" fill="none" stroke="#3730a3" strokeWidth="3" strokeDasharray="6 8" />
        {/* volunteer */}
        <path d="M58 262 C 58 160, 142 160, 142 262 Z" fill="#3730a3" />
        <circle cx="100" cy="160" r="24" fill="#fde68a" />
        <rect x="68" y="224" width="64" height="38" rx="6" fill="#1e1b4b" />
        <rect x="73" y="229" width="54" height="27" rx="3" fill="#a5b4fc" />
        {/* learner */}
        <path d="M278 262 C 278 160, 362 160, 362 262 Z" fill="#f59e0b" />
        <circle cx="320" cy="160" r="24" fill="#fcd34d" />
        <rect x="292" y="226" width="56" height="34" rx="5" fill="#ffffff" stroke="#e2e8f0" />
        <path d="M301 237 h38 M301 247 h26" stroke="#3730a3" strokeWidth="3" strokeLinecap="round" />
        {/* clock */}
        <circle cx="210" cy="92" r="30" fill="#ffffff" stroke="#f59e0b" strokeWidth="4" />
        <path d="M210 92 V74 M210 92 L224 100" stroke="#0f172a" strokeWidth="3.5" strokeLinecap="round" />
        <text x="210" y="146" textAnchor="middle" fontSize="15" fontWeight="700" fill="#3730a3" fontFamily="sans-serif">1 hour</text>
        {/* spark of understanding */}
        <path d="M210 186 l6 14 l14 6 l-14 6 l-6 14 l-6 -14 l-14 -6 l14 -6 Z" fill="#f59e0b" />
      </g>
    </svg>
  );
}
