import { WorkspaceGate } from "@/components/workspace-gate";
import { WorkspaceShell } from "@/components/workspace-shell";

export default function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <WorkspaceGate><WorkspaceShell>{children}</WorkspaceShell></WorkspaceGate>;
}
