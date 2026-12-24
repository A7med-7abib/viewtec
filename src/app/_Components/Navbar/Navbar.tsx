"use client";
import React from "react";
import Link from "next/link";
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
  faUsers,
  faShieldHalved,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthContext";
import {
  canShowAdminPanel,
  canShowCalendarPage,
  canShowCentersPage,
  canShowConferencesPage,
  canShowDashboardPage,
  canShowDemosPage,
  canShowDoctorsPage,
  canShowFunnelPage,
  canShowProductsPage,
  canShowSalesPage,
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

interface NavbarProps {
  mobileMenuOpen?: boolean;
  onCloseMobileMenu?: () => void;
}

export default function Navbar({
  mobileMenuOpen = false,
  onCloseMobileMenu = () => {},
}: NavbarProps) {
  const pathname = usePathname();
  const { user, locale } = useAuth();

  if (AUTH_ROUTES.some((route) => pathname?.startsWith(route))) {
    return null;
  }

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {mobileMenuOpen && (
        <div className={styles.mobileOverlay} onClick={onCloseMobileMenu} />
      )}

      {/* Hover-Collapsible Sidebar Navigation (under TopBar) */}
      <aside className={`${styles.sidebar} ${mobileMenuOpen ? styles.sidebarOpen : ""}`}>
        <div className={styles.menuTitle}>{t("MAIN MENU", locale)}</div>

        <nav className={styles.menu}>
          {menuItems
            .filter((item) => {
              if (item.path === "/") return canShowDashboardPage(user);
              if (item.path === "/team") return canShowTeamPage(user);
              if (item.path === "/products") return canShowProductsPage(user);
              if (item.path === "/calendar") return canShowCalendarPage(user);
              if (item.path === "/doctors") return canShowDoctorsPage(user);
              if (item.path === "/centers") return canShowCentersPage(user);
              if (item.path === "/demo") return canShowDemosPage(user);
              if (item.path === "/visits") return canShowVisitsPage(user);
              if (item.path === "/sales") return canShowSalesPage(user);
              if (item.path === "/funnel") return canShowFunnelPage(user);
              if (item.path === "/transportation") return canShowTransportationPage(user);
              if (item.path === "/events") return canShowConferencesPage(user);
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
                  title={t(item.title, locale)}
                  className={`${styles.menuItem} ${active ? styles.active : ""}`}
                  onClick={onCloseMobileMenu}
                >
                  <FontAwesomeIcon icon={item.icon} />
                  <span className={styles.menuLabel}>{t(item.title, locale)}</span>
                </Link>
              );
            })}
          {canShowAdminPanel(user) && (
            <Link
              href="/admin"
              title={t("Admin Panel", locale)}
              className={`${styles.menuItem} ${pathname.startsWith("/admin") ? styles.active : ""}`}
              onClick={onCloseMobileMenu}
            >
              <FontAwesomeIcon icon={faShieldHalved} />
              <span className={styles.menuLabel}>{t("Admin Panel", locale)}</span>
            </Link>
          )}
        </nav>
      </aside>
    </>
  );
}
