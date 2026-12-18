"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { FinderLogo } from "@/components/finder-logo";
import { Wave } from "@/components/loading-ui/wave";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { register, signIn } from "@/lib/api";

export function AuthForm({ mode }: { mode: "signin" | "register" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const isRegister = mode === "register";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    const fields = new FormData(event.currentTarget);
    const name = String(fields.get("name") || "").trim();
    const password = String(fields.get("password") || "");
    try {
      if (isRegister) {
        const result = await register(name, password);
        setNotice(result.message);
      } else {
        await signIn(name, password);
        router.push("/dashboard");
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be completed.");
    } finally {
      setBusy(false);
    }
  }
  return <main className="grid min-h-svh place-items-center bg-white p-6">
    <form className="grid w-full max-w-sm gap-4" onSubmit={submit}>
      <Link href="/" className="mb-1 block w-fit" aria-label="Finder home">
        <FinderLogo className="mr-4 h-auto w-[12.5rem] max-w-full object-contain object-left" />
      </Link>
      <div><h1 className="text-2xl font-semibold tracking-tight">{isRegister ? "Create your account" : "Sign in"}</h1><p className="mt-1 text-sm text-muted-foreground">{isRegister ? "Request access to Finder. An administrator will review it." : "Sign in to your Finder workspace."}</p></div>
      <label className="grid gap-1.5 text-sm font-medium">Username or email<Input name="name" autoComplete="username" required placeholder="Enter your username or email" className="h-11" /></label>
      <label className="grid gap-1.5 text-sm font-medium">Password
        <span className="relative block">
          <Input name="password" type={showPassword ? "text" : "password"} autoComplete={isRegister ? "new-password" : "current-password"} minLength={isRegister ? 12 : undefined} required placeholder="Enter your password" className="h-11 pr-12" />
          <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">
            {showPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
          </button>
        </span>
      </label>
      <Button type="submit" disabled={busy} aria-label={busy ? "Loading" : undefined} className="h-11">{busy ? <Wave className="h-6 w-12 [&>span]:bg-primary-foreground" /> : isRegister ? "Create account" : "Sign in"}</Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-accent p-3 text-sm text-primary">{notice} Access starts after an administrator approves your request.</p>}
      {isRegister && <p className="text-xs leading-relaxed text-muted-foreground">Your account remains pending until an administrator approves it.</p>}
      <p className="text-center text-sm text-muted-foreground">{isRegister ? "Already have access? " : "Need an account? "}<Link className="font-semibold text-primary hover:underline" href={isRegister ? "/signin" : "/register"}>{isRegister ? "Sign in" : "Register"}</Link></p>
    </form>
  </main>;
}
