export function Laurel({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path
        d="M16 28c-1-6 1-10 6-14 1 4 0 8-2 11M16 28c1-6-1-10-6-14-1 4 0 8 2 11"
        fill="none"
        stroke="#CEA958"
        strokeWidth="1.4"
      />
      <path d="M10 16c2-1 3-3 3-5M22 16c-2-1-3-3-3-5M11 20c2-1 3-2 4-4M21 20c-2-1-3-2-4-4" fill="none" stroke="#C4622D" strokeWidth="1.2" />
    </svg>
  );
}

export function Helmet({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M6 16c0-7 4-12 10-12s10 5 10 12v3H6v-3z" fill="#C4622D" />
      <path d="M8 19h16v3c-2 4-6 6-8 6s-6-2-8-6v-3z" fill="#8A3D18" />
      <path d="M14 14h4v8h-4z" fill="#0e0c0a" />
    </svg>
  );
}

export function SeatedFigure() {
  return (
    <svg viewBox="0 0 88 72" className="h-16 w-20" aria-hidden>
      <path d="M18 58h52v6H18z" fill="#C4622D" />
      <path d="M30 40c2-10 8-16 16-16 6 0 10 4 12 10l8 16H38l-8-10z" fill="#C4622D" />
      <circle cx="48" cy="16" r="8" fill="#C4622D" />
      <path d="M40 14c2-6 12-8 16-2" fill="none" stroke="#1a0d08" strokeWidth="1.4" />
      <path d="M36 34c6 2 10 2 16-1" fill="none" stroke="#1a0d08" strokeWidth="1.2" />
      <path d="M44 40v12M52 42l8 10" stroke="#1a0d08" strokeWidth="1.2" />
    </svg>
  );
}

export function Owl() {
  return (
    <svg viewBox="0 0 88 72" className="h-16 w-20" aria-hidden>
      <ellipse cx="44" cy="38" rx="18" ry="20" fill="#C4622D" />
      <path d="M28 24l8 8M60 24l-8 8" stroke="#C4622D" strokeWidth="4" />
      <circle cx="36" cy="36" r="7" fill="#0e0c0a" />
      <circle cx="52" cy="36" r="7" fill="#0e0c0a" />
      <circle cx="37" cy="36" r="2" fill="#CEA958" />
      <circle cx="53" cy="36" r="2" fill="#CEA958" />
      <path d="M44 42l-3 4h6z" fill="#1a0d08" />
      <path d="M34 58l6-6 4 4 4-4 6 6" fill="none" stroke="#C4622D" strokeWidth="2" />
    </svg>
  );
}

export function Temple() {
  return (
    <svg viewBox="0 0 88 72" className="h-16 w-20" aria-hidden>
      <path d="M10 24h68L44 8z" fill="#C4622D" />
      <path d="M16 24h56v4H16z" fill="#CEA958" />
      <rect x="22" y="30" width="6" height="28" fill="#C4622D" />
      <rect x="36" y="30" width="6" height="28" fill="#C4622D" />
      <rect x="50" y="30" width="6" height="28" fill="#C4622D" />
      <rect x="64" y="30" width="6" height="28" fill="#C4622D" />
      <path d="M14 58h60v6H14z" fill="#8A3D18" />
    </svg>
  );
}

export function Amphora() {
  return (
    <svg viewBox="0 0 88 72" className="h-16 w-20" aria-hidden>
      <path d="M36 10h16l-2 8c8 4 12 12 10 24-2 14-8 20-16 20s-14-6-16-20c-2-12 2-20 10-24l-2-8z" fill="#C4622D" />
      <path d="M34 14h-8M54 14h8" stroke="#CEA958" strokeWidth="2" />
      <path d="M40 36c4 2 8 2 12 0" fill="none" stroke="#1a0d08" strokeWidth="1.3" />
    </svg>
  );
}

export function figureFor(asset: string, resolved: boolean) {
  if (resolved) return <Temple />;
  if (asset === "BTC") return <Owl />;
  if (asset === "ETH") return <Amphora />;
  if (asset === "SOL") return <SeatedFigure />;
  return <Helmet className="h-14 w-14" />;
}
