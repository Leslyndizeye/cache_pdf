import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Button({ className, variant = "primary", size = "default", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost"; size?: "default" | "sm" | "icon-sm" }) {
  const variants = { primary: "bg-primary text-primary-foreground hover:bg-primary/90", outline: "border border-border bg-card hover:bg-muted", ghost: "hover:bg-muted" };
  const sizes = { default: "h-11 px-5", sm: "h-9 px-3.5 text-xs", "icon-sm": "size-8 rounded-lg p-0" };
  return <button className={cn("inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50", sizes[size], variants[variant], className)} {...props} />;
}
