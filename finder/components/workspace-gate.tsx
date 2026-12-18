"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PageLoader } from "@/components/loading-ui/page-loader";
import { getMe, type User } from "@/lib/api";

const AuthContext = createContext<User | null>(null);

export function useAuth() {
  const user = useContext(AuthContext);
  if (!user) throw new Error("useAuth must be used inside WorkspaceGate.");
  return user;
}

export function WorkspaceGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let live = true;
    getMe().then((current) => { if (live) setUser(current); })
      .catch(() => { if (live) router.replace("/"); })
      .finally(() => { if (live) setChecked(true); });
    return () => { live = false; };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    const adminRoute = pathname.startsWith("/admin");
    const adminWriteRoute = pathname === "/upload" || pathname.startsWith("/upload/") || pathname === "/review" || pathname.startsWith("/review/");
    if (user.role !== "admin" && adminRoute) router.replace("/dashboard");
    else if (user.role !== "admin" && adminWriteRoute) router.replace("/dashboard");
  }, [pathname, router, user]);

  if (!checked || !user || (user.role !== "admin" && (pathname.startsWith("/admin") || pathname.startsWith("/upload") || pathname.startsWith("/review")))) return <PageLoader />;
  return <AuthContext.Provider value={user}>{children}</AuthContext.Provider>;
}
