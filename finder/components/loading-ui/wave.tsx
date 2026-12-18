import { cn } from "@/lib/utils";

export function Wave({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cn("inline-flex items-center justify-center gap-1.5", className)}>
      <span aria-hidden="true" className="finder-wave-bar h-4 w-1 rounded-full bg-primary" style={{ animationDelay: "0ms" }} />
      <span aria-hidden="true" className="finder-wave-bar h-6 w-1 rounded-full bg-primary" style={{ animationDelay: "100ms" }} />
      <span aria-hidden="true" className="finder-wave-bar h-8 w-1 rounded-full bg-primary" style={{ animationDelay: "200ms" }} />
      <span aria-hidden="true" className="finder-wave-bar h-6 w-1 rounded-full bg-primary" style={{ animationDelay: "300ms" }} />
      <span aria-hidden="true" className="finder-wave-bar h-4 w-1 rounded-full bg-primary" style={{ animationDelay: "400ms" }} />
    </span>
  );
}
