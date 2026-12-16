import type { AuthUser, ModuleKey } from "@/types/api";

export const WORKSPACE_MODULES: Array<{ key: ModuleKey; label: string }> = [
  { key: "centers", label: "Centers" },
  { key: "doctors", label: "Doctors" },
  { key: "demos", label: "Demos" },
  { key: "visits", label: "Visits" },
  { key: "sales", label: "Sales" },
  { key: "funnel", label: "Sales Funnel" },
  { key: "trips", label: "Transportation / Trips" },
  { key: "tasks", label: "Weekly Plan Tasks" },
  { key: "conferences", label: "Conferences & Events" },
];

export function canShowDashboardPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_dashboard_page === "boolean") {
    return user.navigation.show_dashboard_page;
  }
  return user.role === "admin";
}

export function canShowTeamPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_team_page === "boolean") {
    return user.navigation.show_team_page;
  }
  return user.role === "admin";
}

export function canShowProductsPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_products_page === "boolean") {
    return user.navigation.show_products_page;
  }
  return user.role === "admin";
}

export function canShowCalendarPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_calendar_page === "boolean") {
    return user.navigation.show_calendar_page;
  }
  return user.role !== "admin";
}

export function canShowVisitsPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_visits_page === "boolean") {
    return user.navigation.show_visits_page;
  }
  return user.role !== "admin";
}

export function canShowTransportationPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_transportation_page === "boolean") {
    return user.navigation.show_transportation_page;
  }
  return user.role !== "admin";
}

export function canShowAdminPanel(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_admin_panel === "boolean") {
    return user.navigation.show_admin_panel;
  }
  return user.role === "admin";
}

export function getDefaultLandingRoute(user: AuthUser | null | undefined): string {
  return canShowDashboardPage(user) ? "/" : "/funnel";
}

export function canEditModule(
  user: AuthUser | null | undefined,
  moduleKey: ModuleKey
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  const level = user.permissions?.modules?.[moduleKey];
  return level !== "view_only";
}

export function canMarkInstallmentsPaid(
  user: AuthUser | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  return user.permissions?.can_mark_installments_paid === true;
}
