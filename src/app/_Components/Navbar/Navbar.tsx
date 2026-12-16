"use client";
import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import logoImg from "@/assets/Logo.png";
import { usePathname } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import styles from "./Navbar.module.css";
import {
  faGaugeHigh,
  faUserGroup,
  faHospital,
  faBoxesStacked,
  faTv,
  faWrench,
  faSackDollar,
  faChartLine,
  faCalendarDays,
  faTruckField,
  faBuilding,
  faBars,
  faXmark,
  faUsers,
  faShieldHalved,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthContext";
import {
  canShowAdminPanel,
  canShowCalendarPage,
  canShowDashboardPage,
  canShowProductsPage,
  canShowTeamPage,
  canShowTransportationPage,
  canShowVisitsPage,
} from "@/lib/permissions";
import { t } from "@/i18n/translations";

const AUTH_ROUTES = ["/login", "/forgot-password", "/reset-password", "/change-password"];

const menuItems = [
  { title: "Dashboard", path: "/", icon: faGaugeHigh },
  { title: "Calendar", path: "/calendar", icon: faCalendarDays },
  { title: "Team", path: "/team", icon: faUsers },
  { title: "Doctors", path: "/doctors", icon: faUserGroup },
  { title: "Centers", path: "/centers", icon: faHospital },
  { title: "Products", path: "/products", icon: faBoxesStacked },
  { title: "Demos", path: "/demo", icon: faTv },
  { title: "Visits", path: "/visits", icon: faWrench },
  { title: "Sales", path: "/sales", icon: faSackDollar },
  { title: "Sales Funnel", path: "/funnel", icon: faChartLine },
  { title: "Transportation", path: "/transportation", icon: faTruckField },
  { title: "Events", path: "/events", icon: faBuilding },
];

export default function Navbar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, locale } = useAuth();

  if (AUTH_ROUTES.some((route) => pathname?.startsWith(route))) {
    return null;
  }

  const toggleMobileMenu = () => {
    setMobileMenuOpen(!mobileMenuOpen);
  };

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Mobile Top Bar */}
      <header className={styles.mobileTopbar}>
        <Link href="/" className={styles.mobileLogo} onClick={closeMobileMenu}>
          <Image
            src={logoImg}
            alt="ViewTec Logo"
            width={52}
            height={52}
            priority
            className={styles.mobileLogoImg}
          />
          <span className={styles.mobileBrandName}>VIEW TEC</span>
        </Link>
        <button
          className={styles.hamburgerBtn}
          onClick={toggleMobileMenu}
          aria-label="Toggle navigation menu"
        >
          <FontAwesomeIcon icon={mobileMenuOpen ? faXmark : faBars} />
        </button>
      </header>

      {/* Mobile Backdrop Overlay */}
      {mobileMenuOpen && (
        <div className={styles.mobileOverlay} onClick={closeMobileMenu} />
      )}

      {/* Sidebar Navigation */}
      <aside className={`${styles.sidebar} ${mobileMenuOpen ? styles.sidebarOpen : ""}`}>
        <div className={styles.logoContainer}>
          <Link href="/" className={styles.brandLink} onClick={closeMobileMenu}>
            <Image
              src={logoImg}
              alt="ViewTec Logo"
              width={68}
              height={68}
              priority
              className={styles.logoImg}
            />
            <div className={styles.brandText}>
              <span className={styles.brandName}>VIEW TEC</span>
            </div>
          </Link>
          <button
            className={styles.mobileCloseBtn}
            onClick={closeMobileMenu}
            aria-label="Close menu"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        <div className={styles.menuTitle}>{t("MAIN MENU", locale)}</div>

        <nav className={styles.menu}>
          {menuItems
            .filter((item) => {
              if (item.path === "/") return canShowDashboardPage(user);
              if (item.path === "/team") return canShowTeamPage(user);
              if (item.path === "/products") return canShowProductsPage(user);
              if (item.path === "/calendar") return canShowCalendarPage(user);
              if (item.path === "/visits") return canShowVisitsPage(user);
              if (item.path === "/transportation") return canShowTransportationPage(user);
              return true;
            })
            .map((item) => {
            const active =
              pathname === item.path ||
              (item.path === "/products" && pathname === "/product") ||
              (item.path === "/funnel" && pathname.startsWith("/funnel")) ||
              (item.path === "/team" && pathname.startsWith("/team"));
            return (
              <Link
                key={item.path}
                href={item.path}
                className={`${styles.menuItem} ${active ? styles.active : ""}`}
                onClick={closeMobileMenu}
              >
                <FontAwesomeIcon icon={item.icon} />
                <span>{t(item.title, locale)}</span>
              </Link>
            );
          })}
          {canShowAdminPanel(user) && (
            <Link
              href="/admin"
              className={`${styles.menuItem} ${pathname.startsWith("/admin") ? styles.active : ""}`}
              onClick={closeMobileMenu}
            >
              <FontAwesomeIcon icon={faShieldHalved} />
              <span>{t("Admin Panel", locale)}</span>
            </Link>
          )}
        </nav>
      </aside>
    </>
  );
}
