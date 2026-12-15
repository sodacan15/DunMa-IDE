/** The DunMa d20 mark, shared by the menu bar, welcome screen and about dialog. */
export function DunmaLogo({ className = "", title }: { className?: string; title?: string }) {
  return (
    <svg
      className={`dunma-logo ${className}`}
      viewBox="0 0 180 180"
      xmlns="http://www.w3.org/2000/svg"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <rect width="180" height="180" rx="36" fill="#171130" />
      <g strokeLinejoin="round" strokeLinecap="round" fill="none">
        <polygon points="90,28 146,60 146,124 90,156 34,124 34,60" stroke="#E3B54A" strokeWidth="4" />
        <polygon points="90,58 124,120 56,120" stroke="#E3B54A" strokeWidth="3" />
        <path d="M90 28V58M34 60L56 120M146 60L124 120M34 120H146M56 120L90 156M124 120L90 156M56 120L90 58L124 120" stroke="#9C8448" strokeWidth="2.4" opacity="0.85" />
      </g>
      <text x="90" y="111" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="bold" fontSize="44" fill="#E3B54A">D</text>
    </svg>
  );
}
