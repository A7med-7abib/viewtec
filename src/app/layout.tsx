import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import AppShell from "./_Components/AppShell/AppShell";
import ToastHost from "./_Components/ToastHost/ToastHost";
import { AuthProvider } from "@/context/AuthContext";

export const instant = false;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <AppShell>{children}</AppShell>
          <ToastHost />
        </AuthProvider>
      </body>
    </html>
  );
}
