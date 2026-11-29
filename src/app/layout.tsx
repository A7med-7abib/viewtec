import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import Navbar from "./_Components/Navbar/Navbar";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Navbar />
        <main className="mainContent">
          {children}
        </main>
      </body>
    </html>
  );
}
