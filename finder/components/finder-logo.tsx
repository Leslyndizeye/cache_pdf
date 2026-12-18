import Image from "next/image";
import { cn } from "@/lib/utils";

export function FinderLogo({ className }: { className?: string }) {
  return (
    <Image
      src="/logo.png"
      alt="Finder"
      width={1997}
      height={579}
      loading="eager"
      className={cn("block h-auto max-w-full object-contain", className)}
    />
  );
}
