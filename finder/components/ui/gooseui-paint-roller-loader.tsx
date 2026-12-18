export function PaintRollerLoader({ size = 220, duration = 2400, label = "Preparing your workspace" }: { size?: number; duration?: number; label?: string }) {
  return <div className="grid justify-items-center gap-4 text-center" role="status" aria-label={label || "Loading workspace"} aria-live="polite" style={{ ["--loader-duration" as string]: `${duration}ms` }}>
    <svg width={size} height={size * 0.64} viewBox="0 0 220 140" fill="none" aria-hidden="true" className="paint-roller-loader">
      <path className="roller-wheel" d="M55 28h92a14 14 0 0 1 14 14v16H55V28Z" fill="#14573f" />
      <path d="M55 43H30a12 12 0 0 0-12 12v17h87V58" stroke="#14573f" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M105 72v35a14 14 0 0 1-14 14H70" stroke="#14573f" strokeWidth="9" strokeLinecap="round" />
      <path className="roller-paint" d="M55 58h106v15H55z" fill="#62a87c" />
      <circle cx="70" cy="121" r="7" fill="#62a87c" />
    </svg>
    {label && <span className="text-sm font-medium text-muted-foreground">{label}</span>}
    <style>{`.paint-roller-loader .roller-wheel{transform-origin:110px 43px;animation:roller-turn var(--loader-duration) ease-in-out infinite}.paint-roller-loader .roller-paint{animation:roller-paint var(--loader-duration) ease-in-out infinite}@keyframes roller-turn{0%,15%{transform:rotate(0)}45%,70%{transform:rotate(-5deg)}100%{transform:rotate(0)}}@keyframes roller-paint{0%,20%{opacity:.25;transform:scaleX(.5);transform-origin:left}75%,100%{opacity:1;transform:scaleX(1);transform-origin:left}}@media(prefers-reduced-motion:reduce){.paint-roller-loader .roller-wheel,.paint-roller-loader .roller-paint{animation:none}}`}</style>
  </div>;
}
