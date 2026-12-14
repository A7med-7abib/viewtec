"use client";
import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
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
  faRightFromBracket,
  faRightToBracket,
  faBell,
  faGlobe,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthContext";
import {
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
  const { user, backendOffline, locale, changeLocale, unreadCount, logout } = useAuth();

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
        <div className={styles.mobileLogo}>
          <Image
            src="/Logo.png"
            alt="Logo"
            width={40}
            height={32}
            priority
          />
        </div>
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
          <Image
            src="/Logo.png"
            alt="Logo"
            width={140}
            height={112}
            priority
          />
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
          {user?.role === "admin" && (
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

        <div className="mt-auto pt-3 border-top px-2 d-flex flex-column gap-2">
          {backendOffline && (
            <div className="badge bg-warning text-dark text-wrap py-2">
              {t("Backend Offline", locale)}
            </div>
          )}

          <div className={styles.sidebarControlsRow}>
            <div className={styles.langGroup}>
              <span className={styles.langGlobeBadge} aria-hidden="true">
                <FontAwesomeIcon icon={faGlobe} />
              </span>
              <div
                className={styles.langSwitch}
                role="group"
                aria-label="Language switch"
              >
                <span
                  aria-hidden="true"
                  className={`${styles.langSlider} ${
                    locale === "ar" ? styles.langSliderAr : ""
                  }`}
                />
                <button
                  type="button"
                  aria-pressed={locale === "en"}
                  className={`${styles.langBtn} ${
                    locale === "en" ? styles.langBtnActive : ""
                  }`}
                  onClick={() => {
                    if (locale !== "en") void changeLocale("en");
                  }}
                >
                  EN
                </button>
                <button
                  type="button"
                  aria-pressed={locale === "ar"}
                  className={`${styles.langBtn} ${
                    locale === "ar" ? styles.langBtnActive : ""
                  }`}
                  onClick={() => {
                    if (locale !== "ar") void changeLocale("ar");
                  }}
                >
                  AR
                </button>
              </div>
            </div>

            {unreadCount > 0 && (
              <span className="badge bg-danger rounded-pill d-flex align-items-center gap-1">
                <FontAwesomeIcon icon={faBell} />
                {unreadCount}
              </span>
            )}
          </div>

          {user ? (
            <div className="d-flex align-items-center justify-content-between gap-2 pt-1">
              <div className="text-truncate small">
                <div className="fw-semibold text-truncate">{user.name}</div>
                <div className="text-muted text-capitalize" style={{ fontSize: "0.75rem" }}>
                  {t(user.role, locale)}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                onClick={() => void logout()}
                title={t("Sign Out", locale)}
              >
                <FontAwesomeIcon icon={faRightFromBracket} />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="btn btn-sm btn-success w-100 d-flex align-items-center justify-content-center gap-2"
              onClick={closeMobileMenu}
            >
              <FontAwesomeIcon icon={faRightToBracket} />
              <span>{t("Sign In", locale)}</span>
            </Link>
          )}
        </div>
      </aside>
    </>
  );
}
