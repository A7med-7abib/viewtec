"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ApiRequestError,
  authService,
  emitToast,
  lookupsService,
  setApiLocale,
  settingsService,
  subscribeToAuthEvents,
} from "@/lib/api";
import { disconnectEcho, getEcho } from "@/lib/echo";
import {
  emitWorkspaceDataChanged,
  type UserPermissionsChangedEvent,
  type WorkspaceDataChangedEvent,
} from "@/lib/realtime";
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
  getDefaultLandingRoute,
} from "@/lib/permissions";
import type {
  AppNotification,
  AuthUser,
  LookupsPayload,
  UserRole,
} from "@/types/api";

const PUBLIC_AUTH_ROUTES = ["/login", "/forgot-password", "/reset-password"];

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  backendOffline: boolean;
  lookups: LookupsPayload | null;
  locale: "en" | "ar";
  notifications: AppNotification[];
  unreadCount: number;
  login: (email: string, password: string, role?: UserRole) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  refreshLookups: () => Promise<void>;
  changeLocale: (next: "en" | "ar") => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendOffline, setBackendOffline] = useState(false);
  const [authErrorMessage, setAuthErrorMessage] = useState<string | null>(null);
  const [lookups, setLookups] = useState<LookupsPayload | null>(null);
  const [locale, setLocaleState] = useState<"en" | "ar">("en");
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const etagRef = useRef<string | null>(null);

  const isPublicAuthRoute = PUBLIC_AUTH_ROUTES.some((r) => pathname?.startsWith(r));

  const refreshLookups = useCallback(async () => {
    const res = await lookupsService.getLookups(etagRef.current);
    if (res.etag) etagRef.current = res.etag;
    if (!res.notModified && res.data) {
      setLookups(res.data);
    }
    setBackendOffline(false);
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await settingsService.getNotifications(true);
      setNotifications(res.data ?? []);
    } catch {
      setNotifications([]);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    setAuthErrorMessage(null);
    try {
      const res = await authService.me();
      const authedUser = res.data;
      setUser(authedUser);
      setBackendOffline(false);

      if (authedUser?.must_change_password && pathname !== "/change-password") {
        router.replace("/change-password");
        return;
      }

      await Promise.all([refreshLookups(), loadNotifications()]);
    } catch (err) {
      setUser(null);
      if (err instanceof ApiRequestError) {
        if (err.isNetworkError) {
          setBackendOffline(true);
          setAuthErrorMessage(
            "Cannot connect to ViewTec FieldOps backend. Start the backend server / tunnel and retry."
          );
        } else if (err.status === 401) {
          setBackendOffline(false);
          if (!PUBLIC_AUTH_ROUTES.some((r) => pathname?.startsWith(r))) {
            router.replace("/login");
          }
        } else {
          setAuthErrorMessage(err.message);
        }
      } else {
        setAuthErrorMessage("Failed to verify session with backend.");
      }
    } finally {
      setLoading(false);
    }
  }, [loadNotifications, pathname, refreshLookups, router]);

  useEffect(() => {
    const savedLocale =
      typeof window !== "undefined"
        ? (localStorage.getItem("viewtec_locale") as "en" | "ar" | null)
        : null;
    if (savedLocale === "ar" || savedLocale === "en") {
      setApiLocale(savedLocale);
      if (typeof document !== "undefined") {
        document.documentElement.lang = savedLocale;
        document.documentElement.dir = savedLocale === "ar" ? "rtl" : "ltr";
      }
      queueMicrotask(() => setLocaleState(savedLocale));
    }
    queueMicrotask(() => {
      void refreshAuth();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToAuthEvents((event) => {
      if (event.type === "unauthenticated") {
        setUser(null);
        if (!isPublicAuthRoute) {
          router.replace("/login");
        }
      } else if (event.type === "password_change_required") {
        if (pathname !== "/change-password") {
          router.replace("/change-password");
        }
      } else if (event.type === "account_blocked") {
        setUser(null);
        setAuthErrorMessage(event.message || "Your account is currently blocked.");
      }
    });
    return unsubscribe;
  }, [isPublicAuthRoute, pathname, router]);

  useEffect(() => {
    if (!loading && !user && !backendOffline && !authErrorMessage && !isPublicAuthRoute) {
      router.replace("/login");
    }
  }, [authErrorMessage, backendOffline, isPublicAuthRoute, loading, router, user]);

  // Guard admin-only and hidden-by-permission routes
  useEffect(() => {
    if (loading || !user || !pathname) return;
    const fallbackRoute = getDefaultLandingRoute(user);
    if (
      (pathname === "/" || pathname.startsWith("/dashboard")) &&
      !canShowDashboardPage(user)
    ) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/team") && !canShowTeamPage(user)) {
      router.replace(fallbackRoute);
    } else if (
      (pathname.startsWith("/products") || pathname.startsWith("/product")) &&
      !canShowProductsPage(user)
    ) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/admin") && !canShowAdminPanel(user)) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/calendar") && !canShowCalendarPage(user)) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/doctors") && !canShowDoctorsPage(user)) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/centers") && !canShowCentersPage(user)) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/demo") && !canShowDemosPage(user)) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/visits") && !canShowVisitsPage(user)) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/sales") && !canShowSalesPage(user)) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/funnel") && !canShowFunnelPage(user)) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/transportation") && !canShowTransportationPage(user)) {
      router.replace(fallbackRoute);
    } else if (pathname.startsWith("/events") && !canShowConferencesPage(user)) {
      router.replace(fallbackRoute);
    }
  }, [loading, pathname, router, user]);

  const login = useCallback(
    async (email: string, password: string, role?: UserRole) => {
      const res = await authService.login(
        role ? { email, password, role } : { email, password }
      );
      const authedUser = res.data;
      setUser(authedUser);
      setBackendOffline(false);
      setAuthErrorMessage(null);

      if (authedUser?.must_change_password) {
        router.replace("/change-password");
      } else {
        await Promise.all([refreshLookups(), loadNotifications()]);
        router.replace(getDefaultLandingRoute(authedUser));
      }
      return authedUser;
    },
    [loadNotifications, refreshLookups, router]
  );

  // Subscribe to Laravel Reverb private channels when authenticated
  useEffect(() => {
    if (!user?.id) return;
    const echo = getEcho();
    if (!echo) return;

    const userId = String(user.id);
    const isAdmin = user.role === "admin";
    const userChannelName = `App.Models.User.${userId}`;

    const userChannel = echo.private(userChannelName);
    userChannel.notification(() => {
      void loadNotifications();
    });
    userChannel.listen(".user.permissions.changed", (event: UserPermissionsChangedEvent) => {
      if (event?.reason === "account_deactivated" || event?.reason === "account_archived") {
        disconnectEcho();
        setUser(null);
        setNotifications([]);
        emitToast("error", "Your account access has been revoked.");
        router.replace("/login");
        return;
      }
      void refreshAuth();
    });
    userChannel.listen(".workspace.data.changed", (event: WorkspaceDataChangedEvent) => {
      emitWorkspaceDataChanged(event);
    });

    const sharedChannel = echo.private("workspace.shared");
    sharedChannel.listen(".workspace.data.changed", (event: WorkspaceDataChangedEvent) => {
      if (String(event?.actor_id ?? "") !== userId) {
        if (event?.entity === "lookups") {
          void refreshLookups();
        }
        emitWorkspaceDataChanged(event);
      }
    });

    const adminChannel = isAdmin ? echo.private("workspace.admin") : null;
    if (adminChannel) {
      adminChannel.listen(".workspace.data.changed", (event: WorkspaceDataChangedEvent) => {
        emitWorkspaceDataChanged(event);
      });
    }

    return () => {
      echo.leave(userChannelName);
      echo.leave("workspace.shared");
      if (isAdmin) {
        echo.leave("workspace.admin");
      }
    };
  }, [loadNotifications, refreshAuth, refreshLookups, router, user?.id, user?.role]);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      disconnectEcho();
      setUser(null);
      setNotifications([]);
      router.replace("/login");
    }
  }, [router]);

  const changeLocale = useCallback(
    async (next: "en" | "ar") => {
      setApiLocale(next);
      etagRef.current = null;
      if (typeof window !== "undefined") {
        localStorage.setItem("viewtec_locale", next);
      }
      if (typeof document !== "undefined") {
        document.documentElement.lang = next;
        document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
      }
      setLocaleState(next);
      if (user) {
        try {
          await settingsService.updateSettings({ locale: next });
        } catch {
          // Non-fatal
        }
        try {
          await refreshLookups();
        } catch {
          // Non-fatal
        }
      }
    },
    [refreshLookups, user]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    await settingsService.markNotificationRead(id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await settingsService.markAllNotificationsRead();
    setNotifications([]);
  }, []);

  const blockProtectedContent = !isPublicAuthRoute && (loading || !user);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        backendOffline,
        lookups,
        locale,
        notifications,
        unreadCount: notifications.length,
        login,
        logout,
        refreshAuth,
        refreshLookups,
        changeLocale,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {blockProtectedContent ? (
        <div
          className="min-vh-100 d-flex align-items-center justify-content-center p-4"
          style={{ background: "#f8fafc" }}
        >
          <div
            className="card border-0 shadow-sm text-center p-4"
            style={{ maxWidth: 460, width: "100%" }}
          >
            {loading ? (
              <>
                <div className="spinner-border text-success mx-auto mb-3" role="status" />
                <h2 className="h6 fw-bold mb-1">Connecting to Backend...</h2>
                <p className="text-muted small mb-0">
                  Verifying your session with ViewTec FieldOps API
                </p>
              </>
            ) : backendOffline || authErrorMessage ? (
              <>
                <div className="alert alert-danger small mb-3">
                  {authErrorMessage ||
                    "Backend server is unreachable. Start the backend server to use the application."}
                </div>
                <div className="d-flex gap-2 justify-content-center">
                  <button
                    type="button"
                    className="btn btn-success btn-sm px-3"
                    onClick={() => void refreshAuth()}
                  >
                    Retry Connection
                  </button>
                  <Link href="/login" className="btn btn-outline-secondary btn-sm px-3">
                    Go to Sign In
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div className="spinner-border spinner-border-sm text-secondary mx-auto mb-2" />
                <p className="text-muted small mb-0">Redirecting to Sign In...</p>
              </>
            )}
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
