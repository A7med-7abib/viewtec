export type UserRole =
  | "admin"
  | "sales_representative"
  | "engineering"
  | "management"
  | "engineer";

export type ModuleKey =
  | "centers"
  | "doctors"
  | "demos"
  | "visits"
  | "sales"
  | "funnel"
  | "trips"
  | "tasks"
  | "conferences";

export type PermissionPageKey =
  | "calendar"
  | "doctors"
  | "centers"
  | "demos"
  | "visits"
  | "sales"
  | "funnel"
  | "trips"
  | "conferences";

export type ModulePermissionLevel = "view_only" | "view_and_edit";

export interface UserNavigation {
  show_dashboard_page?: boolean;
  show_team_page?: boolean;
  show_products_page?: boolean;
  show_admin_dashboard?: boolean;
  show_admin_panel?: boolean;
  show_calendar_page?: boolean;
  show_doctors_page?: boolean;
  show_centers_page?: boolean;
  show_demos_page?: boolean;
  show_visits_page?: boolean;
  show_sales_page?: boolean;
  show_funnel_page?: boolean;
  show_transportation_page?: boolean;
  show_conferences_page?: boolean;
  [key: string]: unknown;
}

export interface UserPermissions {
  modules?: Partial<Record<ModuleKey, ModulePermissionLevel>>;
  pages?: Partial<Record<PermissionPageKey, boolean>>;
  can_mark_installments_paid?: boolean;
  [key: string]: unknown;
}

export interface ModuleActions {
  view?: boolean;
  create?: boolean;
  update?: boolean;
  delete?: boolean;
  mark_paid?: boolean;
}

export type ActionModuleKey = ModuleKey | "products" | "team";

export type UserActions = Partial<Record<ActionModuleKey, ModuleActions>>;

export interface AuthUser {
  id: number | string;
  name: string;
  email: string;
  role: UserRole;
  role_label?: string;
  must_change_password?: boolean;
  email_verified?: boolean;
  email_verified_at?: string | null;
  is_active?: boolean;
  phone?: string | null;
  region_id?: number | string | null;
  governorate_id?: number | string | null;
  avatar_url?: string | null;
  navigation?: UserNavigation;
  permissions?: UserPermissions;
  actions?: UserActions;
  [key: string]: unknown;
}

export interface LookupItem {
  id: number | string;
  name: string;
  name_ar?: string;
  label?: string;
  code?: string;
  [key: string]: unknown;
}

export interface LookupsFeatures {
  voice: boolean;
  export: boolean;
  places: boolean;
}

export interface InstallmentFrequencyLookupItem extends LookupItem {
  value?: string;
  name_en?: string;
  name_ar?: string;
  months_interval?: number;
  is_active?: boolean;
}

export interface LookupsPayload {
  regions: LookupItem[];
  governorates: LookupItem[];
  centers?: LookupItem[];
  doctor_specializations: LookupItem[];
  product_specializations: LookupItem[];
  engineers: LookupItem[];
  products: LookupItem[];
  installment_frequencies?: InstallmentFrequencyLookupItem[];
  enums: Record<string, LookupItem[] | Record<string, string>>;
  features: LookupsFeatures;
  [key: string]: unknown;
}

export interface UserSettings {
  locale: "en" | "ar";
  notification_prefs?: Record<string, boolean>;
  [key: string]: unknown;
}

export interface AppNotification {
  id: string;
  title?: string;
  message?: string;
  body?: string;
  read_at?: string | null;
  created_at?: string;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta?: {
    current_page?: number;
    last_page?: number;
    per_page?: number;
    total?: number;
    [key: string]: unknown;
  };
  links?: Record<string, string | null>;
}

export interface OpportunityTabCounts {
  interest: number;
  consideration: number;
  consideration_only?: number;
  demo?: number;
  intent: number;
  purchase: number;
  lost: number;
}

export interface OpportunitiesPaginatedResponse<T> extends PaginatedResponse<T> {
  tab_counts?: OpportunityTabCounts;
}

export interface DataResponse<T> {
  data: T;
  message?: string;
}

export interface AsyncJobCreated {
  id: string;
  status: "queued" | "pending" | "processing" | "completed" | "failed";
  download_url?: string | null;
  download_path?: string | null;
}

export type VoiceTargetType =
  | "visit"
  | "demo"
  | "doctor"
  | "center"
  | "task"
  | "trip"
  | "product"
  | "conference"
  | "user"
  | "opportunity"
  | "opportunity_event";

export interface VoiceTranscriptionResult {
  id: string;
  target_type?: VoiceTargetType | string | null;
  target_id?: number | null;
  target_field?: string | null;
  status: "queued" | "processing" | "completed" | "failed";
  transcript?: string | null;
  error?: string | null;
}

export interface ExportJobResult {
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  download_url?: string | null;
  download_path?: string | null;
  error?: string | null;
}
