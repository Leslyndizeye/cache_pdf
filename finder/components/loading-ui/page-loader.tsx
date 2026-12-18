import { Wave } from "@/components/loading-ui/wave";

export function PageLoader() {
  return (
    <main className="grid min-h-svh place-items-center bg-background" aria-busy="true">
      <Wave className="h-12 w-24" />
    </main>
  );
}
