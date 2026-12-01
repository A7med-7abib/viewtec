import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import type { Metadata } from "next";
import AppShell from "./_Components/AppShell/AppShell";
import ToastHost from "./_Components/ToastHost/ToastHost";
import { AuthProvider } from "@/context/AuthContext";
import { VoiceProvider } from "@/context/VoiceContext";

export const instant = false;

export const metadata: Metadata = {
  title: "ViewTec — Field Operations Platform",
  description:
    "Manage field engineers, visits, demos, sales and transportation for ophthalmic equipment distribution.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <AuthProvider>
          <VoiceProvider>
            <AppShell>{children}</AppShell>
            <ToastHost />
          </VoiceProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
