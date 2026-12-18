import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, size = "default", ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & { size?: "default" | "sm" }) {
  return <input className={cn("w-full rounded-xl border border-input bg-card text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary", size === "sm" ? "h-9 px-3" : "h-11 px-3.5", className)} {...props} />;
}
