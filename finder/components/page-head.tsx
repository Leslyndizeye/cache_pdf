export function PageHead({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-semibold tracking-tight">{title}</h1><p className="mt-1 text-muted-foreground">{sub}</p></div>{children}</div>;
}
