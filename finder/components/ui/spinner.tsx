import { Wave } from "@/components/loading-ui/wave";

export function Spinner({ label = "Loading" }: { label?: string }) {
  return <Wave className="h-6 w-10" label={label} />;
}
