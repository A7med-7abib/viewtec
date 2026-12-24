import type { ActionModuleKey, AuthUser, ModuleActions, ModuleKey, PermissionPageKey } from "@/types/api";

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

export const PERMISSION_PAGES: Array<{ key: PermissionPageKey; label: string; route: string }> = [
  { key: "calendar", label: "Calendar", route: "/calendar" },
  { key: "doctors", label: "Doctors", route: "/doctors" },
  { key: "centers", label: "Centers", route: "/centers" },
  { key: "demos", label: "Demos", route: "/demo" },
  { key: "visits", label: "Visits", route: "/visits" },
  { key: "sales", label: "Sales", route: "/sales" },
  { key: "funnel", label: "Sales Funnel", route: "/funnel" },
  { key: "trips", label: "Transportation", route: "/transportation" },
  { key: "conferences", label: "Conferences & Events", route: "/events" },
];

export const DEFAULT_ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "sales_representative", label: "Sales Representative" },
  { value: "engineering", label: "Engineering" },
  { value: "management", label: "Management" },
  { value: "admin", label: "Admin" },
];

export function formatRoleLabel(
  role: unknown,
  roleLabel?: unknown
): string {
  const explicit = String(roleLabel ?? "").trim();
  if (explicit) return explicit;
  const raw = String(role ?? "").trim().toLowerCase();
  switch (raw) {
    case "admin":
      return "Admin";
    case "sales_representative":
      return "Sales Representative";
    case "engineering":
    case "engineer":
      return "Engineering";
    case "management":
      return "Management";
    default:
      return raw ? raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Engineering";
  }
}

export function createDefaultPagePermissions(): Record<PermissionPageKey, boolean> {
  return {
    calendar: true,
    doctors: true,
    centers: true,
    demos: true,
    visits: true,
    sales: true,
    funnel: true,
    trips: true,
    conferences: true,
  };
}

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

export function canShowAdminPanel(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_admin_panel === "boolean") {
    return user.navigation.show_admin_panel;
  }
  return user.role === "admin";
}

export function canShowCalendarPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_calendar_page === "boolean") {
    return user.navigation.show_calendar_page;
  }
  if (user.role === "admin") return false;
  return user.permissions?.pages?.calendar !== false;
}

export function canShowDoctorsPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.navigation && typeof user.navigation.show_doctors_page === "boolean") {
    return user.navigation.show_doctors_page;
  }
  return user.permissions?.pages?.doctors !== false;
}

export function canShowCentersPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.navigation && typeof user.navigation.show_centers_page === "boolean") {
    return user.navigation.show_centers_page;
  }
  return user.permissions?.pages?.centers !== false;
}

export function canShowDemosPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.navigation && typeof user.navigation.show_demos_page === "boolean") {
    return user.navigation.show_demos_page;
  }
  return user.permissions?.pages?.demos !== false;
}

export function canShowVisitsPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_visits_page === "boolean") {
    return user.navigation.show_visits_page;
  }
  if (user.role === "admin") return false;
  return user.permissions?.pages?.visits !== false;
}

export function canShowSalesPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.navigation && typeof user.navigation.show_sales_page === "boolean") {
    return user.navigation.show_sales_page;
  }
  return user.permissions?.pages?.sales !== false;
}

export function canShowFunnelPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.navigation && typeof user.navigation.show_funnel_page === "boolean") {
    return user.navigation.show_funnel_page;
  }
  return user.permissions?.pages?.funnel !== false;
}

export function canShowTransportationPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.navigation && typeof user.navigation.show_transportation_page === "boolean") {
    return user.navigation.show_transportation_page;
  }
  if (user.role === "admin") return false;
  return user.permissions?.pages?.trips !== false;
}

export function canShowConferencesPage(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.navigation && typeof user.navigation.show_conferences_page === "boolean") {
    return user.navigation.show_conferences_page;
  }
  return user.permissions?.pages?.conferences !== false;
}

export function getDefaultLandingRoute(user: AuthUser | null | undefined): string {
  if (canShowDashboardPage(user)) return "/";
  if (canShowFunnelPage(user)) return "/funnel";
  if (canShowCalendarPage(user)) return "/calendar";
  if (canShowCentersPage(user)) return "/centers";
  if (canShowDoctorsPage(user)) return "/doctors";
  if (canShowDemosPage(user)) return "/demo";
  if (canShowVisitsPage(user)) return "/visits";
  if (canShowSalesPage(user)) return "/sales";
  if (canShowTransportationPage(user)) return "/transportation";
  if (canShowConferencesPage(user)) return "/events";
  return "/login";
}

export function canPerformAction(
  user: AuthUser | null | undefined,
  moduleKey: ActionModuleKey,
  action: keyof ModuleActions
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  const flag = user.actions?.[moduleKey]?.[action];
  if (typeof flag === "boolean") return flag;
  if (moduleKey === "products" || moduleKey === "team") return false;
  if (action === "view") {
    return user.permissions?.pages?.[moduleKey === "tasks" ? "calendar" : moduleKey] !== false;
  }
  if (action === "mark_paid") {
    return (
      user.permissions?.pages?.sales !== false &&
      user.permissions?.can_mark_installments_paid === true
    );
  }
  const pageVisible =
    user.permissions?.pages?.[moduleKey === "tasks" ? "calendar" : moduleKey] !== false;
  return pageVisible && user.permissions?.modules?.[moduleKey] !== "view_only";
}

export function canEditModule(
  user: AuthUser | null | undefined,
  moduleKey: ModuleKey
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  const moduleActions = user.actions?.[moduleKey];
  if (moduleActions) {
    if (typeof moduleActions.create === "boolean" || typeof moduleActions.update === "boolean") {
      return Boolean(moduleActions.create || moduleActions.update);
    }
  }
  const pageVisible =
    user.permissions?.pages?.[moduleKey === "tasks" ? "calendar" : moduleKey] !== false;
  if (!pageVisible) return false;
  const level = user.permissions?.modules?.[moduleKey];
  return level !== "view_only";
}

export function canMarkInstallmentsPaid(
  user: AuthUser | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  const flag = user.actions?.sales?.mark_paid;
  if (typeof flag === "boolean") return flag;
  return (
    user.permissions?.pages?.sales !== false &&
    user.permissions?.can_mark_installments_paid === true
  );
}
