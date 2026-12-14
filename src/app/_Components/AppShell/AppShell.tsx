"use client";

import React from "react";
import { usePathname } from "next/navigation";
import Navbar from "../Navbar/Navbar";
import TopBar from "../TopBar/TopBar";
import DomTranslator from "../DomTranslator/DomTranslator";
import { useAuth } from "@/context/AuthContext";

const AUTH_ROUTES = ["/login", "/forgot-password", "/reset-password", "/change-password"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { locale } = useAuth();
  const isAuthPage = AUTH_ROUTES.some((route) => pathname?.startsWith(route));

  if (isAuthPage) {
    return (
      <>
        <DomTranslator />
        <div key={locale}>{children}</div>
      </>
    );
  }

  return (
    <>
      <DomTranslator />
      <Navbar />
      <TopBar />
      <main key={locale} className="mainContent">
        {children}
      </main>
    </>
  );
}
