"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { PageLoader } from "@/components/loading-ui/page-loader";

const RegisterForm = dynamic(
  () => import("@/components/auth-form").then((module) => module.AuthForm),
  {
    ssr: false,
    loading: () => <PageLoader />,
  },
);

export function LazyRegisterForm() {
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowForm(true), 450);
    return () => window.clearTimeout(timer);
  }, []);

  if (!showForm) return <PageLoader />;
  return <RegisterForm mode="register" />;
}
