"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { FinderLogo } from "@/components/finder-logo";
import { Spinner } from "@/components/ui/spinner";

const GlyphPortal = dynamic(() => import("@/components/ui/glyph-portal"), {
  ssr: false,
  loading: () => <div className="grid h-svh place-items-center bg-white"><Spinner label="Loading Finder" /></div>,
});

export function LandingHero() {
  return <GlyphPortal word="FINDER" interactive={false} scrollLength={2.2} enterLabel="See how it works" className="[--gp-field:#14573f]" front={<>
    <header className="absolute inset-x-0 top-0 flex items-center justify-between px-6 py-5 sm:px-12"><Link href="/" aria-label="Finder home"><FinderLogo className="w-32 sm:w-36" /></Link><div className="flex items-center gap-3"><Link href="/register" className="rounded-full px-4 py-2.5 text-sm font-semibold text-primary hover:bg-accent">Register</Link><Link href="/signin" className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0f4632]">Sign in</Link></div></header>
    <p className="absolute inset-x-6 text-center text-sm text-[#5f6b63] sm:text-base" style={{ top: "calc(var(--gp-word-bottom, 50%) + 28px)" }}>Find the documents you need, all in one place.</p>
  </>}>
    <div className="mx-auto grid w-full max-w-5xl gap-10"><h2 className="max-w-2xl text-3xl font-medium leading-tight sm:text-4xl">Every document, one search away.</h2><div className="grid gap-8 sm:grid-cols-3">{[["Add", "Bring your documents together in one workspace."], ["Find", "Search your collection with ease."], ["Open", "View or save documents when you need them."]].map(([title, body]) => <article key={title} className="border-t border-white/25 pt-4"><h3 className="text-lg font-medium">{title}</h3><p className="mt-2 text-[15px] leading-relaxed text-white/85">{body}</p></article>)}</div><Link href="/signin" className="inline-flex h-12 w-fit items-center rounded-full bg-white px-7 text-[15px] font-semibold text-[#14573f]">Sign in to Finder</Link></div>
  </GlyphPortal>;
}
