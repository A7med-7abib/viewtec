"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import logoImg from "@/assets/logo-mark.png";
import { usePathname, useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faMagnifyingGlass,
  faRightFromBracket,
  faArrowRight,
  faBars,
  faXmark,
  faCheck,
  faCheckDouble,
} from "@fortawesome/free-solid-svg-icons";
import styles from "./TopBar.module.css";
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
  formatRoleLabel,
} from "@/lib/permissions";
import { t } from "@/i18n/translations";

const AUTH_ROUTES = ["/login", "/forgot-password", "/reset-password", "/change-password"];

const ALL_PAGES = [
  { title: "Dashboard", path: "/" },
  { title: "Sales Funnel", path: "/funnel" },
  { title: "Centers", path: "/centers" },
  { title: "Doctors", path: "/doctors" },
  { title: "Demos", path: "/demo" },
  { title: "Sales", path: "/sales" },
  { title: "Events", path: "/events" },
  { title: "Calendar", path: "/calendar" },
  { title: "Visits", path: "/visits" },
  { title: "Transportation", path: "/transportation" },
  { title: "Team", path: "/team" },
  { title: "Products", path: "/products" },
  { title: "Admin Panel", path: "/admin" },
];

interface TopBarProps {
  mobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}

export default function TopBar({
  mobileMenuOpen = false,
  onToggleMobileMenu = () => {},
}: TopBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    backendOffline,
    locale,
    changeLocale,
    unreadCount,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
  } = useAuth();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);

  const isAuthPage = AUTH_ROUTES.some((route) => pathname?.startsWith(route));

  const visiblePages = useMemo(() => {
    return ALL_PAGES.filter((item) => {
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
      if (item.path === "/admin") return canShowAdminPanel(user);
      return true;
    });
  }, [user]);

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visiblePages;
    return visiblePages.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        t(p.title, locale).toLowerCase().includes(q) ||
        p.path.toLowerCase().includes(q)
    );
  }, [visiblePages, query, locale]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (isAuthPage) return null;

  const initials = user?.name
    ? user.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join("")
    : "VT";

  return (
    <>
      <header className={styles.topBar}>
        <div className={styles.leftGroup}>
          <button
            type="button"
            className={styles.mobileMenuBtn}
            onClick={onToggleMobileMenu}
            aria-label={t(mobileMenuOpen ? "Close menu" : "Open menu", locale)}
            aria-expanded={mobileMenuOpen}
          >
            <FontAwesomeIcon icon={mobileMenuOpen ? faXmark : faBars} />
          </button>

          <Link href="/" className={styles.brandLink}>
            <Image
              src={logoImg}
              alt="ViewTec Logo"
              width={36}
              height={36}
              priority
              className={styles.brandLogoImg}
            />
            <span className={styles.brandName}>VIEW TEC</span>
          </Link>

          <button
            type="button"
            className={styles.searchTrigger}
            onClick={() => {
              setQuery("");
              setPaletteOpen(true);
            }}
            aria-label={t("Search...", locale)}
          >
            <FontAwesomeIcon icon={faMagnifyingGlass} />
            <span className={styles.searchPlaceholder}>{t("Search...", locale)}</span>
            <span className={styles.kbdHint}>Ctrl K</span>
          </button>
        </div>

        <div className={styles.rightGroup}>
          <span
            className={`${styles.syncPill} ${backendOffline ? styles.syncPillOffline : ""}`}
          >
            <span
              className={`${styles.syncDot} ${backendOffline ? styles.syncDotOffline : ""}`}
            />
            <span>{backendOffline ? t("Backend Offline", locale) : t("Live", locale)}</span>
          </span>

          <div className={styles.langSwitch} role="group" aria-label={t("Language switch", locale)}>
            <span
              aria-hidden="true"
              className={`${styles.langSlider} ${locale === "ar" ? styles.langSliderAr : ""}`}
            />
            <button
              type="button"
              aria-pressed={locale === "en"}
              className={`${styles.langBtn} ${locale === "en" ? styles.langBtnActive : ""}`}
              onClick={() => {
                if (locale !== "en") void changeLocale("en");
              }}
            >
              EN
            </button>
            <button
              type="button"
              aria-pressed={locale === "ar"}
              className={`${styles.langBtn} ${locale === "ar" ? styles.langBtnActive : ""}`}
              onClick={() => {
                if (locale !== "ar") void changeLocale("ar");
              }}
            >
              AR
            </button>
          </div>

          <div className={styles.notifWrapper}>
            <button
              type="button"
              className={styles.iconBtn}
              aria-label={t("Notifications", locale)}
              onClick={() => setNotifOpen((prev) => !prev)}
            >
              <FontAwesomeIcon icon={faBell} />
              {unreadCount > 0 && <span className={styles.notifBadge}>{unreadCount}</span>}
            </button>

            {notifOpen && (
              <div className={styles.notifPopover}>
                <div className={styles.notifHeader}>
                  <span>{t("Notifications", locale)}</span>
                  {Array.isArray(notifications) && notifications.length > 0 && (
                    <button
                      type="button"
                      className={styles.markAllReadBtn}
                      onClick={() => void markAllNotificationsRead()}
                    >
                      <FontAwesomeIcon icon={faCheckDouble} />
                      <span>{t("Mark all as read", locale)}</span>
                    </button>
                  )}
                </div>
                <div className={styles.notifList}>
                  {Array.isArray(notifications) && notifications.length > 0 ? (
                    notifications.slice(0, 8).map((n, idx) => {
                      const dataObj = (n.data ?? {}) as Record<string, unknown>;
                      const kind = String(dataObj.kind ?? "").toLowerCase();
                      const rawTitle = String(
                        n.title ?? dataObj.title ?? n.type ?? "Update"
                      );
                      const displayTitle = rawTitle.includes("\\")
                        ? (rawTitle.split("\\").pop() ?? rawTitle).replace(/([a-z])([A-Z])/g, "$1 $2")
                        : rawTitle;
                      const bodyText =
                        n.message ??
                        n.body ??
                        (typeof dataObj.message === "string" ? dataObj.message : undefined);
                      const previewItems =
                        kind === "daily_calendar" && Array.isArray(dataObj.items)
                          ? (dataObj.items as Array<Record<string, unknown>>).slice(0, 5)
                          : [];
                      const targetHref =
                        kind === "daily_calendar"
                          ? "/calendar"
                          : kind === "demo_created"
                            ? "/demo"
                            : null;
                      return (
                        <div key={String(n.id ?? idx)} className={styles.notifItem}>
                          <div
                            className={styles.notifItemContent}
                            style={targetHref ? { cursor: "pointer" } : undefined}
                            onClick={() => {
                              if (targetHref) {
                                router.push(targetHref);
                                setNotifOpen(false);
                              }
                            }}
                          >
                            <div style={{ fontWeight: 600 }}>{displayTitle}</div>
                            {Boolean(bodyText) && (
                              <div style={{ color: "#64748b", fontSize: 12 }}>
                                {String(bodyText)}
                              </div>
                            )}
                            {previewItems.length > 0 && (
                              <ul
                                style={{
                                  margin: "5px 0 0",
                                  paddingInlineStart: 16,
                                  fontSize: 11.5,
                                  color: "#475569",
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 2,
                                }}
                              >
                                {previewItems.map((it, i) => (
                                  <li key={i}>
                                    {String(it.title ?? it.label ?? it.name ?? "Scheduled item")}
                                    {it.start_time ? ` · ${String(it.start_time).slice(0, 5)}` : ""}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                          {n.id !== undefined && n.id !== null && (
                            <button
                              type="button"
                              className={styles.markOneReadBtn}
                              title={t("Mark as read", locale)}
                              aria-label={t("Mark as read", locale)}
                              onClick={() => void markNotificationRead(String(n.id))}
                            >
                              <FontAwesomeIcon icon={faCheck} />
                            </button>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className={styles.notifEmpty}>
                      {t("All caught up — no new notifications.", locale)}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {user && (
            <div className={styles.userChip}>
              <div className={styles.userAvatar}>{initials}</div>
              <div className={styles.userMeta}>
                <span className={styles.userName}>{user.name}</span>
                <span className={styles.userRole}>
                  {t(formatRoleLabel(user.role, user.role_label), locale)}
                </span>
              </div>
              <button
                type="button"
                className={styles.logoutBtn}
                onClick={() => void logout()}
                title={t("Sign Out", locale)}
                aria-label={t("Sign Out", locale)}
              >
                <FontAwesomeIcon icon={faRightFromBracket} />
              </button>
            </div>
          )}
        </div>
      </header>

      {paletteOpen && (
        <div className={styles.paletteOverlay} onClick={() => setPaletteOpen(false)}>
          <div className={styles.paletteCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.paletteInputRow}>
              <FontAwesomeIcon icon={faMagnifyingGlass} style={{ color: "#64748b" }} />
              <input
                type="text"
                autoFocus
                className={styles.paletteInput}
                placeholder={t("Jump to page (Funnel, Centers, Doctors, Sales...)", locale)}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filteredPages[0]) {
                    router.push(filteredPages[0].path);
                    setPaletteOpen(false);
                  }
                }}
              />
            </div>
            <div className={styles.paletteResults}>
              {filteredPages.map((page) => (
                <button
                  key={page.path}
                  type="button"
                  className={styles.paletteItem}
                  onClick={() => {
                    router.push(page.path);
                    setPaletteOpen(false);
                  }}
                >
                  <span>{t(page.title, locale)}</span>
                  <FontAwesomeIcon icon={faArrowRight} style={{ fontSize: 12, opacity: 0.6 }} />
                </button>
              ))}
              {filteredPages.length === 0 && (
                <div className={styles.notifEmpty}>
                  {t("No matching pages found.", locale)}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
