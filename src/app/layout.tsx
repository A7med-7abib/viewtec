import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import Navbar from "./_Components/Navbar/Navbar";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ViewTec — Field Operations Platform",
  description:
    "Manage field engineers, visits, demos, sales and transportation for ophthalmic equipment distribution.",
  icons: {
    icon: "/Logo.Svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Navbar />
        <main className="mainContent">{children}</main>
      </body>
    </html>
  );
}
