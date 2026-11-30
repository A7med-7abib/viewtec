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
} from "@fortawesome/free-solid-svg-icons";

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
            src="/Logo.svg"
            alt="Logo"
            width={110}
            height={36}
            priority
            style={{ width: "auto", height: "32px" }}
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
            height={144}
            priority
            style={{ width: "auto", height: "auto", maxWidth: "100%" }}
          />
          <button
            className={styles.mobileCloseBtn}
            onClick={closeMobileMenu}
            aria-label="Close menu"
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        <div className={styles.menuTitle}>MAIN MENU</div>

        <nav className={styles.menu}>
          {menuItems.map((item) => {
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
                <span>{item.title}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
