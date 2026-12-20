"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Navbar from "../Navbar/Navbar";
import TopBar from "../TopBar/TopBar";
import DomTranslator from "../DomTranslator/DomTranslator";
import { useAuth } from "@/context/AuthContext";

const AUTH_ROUTES = ["/login", "/forgot-password", "/reset-password", "/change-password"];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { locale } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAuthPage = AUTH_ROUTES.some((route) => pathname?.startsWith(route));

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement &&
        target.type === "number" &&
        document.activeElement === target
      ) {
        target.blur();
      }
    };
    document.addEventListener("wheel", onWheel, { passive: true });
    return () => document.removeEventListener("wheel", onWheel);
  }, []);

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
      <TopBar
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
      />
      <Navbar
        mobileMenuOpen={mobileMenuOpen}
        onCloseMobileMenu={() => setMobileMenuOpen(false)}
      />
      <main key={locale} className="mainContent">
        {children}
      </main>
    </>
  );
}
