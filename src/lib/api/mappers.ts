import { getApiLocale } from "./client";

const AVATAR_PALETTE = [
  "#059669",
  "#475569",
  "#be123c",
  "#7c3aed",
  "#d97706",
  "#0284c7",
];

function asObj(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

export function extractName(val: unknown, fallback = ""): string {
  if (typeof val === "string") return val;
  const obj = asObj(val);
  if (!obj) return fallback;
  if (getApiLocale() === "ar") {
    return String(obj.name_ar ?? obj.label ?? obj.name ?? obj.name_en ?? fallback);
  }
  return String(obj.name ?? obj.name_en ?? obj.label ?? obj.name_ar ?? fallback);
}

export function extractLookupNames(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => extractName(item, ""))
    .map((s) => s.trim())
    .filter(Boolean);
}

export function extractEnumOptions(
  raw: unknown
): Array<{ value: string; label: string }> {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === "string") return { value: item, label: item };
        const obj = asObj(item);
        if (!obj) return null;
        const value = String(obj.value ?? obj.code ?? obj.id ?? obj.name ?? "");
        const label = extractName(obj, value);
        return value ? { value, label: label || value } : null;
      })
      .filter((x): x is { value: string; label: string } => x !== null);
  }
  const obj = asObj(raw);
  if (!obj) return [];
  return Object.entries(obj).map(([value, label]) => ({
    value,
    label: String(label ?? value),
  }));
}

export function makeInitials(name: string, fallback = "VT"): string {
  const cleaned = name.replace(/^Dr\.?\s*/i, "").trim();
  if (!cleaned) return fallback;
  const words = cleaned.split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function formatShortDate(iso?: unknown): string {
  if (!iso || typeof iso !== "string") return "";
  const d = new Date(iso.includes("T") ? iso : `${iso}T00:00:00`);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(getApiLocale() === "ar" ? "ar-EG" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatMonthYear(iso?: unknown): string {
  if (!iso || typeof iso !== "string") return "";
  const d = new Date(iso.includes("T") ? iso : `${iso}T00:00:00`);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString(getApiLocale() === "ar" ? "ar-EG" : "en-US", {
    month: "long",
    year: "numeric",
  });
}

export function mapDoctorFromApi(d: Record<string, unknown>) {
  const name = String(d.name ?? "Doctor");
  const govs = Array.isArray(d.governorates)
    ? (d.governorates as unknown[]).map((g) => extractName(g)).filter(Boolean)
    : [];
  const workplacesRaw = Array.isArray(d.workplaces) ? d.workplaces : [];
  const workplaces = workplacesRaw.map((w) => {
    const wp = asObj(w) ?? {};
    return {
      name: String(wp.center_name ?? wp.name ?? "Clinic"),
      days: Array.isArray(wp.day_codes)
        ? (wp.day_codes as string[])
        : Array.isArray(wp.days)
          ? (wp.days as string[])
          : [],
    };
  });

  const primaryGov =
    govs[0] ||
    extractName(d.governorate) ||
    extractName(asObj(workplacesRaw[0])?.governorate, "");

  return {
    id: String(d.id ?? ""),
    name,
    initials: makeInitials(name, "DR"),
    location: govs.length > 0 ? govs.join(" · ") : primaryGov,
    governorate: primaryGov,
    specialization: extractName(d.specialization, ""),
    phone: String(d.phone ?? ""),
    workplaces,
    notes: String(d.notes ?? ""),
  };
}

export function mapCenterFromApi(c: Record<string, unknown>) {
  const installed = Array.isArray(c.installed_products) ? c.installed_products : [];
  const products = Array.isArray(c.products)
    ? (c.products as unknown[]).map((p) => extractName(p, String(p)))
    : installed.map((p) => String(asObj(p)?.product_name ?? extractName(p))).filter(Boolean);

  const competitorsRaw = Array.isArray(c.competitors)
    ? c.competitors
    : Array.isArray(c.competitor_products)
      ? c.competitor_products
      : [];
  const competitorProducts = competitorsRaw
    .map((cp) => {
      if (typeof cp === "string") return cp;
      const obj = asObj(cp);
      return String(obj?.product_name ?? obj?.brand ?? obj?.name ?? "");
    })
    .filter(Boolean);

  const staffRaw = Array.isArray(c.staff) ? c.staff : [];
  const staff = staffRaw.map((s) => {
    const obj = asObj(s) ?? {};
    const ccRaw = String(obj.phone_cc ?? obj.country_code ?? "+20");
    return {
      id: String(obj.id ?? ""),
      name: String(obj.name ?? obj.full_name ?? ""),
      phone: String(obj.phone ?? ""),
      countryCode: ccRaw.includes("(") ? ccRaw : `${ccRaw} (EG)`,
      position: String(obj.position_label ?? obj.position ?? obj.role ?? ""),
      email: obj.email ? String(obj.email) : undefined,
    };
  });

  const doctorsRaw = Array.isArray(c.doctors) ? c.doctors : [];
  const doctors = doctorsRaw.map((doc, idx) => {
    const obj = asObj(doc) ?? {};
    const docName = String(obj.name ?? "");
    return {
      id: obj.id != null ? Number(obj.id) : undefined,
      name: docName,
      initials: makeInitials(docName, "DR"),
      bg: AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
      specialization: extractName(obj.specialization, "Ophthalmology"),
    };
  });

  const canObj = asObj(c.can);

  return {
    id: String(c.id ?? ""),
    name: String(c.name ?? ""),
    type: String(c.type_label ?? extractName(c.type, "")),
    address: String(c.address ?? ""),
    governorate: extractName(c.governorate, ""),
    mapLink: String(c.map_url ?? c.mapLink ?? ""),
    locationSource: c.google_place_id ? "Google Places" : "Manual entry",
    doctorsCount: Number(c.doctors_count ?? (doctors.length || staff.length)),
    devicesCount: Number(c.devices_count ?? products.length),
    competitorsCount: Number(c.competitors_count ?? competitorProducts.length),
    products,
    competitorProducts,
    notes: String(c.notes ?? ""),
    doctors,
    staff,
    canUpdate: canObj?.update !== false,
    canEditStaff: canObj?.edit_staff === true || (canObj?.edit_staff === undefined && canObj?.update !== false),
    canRecordDemo: canObj?.record_demo !== false,
  };
}

export function mapProductFromApi(p: Record<string, unknown>, idx = 0) {
  const name = String(p.name ?? "");
  const words = name.trim().split(/\s+/);
  const acronym =
    words.length === 1
      ? words[0].slice(0, 3).toUpperCase()
      : words
          .map((w) => w[0] ?? "")
          .join("")
          .slice(0, 3)
          .toUpperCase();

  const specsRaw = Array.isArray(p.specializations) ? p.specializations : [];
  const specializations = specsRaw
    .map((s) => extractName(s, "Others"))
    .filter(Boolean);

  return {
    id: String(p.id ?? ""),
    name,
    brand: String(p.brand ?? "ViewTec"),
    model: String(p.sku ?? p.model ?? ""),
    serialNumber: p.serial_number ? String(p.serial_number) : undefined,
    catalogPrice: Number(p.catalog_price ?? 0),
    acronym,
    bannerColor: String(p.banner_color ?? AVATAR_PALETTE[idx % AVATAR_PALETTE.length]),
    imageUrl: p.image_url ? String(p.image_url) : undefined,
    specializations: specializations.length > 0 ? specializations : ["Others"],
    description: String(p.description ?? ""),
  };
}

export interface FunnelProductLostReason {
  opportunityId: string;
  code: string;
  leadType: string;
  leadId: string;
  leadName: string;
  lostReason: string;
  lostReasonLabel: string;
  lostNotes: string;
  lostDate: string;
  writtenByName: string;
  writtenAt: string;
}

export function mapFunnelProductLostReason(r: Record<string, unknown>): FunnelProductLostReason {
  const writtenByObj = asObj(r.written_by);
  return {
    opportunityId: String(r.opportunity_id ?? ""),
    code: String(r.code ?? ""),
    leadType: String(r.lead_type ?? ""),
    leadId: String(r.lead_id ?? ""),
    leadName: String(r.lead_name ?? ""),
    lostReason: String(r.lost_reason ?? ""),
    lostReasonLabel: String(r.lost_reason_label ?? r.lost_reason ?? "Lost"),
    lostNotes: String(r.lost_notes ?? ""),
    lostDate: r.lost_date ? formatShortDate(r.lost_date) : "",
    writtenByName: String(r.written_by_name ?? writtenByObj?.name ?? ""),
    writtenAt: r.written_at ? formatShortDate(r.written_at) : "",
  };
}

export function mapFunnelProductFromApi(p: Record<string, unknown>, idx = 0) {
  const base = mapProductFromApi(p, idx);
  const countsObj = asObj(p.counts);
  const lastByObj = asObj(p.last_stage_changed_by);
  const lostReasonsRaw = Array.isArray(p.lost_reasons) ? p.lost_reasons : [];
  return {
    id: base.id,
    name: base.name,
    brandModel: `${base.brand}${base.model ? ` · ${base.model}` : ""}`,
    catalogPrice: base.catalogPrice,
    acronym: base.acronym,
    bannerColor: base.bannerColor,
    specializations: base.specializations,
    inInterestCount: Number(p.interest_count ?? countsObj?.interest ?? p.in_interest_count ?? 0),
    demoCount: Number(p.demo_count ?? countsObj?.demo ?? 0),
    intentCount: Number(p.intent_count ?? countsObj?.intent ?? 0),
    lostCount: Number(p.lost_count ?? countsObj?.lost ?? 0),
    purchasedCount: Number(p.purchased_count ?? countsObj?.purchased ?? 0),
    lastStageChangedByName: lastByObj?.name ? String(lastByObj.name) : undefined,
    lostReasons: lostReasonsRaw.map((lr) =>
      mapFunnelProductLostReason((asObj(lr) ?? {}) as Record<string, unknown>)
    ),
  };
}

export function mapDemoFromApi(d: Record<string, unknown>) {
  const engName = extractName(d.engineer, "");
  const statusCode = String(d.status ?? "").toLowerCase();
  const statusRaw = String(d.status_label ?? d.status ?? "Scheduled").toLowerCase();
  const status: "Scheduled" | "Completed" | "Busy" | "Cancelled" =
    statusCode === "completed" || statusRaw === "completed"
      ? "Completed"
      : statusCode === "cancelled" || statusRaw === "cancelled"
        ? "Cancelled"
        : statusCode === "postponed" ||
            statusCode === "busy" ||
            statusRaw === "postponed" ||
            statusRaw === "busy"
          ? "Busy"
          : "Scheduled";

  return {
    id: String(d.id ?? ""),
    startDate: formatShortDate(d.start_date),
    rawStartDate: String(d.start_date ?? "").slice(0, 10),
    startTime: String(d.start_time ?? ""),
    endDate: formatShortDate(d.end_date ?? d.start_date),
    rawEndDate: String(d.end_date ?? d.start_date ?? "").slice(0, 10),
    center: extractName(d.center, String(d.location ?? "")),
    doctor: extractName(d.doctor, ""),
    product: extractName(d.product, ""),
    engineer: engName,
    salesman: engName,
    status,
    notes: String(d.notes ?? ""),
  };
}

export function mapVisitFromApi(v: Record<string, unknown>, idx = 0) {
  const engName = extractName(v.engineer, String(v.engineer_name ?? ""));
  const rawType = String(v.type ?? "").toLowerCase();
  const typeLabel = String(v.type_label ?? v.visit_type ?? "First Time");
  const mappedType =
    rawType === "delivery" || /deliv|تسليم/i.test(typeLabel)
      ? "Delivery"
      : rawType === "follow_up" || typeLabel === "Follow Up" || typeLabel === "Follow-up"
        ? "Follow-up"
        : rawType === "check_device" || typeLabel === "Check Device"
          ? "Check Device"
          : rawType === "collection" || typeLabel === "Collection"
            ? "Collection"
            : rawType === "demo" || rawType === "presentation" || typeLabel === "Demo" || typeLabel === "Presentation" || typeLabel === "Presentation Demo"
              ? "Demo"
              : "First Time";

  const productId = v.product_id != null ? Number(v.product_id) : null;
  const deviceLabel =
    productId === null && !v.product
      ? String(v.device_label ?? "None")
      : extractName(v.product, String(v.device_name ?? v.device_label ?? "None"));

  return {
    id: String(v.id ?? ""),
    date: formatShortDate(v.visit_date ?? v.date),
    rawDate: String(v.visit_date ?? v.date ?? "").slice(0, 10),
    monthYear: formatMonthYear(v.visit_date ?? v.date),
    center: extractName(v.center, String(v.center_name ?? "")),
    productId,
    device: deviceLabel,
    deviceLabel,
    visitType: mappedType as
      | "First Time"
      | "Check Device"
      | "Collection"
      | "Demo"
      | "Follow-up"
      | "Delivery",
    visitTypeValue: rawType || mapVisitTypeToApi(mappedType),
    visitTypeLabel: typeLabel || mappedType,
    engineer: {
      name: engName,
      initials: makeInitials(engName, "EN"),
      bg: AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
    },
    notes: String(v.notes ?? ""),
  };
}

export function mapTripFromApi(t: Record<string, unknown>) {
  const legs = Array.isArray(t.legs) ? t.legs : Array.isArray(t.stops) ? t.stops : [];
  const stops = legs.map((l) => {
    const obj = asObj(l) ?? {};
    return {
      location: String(obj.location ?? ""),
      costFromPrev: Number(obj.cost_from_prev ?? obj.costFromPrev ?? 0),
    };
  });

  return {
    id: String(t.id ?? ""),
    date: formatShortDate(t.trip_date ?? t.date),
    rawDate: String(t.trip_date ?? t.date ?? "").slice(0, 10),
    monthYear: formatMonthYear(t.trip_date ?? t.date),
    stops,
    otherExpenses: Number(t.other_expenses ?? t.otherExpenses ?? 0),
    totalCost: Number(t.total ?? t.totalCost ?? 0),
    notes: String(t.notes ?? "—"),
  };
}

function resolveTaskCreatorRole(
  raw: Record<string, unknown>
): "admin" | "engineer" {
  const roleVal = String(
    raw.created_by_role ??
      raw.creator_role ??
      raw.assigned_by_role ??
      asObj(raw.created_by)?.role ??
      asObj(raw.creator)?.role ??
      asObj(raw.assigned_by)?.role ??
      ""
  )
    .trim()
    .toLowerCase();

  if (roleVal === "admin" || Boolean(raw.is_admin_task ?? raw.assigned_by_admin)) {
    return "admin";
  }

  const creatorId =
    raw.created_by_id ?? asObj(raw.created_by)?.id ?? asObj(raw.creator)?.id;
  const engineerId = raw.engineer_id ?? asObj(raw.engineer)?.id;
  if (
    creatorId != null &&
    engineerId != null &&
    Number(creatorId) !== Number(engineerId)
  ) {
    return "admin";
  }

  return "engineer";
}

export function mapTaskFromApi(t: Record<string, unknown>) {
  const dateStr = String(t.task_date ?? t.dateStr ?? "");
  const d = new Date(`${dateStr}T00:00:00`);
  const dayIndex = isNaN(d.getDay()) ? 0 : d.getDay();
  const startTime = String(t.start_time ?? "09:00");
  const endTime = String(t.end_time ?? "10:00");

  const toDec = (s: string) => {
    const [h, m] = s.split(":");
    return (parseInt(h, 10) || 9) + (parseInt(m, 10) || 0) / 60;
  };

  const startDec = toDec(startTime);
  const endDec = toDec(endTime);
  const prioRaw = String(t.priority_label ?? t.priority ?? "Normal").trim();
  const priority = (["Urgent", "High", "Normal", "Low"].find(
    (p) => p.toLowerCase() === prioRaw.toLowerCase()
  ) ?? "Normal") as "Urgent" | "High" | "Normal" | "Low";

  return {
    id: String(t.id ?? ""),
    sourceId: String(t.id ?? ""),
    itemType: "task" as const,
    dayIndex,
    dateStr,
    title: String(t.note ?? t.title ?? ""),
    location: String(t.center_name ?? t.center_text ?? extractName(t.center, "")),
    startTime,
    endTime,
    startHourDecimal: Math.max(8, startDec),
    endHourDecimal: Math.max(startDec + 0.5, endDec),
    priority,
    createdByRole: resolveTaskCreatorRole(t),
    completed: String(t.status ?? "").toLowerCase() === "completed" || Boolean(t.completed),
    engineerId:
      t.engineer_id != null
        ? Number(t.engineer_id)
        : asObj(t.engineer)?.id != null
          ? Number(asObj(t.engineer)?.id)
          : null,
    engineerName: extractName(t.engineer, String(t.engineer_name ?? "")),
  };
}

export function mapCalendarItemFromApi(item: Record<string, unknown>) {
  const rawType = String(item.item_type ?? "task").toLowerCase();
  const itemType: "task" | "demo" | "conference" =
    rawType === "demo" ? "demo" : rawType === "conference" ? "conference" : "task";

  const dateStr = String(item.date ?? item.task_date ?? "").slice(0, 10);
  const d = new Date(`${dateStr}T00:00:00`);
  const dayIndex = isNaN(d.getDay()) ? 0 : d.getDay();

  const allDay = Boolean(item.all_day);
  const startTime = String(item.start_time ?? (allDay ? "09:00" : "09:00")).slice(0, 5);
  const endTime = String(
    item.end_time ?? (itemType === "conference" || allDay ? "16:00" : "10:00")
  ).slice(0, 5);

  const toDec = (s: string) => {
    const [h, m] = s.split(":");
    return (parseInt(h, 10) || 9) + (parseInt(m, 10) || 0) / 60;
  };
  const startDec = Math.max(8, toDec(startTime));
  const endDec = Math.min(18, Math.max(startDec + 0.75, toDec(endTime)));

  const prioRaw = String(item.priority ?? item.priority_label ?? "Normal")
    .trim()
    .toLowerCase();
  const priority: "Normal" | "High" | "Urgent" | "Teal" | "Low" =
    itemType === "conference"
      ? "Teal"
      : prioRaw === "urgent"
        ? "Urgent"
        : prioRaw === "high"
          ? "High"
          : prioRaw === "low"
            ? "Low"
            : itemType === "demo"
              ? "High"
              : "Normal";

  const dayDoctorNames = Array.isArray(item.day_doctor_names)
    ? item.day_doctor_names.map((d) => String(d ?? "").trim()).filter(Boolean)
    : typeof item.day_doctor_name === "string" && item.day_doctor_name.trim()
      ? item.day_doctor_name
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  const dayDoctorName = String(
    item.day_doctor_name ?? dayDoctorNames.join(", ")
  ).trim();

  return {
    id: String(item.uid ?? `${itemType}-${item.source_id ?? item.id ?? ""}-${dateStr}`),
    sourceId: String(item.source_id ?? item.id ?? ""),
    itemType,
    dayIndex,
    dateStr,
    title: String(item.title ?? ""),
    location: String(item.subtitle ?? item.location ?? ""),
    startTime,
    endTime,
    startHourDecimal: startDec,
    endHourDecimal: endDec,
    isEvent: itemType === "conference",
    priority,
    createdByRole: resolveTaskCreatorRole(item),
    completed: String(item.status ?? "").toLowerCase() === "completed",
    dayDoctorNames,
    dayDoctorName,
    engineerId:
      item.engineer_id != null
        ? Number(item.engineer_id)
        : asObj(item.engineer)?.id != null
          ? Number(asObj(item.engineer)?.id)
          : null,
    engineerName: extractName(item.engineer, String(item.engineer_name ?? "")),
  };
}

export interface ConferenceDayDoctorEntry {
  id?: number | null;
  doctorId: number | null;
  doctorName: string;
  doctorPhone?: string | null;
  isInterested?: boolean;
  notes?: string;
}

export function extractConferenceDayDoctors(
  day: Record<string, unknown>
): ConferenceDayDoctorEntry[] {
  const doctorsRaw = Array.isArray(day.doctors) ? day.doctors : [];
  if (doctorsRaw.length > 0) {
    const mapped = doctorsRaw
      .map((entry): ConferenceDayDoctorEntry | null => {
        const obj = asObj(entry);
        if (!obj) return null;
        const name = String(obj.doctor_name ?? obj.name ?? "").trim();
        if (!name && obj.doctor_id == null) return null;
        return {
          id: obj.id != null ? Number(obj.id) : null,
          doctorId: obj.doctor_id != null ? Number(obj.doctor_id) : null,
          doctorName: name,
          doctorPhone: obj.doctor_phone ? String(obj.doctor_phone) : null,
          isInterested: Boolean(obj.is_interested),
          notes: obj.notes ? String(obj.notes) : undefined,
        };
      })
      .filter((x): x is ConferenceDayDoctorEntry => x !== null);
    if (mapped.length > 0) return mapped;
  }

  const namesRaw = Array.isArray(day.doctor_names)
    ? day.doctor_names.map((n) => String(n ?? "").trim()).filter(Boolean)
    : [];
  if (namesRaw.length > 0) {
    return namesRaw.map((name, idx) => ({
      id: null,
      doctorId: null,
      doctorName: name,
      doctorPhone: idx === 0 && day.doctor_phone ? String(day.doctor_phone) : null,
      isInterested: idx === 0 ? Boolean(day.is_interested) : false,
    }));
  }

  const fallback = String(day.doctor_name ?? "").trim();
  if (!fallback) return [];
  return fallback
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name, idx) => ({
      id: null,
      doctorId: idx === 0 && day.doctor_id != null ? Number(day.doctor_id) : null,
      doctorName: name,
      doctorPhone: idx === 0 && day.doctor_phone ? String(day.doctor_phone) : null,
      isInterested: idx === 0 ? Boolean(day.is_interested) : false,
    }));
}

export function mapConferenceFromApi(c: Record<string, unknown>) {
  const startDate = String(c.start_date ?? "");
  const endDate = String(c.end_date ?? startDate);
  const sFmt = formatShortDate(startDate);
  const eFmt = formatShortDate(endDate);
  const datesDisplay = startDate === endDate ? sFmt : `${sFmt} – ${eFmt}`;

  const startTime = String(c.start_time ?? "09:00");
  const endTime = String(c.end_time ?? "17:00");

  const daysRaw = Array.isArray(c.days) ? c.days : [];
  const dailyPlans = daysRaw.map((day, idx) => {
    const obj = asObj(day) ?? {};
    const dayDoctors = extractConferenceDayDoctors(obj);
    const doctorNames = Array.isArray(obj.doctor_names)
      ? obj.doctor_names.map((n) => String(n ?? "").trim()).filter(Boolean)
      : dayDoctors.map((d) => d.doctorName).filter(Boolean);
    return {
      dayNumber: idx + 1,
      rawDate: String(obj.day_date ?? "").slice(0, 10),
      dateStr: formatShortDate(obj.day_date),
      doctorName: doctorNames.join(", ") || String(obj.doctor_name ?? ""),
      doctorNames,
      doctors: dayDoctors,
      notes: String(obj.notes ?? ""),
    };
  });

  const doctors = Array.from(
    new Set(
      dailyPlans
        .flatMap((dp) =>
          dp.doctorNames.length > 0 ? dp.doctorNames : [dp.doctorName]
        )
        .filter(Boolean)
    )
  );

  const statusRaw = String(c.status_label ?? c.status ?? "Upcoming");
  const status = (["Ongoing", "Upcoming", "Past", "Cancelled"].find(
    (s) => s.toLowerCase() === statusRaw.toLowerCase()
  ) ?? "Upcoming") as "Ongoing" | "Upcoming" | "Past" | "Cancelled";

  const participantsRaw = Array.isArray(c.participants) ? c.participants : [];
  const assignedEngineers = participantsRaw.map((p, idx) => {
    const pName = extractName(p, "EN");
    return {
      initials: makeInitials(pName, "EN"),
      bg: AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
    };
  });

  const canObj = asObj(c.can);

  return {
    id: String(c.id ?? ""),
    name: String(c.name ?? ""),
    status,
    venue: String(c.venue ?? ""),
    city: String(c.city ?? ""),
    address: c.address ? String(c.address) : undefined,
    mapUrl: c.map_url ? String(c.map_url) : undefined,
    doctors,
    startDate,
    endDate,
    datesDisplay,
    startTime,
    endTime,
    timeDisplay: `${startTime} – ${endTime}`,
    assignedEngineers,
    notes: c.notes ? String(c.notes) : undefined,
    dailyPlans,
    canUpdate: canObj?.update !== false,
    canDelete: canObj?.delete === true,
  };
}

export function mapSaleFromApi(s: Record<string, unknown>, idx = 0) {
  const amount = Number(s.final_amount ?? s.amount ?? 0);
  const collectedAmount = Number(s.paid_total ?? s.collectedAmount ?? 0);
  const balance = Number(s.balance ?? Math.max(0, amount - collectedAmount));
  const progressPercent = amount > 0 ? Math.min(100, Math.round((collectedAmount / amount) * 100)) : 0;

  const rawType = String(s.type ?? "");
  const type = (
    rawType === "maintenance"
      ? "Maintenance"
      : rawType === "consumables"
        ? "Consumables"
        : "Device Sale"
  ) as "Device Sale" | "Consumables" | "Maintenance";

  const rawPlan = String(s.payment_plan ?? "");
  const tradeIn = Number(s.trade_in ?? 0);
  const downPayment = Number(s.down_payment ?? 0);
  const collectionType = (
    rawPlan === "installments"
      ? "Installments"
      : tradeIn > 0
        ? "Trade-in"
        : "Cash"
  ) as "Installments" | "Cash" | "Trade-in";

  const rawStatus = String(s.status ?? "").toLowerCase();
  const overdueAmt = Number(s.overdue_amount ?? 0);
  const status = (
    overdueAmt > 0 || rawStatus === "overdue"
      ? "Overdue"
      : balance <= 0 || rawStatus === "paid" || rawStatus === "fully_paid"
        ? "Fully Paid"
        : "Active"
  ) as "Active" | "Fully Paid" | "Overdue";

  const channelLabel = String(s.channel_label ?? "Bank Transfer") as
    | "Cash"
    | "Bank Transfer"
    | "Cheque"
    | "Vodafone Cash"
    | "InstaPay";

  const docName = extractName(s.doctor, "");
  const centerObj = asObj(s.center);

  const installmentsRaw = Array.isArray(s.installments) ? s.installments : [];
  const installments = installmentsRaw.map((inst, i) => {
    const obj = asObj(inst) ?? {};
    const instStatusRaw = String(obj.status ?? "").toLowerCase();
    return {
      id: Number(obj.id ?? i + 1),
      number: Number(obj.seq ?? obj.number ?? i + 1),
      dueDate: formatShortDate(obj.due_date ?? obj.dueDate),
      channel: channelLabel,
      amount: Number(obj.amount ?? 0),
      status: (instStatusRaw === "paid" ? "Paid" : "Due") as "Due" | "Paid",
      canMarkPaid: obj.can_mark_paid === true,
      paidAt: obj.paid_at ? String(obj.paid_at) : null,
      paidIn: obj.paid_in
        ? formatShortDate(obj.paid_in)
        : obj.paid_at
          ? formatShortDate(obj.paid_at)
          : null,
    };
  });
  const saleCan = asObj(s.can);

  const amountSub =
    downPayment > 0
      ? `Down: EGP ${Math.round(downPayment / 1000)}K`
      : tradeIn > 0
        ? `Trade-in: EGP ${Math.round(tradeIn / 1000)}K`
        : undefined;

  return {
    id: String(s.id ?? ""),
    date: formatShortDate(s.sale_date ?? s.date),
    rawDate: String(s.sale_date ?? s.date ?? "").slice(0, 10),
    center: extractName(s.center, ""),
    location: extractName(centerObj?.governorate, String(centerObj?.address ?? "")),
    doctor: docName,
    doctorInitials: docName ? makeInitials(docName, "DR") : "",
    doctorBg: AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
    type,
    product: extractName(s.product, ""),
    productSub: String(asObj(s.product)?.sku ?? ""),
    unitPrice: Number(s.unit_price ?? amount),
    quantity: Number(s.quantity ?? 1),
    amount,
    amountSub,
    collectionType,
    collectionSub:
      balance <= 0
        ? "Paid in full"
        : `EGP ${collectedAmount.toLocaleString()} collected · ${channelLabel}`,
    collectedAmount,
    progressPercent,
    isOverdue: status === "Overdue",
    balance,
    status,
    channel: channelLabel,
    engineer: extractName(s.engineer, ""),
    discount: Number(s.discount ?? 0),
    tradeIn,
    downPayment,
    installments: installments.length > 0 ? installments : undefined,
    canMarkPaid: saleCan?.mark_paid === true,
  };
}

export function mapLeadFromApi(l: Record<string, unknown>) {
  const name = String(l.name ?? "");
  const rawLeadType = String(l.lead_type ?? l.type ?? "center").toLowerCase();
  const isDoctor = rawLeadType === "doctor";
  const leadType: "center" | "doctor" = isDoctor ? "doctor" : "center";
  const rawLeadId = Number(l.lead_id ?? l.id ?? 0);
  const typeLabel = isDoctor
    ? "Doctor"
    : String(l.center_type_label ?? "Private Eye Center");
  const engineers = Array.isArray(l.assigned_engineers) ? l.assigned_engineers : [];
  const firstEng = extractName(engineers[0], "Unassigned");
  const lastByObj = asObj(l.last_stage_changed_by) ?? asObj(l.last_updated_by);

  return {
    id: `${leadType}-${l.lead_id ?? l.id ?? ""}`,
    leadType,
    rawLeadId,
    name,
    initials: makeInitials(name, "LD"),
    type: typeLabel as
      | "Doctor"
      | "Private Hospital"
      | "Private Eye Center"
      | "Public / Academic"
      | "Public / Ministry"
      | "Private Clinic",
    funnelCount: Number(l.opportunities_count ?? 0),
    location: String(l.address ?? l.facility_name ?? extractName(l.governorate, "")),
    phone: String(l.phone ?? ""),
    notes: l.notes ? String(l.notes) : undefined,
    assignedEngineer: firstEng,
    lastStageChangedByName: lastByObj?.name ? String(lastByObj.name) : undefined,
    lastActivity: l.last_activity_at
      ? `Last activity ${formatShortDate(l.last_activity_at)}`
      : "",
    history: [],
  };
}

export type BackendOpportunityStage =
  | "interest"
  | "consideration"
  | "demo"
  | "intent"
  | "purchased"
  | "lost";

export function defaultAllowedTransitionsForStage(
  stage: BackendOpportunityStage
): BackendOpportunityStage[] {
  switch (stage) {
    case "interest":
      return ["demo", "intent", "lost"];
    case "consideration":
      return ["interest", "demo", "intent", "lost"];
    case "demo":
      return ["interest", "intent", "lost"];
    case "intent":
      return ["purchased", "lost"];
    default:
      return [];
  }
}

function normalizeTransitionStage(raw: unknown): BackendOpportunityStage | null {
  const s = String(raw ?? "").trim().toLowerCase();
  if (
    s === "interest" ||
    s === "consideration" ||
    s === "demo" ||
    s === "intent" ||
    s === "purchased" ||
    s === "lost"
  ) {
    return s;
  }
  if (s === "purchase" || s === "won") return "purchased";
  if (s === "fail" || s === "fails" || s === "failed") return "lost";
  return null;
}

export function mapOpportunityFromApi(o: Record<string, unknown>, idx = 0) {
  const leadObj = asObj(o.lead);
  const customerName = extractName(leadObj, String(o.customer_name ?? "Customer"));
  const rawStage = String(o.stage ?? "interest").toLowerCase();
  const backendStage: BackendOpportunityStage =
    rawStage === "consideration" ||
    rawStage === "demo" ||
    rawStage === "intent" ||
    rawStage === "purchased" ||
    rawStage === "lost"
      ? rawStage
      : rawStage === "negotiation" || rawStage === "quotation"
        ? "intent"
        : rawStage === "purchase" || rawStage === "won"
          ? "purchased"
          : rawStage === "failed" || rawStage === "fails"
            ? "lost"
            : "interest";

  const rawTab = String(o.tab ?? "").toLowerCase();
  const tabOrStage = rawTab || backendStage;
  const stageMap: Record<
    string,
    "interest" | "consideration" | "intent" | "purchase" | "fails"
  > = {
    interest: "interest",
    demo: "consideration",
    consideration: "consideration",
    negotiation: "intent",
    intent: "intent",
    quotation: "intent",
    purchased: "purchase",
    purchase: "purchase",
    won: "purchase",
    lost: "fails",
    failed: "fails",
    fails: "fails",
  };
  const stage = stageMap[tabOrStage] ?? "interest";

  const allowedTransitions: BackendOpportunityStage[] = Array.isArray(o.allowed_transitions)
    ? o.allowed_transitions
        .map((item) => normalizeTransitionStage(item))
        .filter((x): x is BackendOpportunityStage => x !== null)
    : defaultAllowedTransitionsForStage(backendStage);

  const saleObj = asObj(o.sale);
  const agreedPrice = Number(saleObj?.final_amount ?? o.agreed_price ?? 0);
  const demosRaw = Array.isArray(o.demos) ? o.demos : [];
  const nonCancelledDemos = demosRaw
    .map((d) => asObj(d))
    .filter((d): d is Record<string, unknown> => d !== null && String(d.status ?? "") !== "cancelled");
  const pendingDemo =
    [...nonCancelledDemos].reverse().find((d) => !d.outcome) ?? null;
  const latestDemo =
    pendingDemo ??
    nonCancelledDemos[nonCancelledDemos.length - 1] ??
    asObj(demosRaw[demosRaw.length - 1] ?? demosRaw[0]);

  const hasPendingDemoOutcome =
    typeof o.has_pending_demo_outcome === "boolean"
      ? o.has_pending_demo_outcome
      : backendStage === "demo"
        ? demosRaw.length > 0
          ? Boolean(pendingDemo)
          : true
        : false;

  const demoDate = latestDemo?.start_date
    ? `${formatShortDate(latestDemo.start_date)}${latestDemo.start_time ? ` · ${String(latestDemo.start_time)}` : ""}`
    : undefined;
  const quotationsRaw = Array.isArray(o.quotations) ? o.quotations : [];
  const latestQuote = asObj(quotationsRaw[quotationsRaw.length - 1] ?? quotationsRaw[0]);
  const leadType = String(o.lead_type ?? leadObj?.type ?? "center").toLowerCase() === "doctor"
    ? "doctor"
    : "center";
  const changedByUser = asObj(o.stage_changed_by_user) ?? asObj(o.updated_by_user);
  const stageChangedByName =
    String(
      o.stage_changed_by_name ??
        changedByUser?.name ??
        o.updated_by_name ??
        ""
    ).trim() || undefined;
  const initialPrice =
    o.initial_price !== undefined && o.initial_price !== null
      ? Number(o.initial_price)
      : undefined;
  const eventsRaw = Array.isArray(o.events) ? o.events : [];
  const history = eventsRaw.map((ev) => {
    const obj = asObj(ev) ?? {};
    const uObj = asObj(obj.user);
    const fromStage = obj.from_stage ? String(obj.from_stage) : undefined;
    const toStage = obj.to_stage ? String(obj.to_stage) : undefined;
    return {
      date: formatShortDate(obj.created_at),
      action:
        fromStage && toStage
          ? `${fromStage} → ${toStage}`
          : String(obj.type_label ?? obj.type ?? "Activity"),
      desc: String(obj.body ?? ""),
      userName: uObj?.name ? String(uObj.name) : undefined,
    };
  });

  return {
    id: String(o.id ?? ""),
    oppCode: String(o.code ?? `OPP-${o.id}`),
    leadId: `${leadType}-${o.lead_id ?? leadObj?.id ?? ""}`,
    customerName,
    initials: makeInitials(customerName, "OP"),
    avatarBg: AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
    phone: String(leadObj?.phone ?? o.phone ?? ""),
    product: extractName(o.product, ""),
    assignedEngineer: extractName(o.engineer, ""),
    followUpDate: o.next_follow_up ? formatShortDate(o.next_follow_up) : "—",
    stage,
    backendStage,
    stageLabel: String(
      o.stage_label ??
        (backendStage === "purchased"
          ? "Purchase"
          : backendStage.charAt(0).toUpperCase() + backendStage.slice(1))
    ),
    allowedTransitions,
    canDelete: typeof asObj(o.can)?.delete === "boolean" ? Boolean(asObj(o.can)?.delete) : undefined,
    hasPendingDemoOutcome,
    pendingDemoId: pendingDemo?.id !== undefined ? Number(pendingDemo.id) : undefined,
    note: String(o.notes ?? o.requirements ?? ""),
    createdAt: formatShortDate(o.created_at ?? o.stage_changed_at),
    stageChangedByName,
    stageChangedAt: o.stage_changed_at ? formatShortDate(o.stage_changed_at) : undefined,
    initialPrice,
    history,
    demoDate,
    dealValue: agreedPrice > 0 ? `EGP ${agreedPrice.toLocaleString()}` : undefined,
    expectedDate: o.expected_purchase_date
      ? `Expected ${formatShortDate(o.expected_purchase_date)}`
      : undefined,
    quotationCode: o.quotation_no
      ? String(o.quotation_no)
      : latestQuote?.number
        ? String(latestQuote.number)
        : undefined,
    invoiceCode: saleObj?.id ? `INV-${saleObj.id}` : undefined,
    purchaseDate: saleObj?.sale_date ? formatShortDate(saleObj.sale_date) : undefined,
    totalAmount: agreedPrice > 0 ? `EGP ${agreedPrice.toLocaleString()}` : undefined,
    purchaseStatus: stage === "purchase" ? ("Won" as const) : undefined,
    paymentStatus:
      String(o.payment_status ?? saleObj?.status ?? "").toLowerCase() === "paid" ||
      String(saleObj?.status ?? "").toLowerCase() === "fully_paid"
        ? ("Paid" as const)
        : ("Partial" as const),
    failStatus: stage === "fails" ? ("Lost" as const) : undefined,
    failStageFrom: o.previous_stage_label
      ? String(o.previous_stage_label)
      : o.lost_reason_label
        ? String(o.lost_reason_label)
        : undefined,
  };
}

export function mapEngineerFromApi(u: Record<string, unknown>, idx = 0) {
  const name = String(u.name ?? "");
  const rawStatus = String(u.status ?? "").toLowerCase();
  const status: "Active" | "Inactive" | "Pending" =
    rawStatus === "disabled" || rawStatus === "inactive" || u.is_active === false
      ? "Inactive"
      : rawStatus === "on_leave" || rawStatus === "pending"
        ? "Pending"
        : "Active";

  const permsObj = asObj(u.permissions);
  const rawModules = asObj(permsObj?.modules);
  const modules: Record<string, "view_only" | "view_and_edit"> = {};
  if (rawModules) {
    Object.entries(rawModules).forEach(([k, v]) => {
      modules[k] = v === "view_only" ? "view_only" : "view_and_edit";
    });
  }

  return {
    id: String(u.id ?? ""),
    name,
    initials: makeInitials(name, "EN"),
    avatarBg: AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
    region: extractName(u.region, ""),
    email: String(u.email ?? ""),
    phone: String(u.phone ?? ""),
    jobTitle: String(u.job_title ?? u.role_label ?? "Field Engineer"),
    status,
    performance: (String(u.performance ?? "Top performance") as
      | "Top performance"
      | "Average"
      | "Under review"),
    notes: String(u.notes ?? ""),
    registeredDate: formatShortDate(u.created_at),
    lastActive: formatShortDate(u.last_active_at),
    permissions: {
      modules,
      can_mark_installments_paid: Boolean(permsObj?.can_mark_installments_paid),
    },
  };
}

// ===================== OPENAPI REQUEST RESOLVERS =====================

const stripBidiIsolates = (s: string): string => s.replace(/[\u2066-\u2069]/g, "");

export function getCenterDisplayLabel(c: Record<string, unknown>): string {
  const display = String(c.display_name ?? c.label ?? "").trim();
  if (display) return display;
  const name = String(c.name ?? c.name_en ?? c.name_ar ?? "").trim();
  const gov = c.governorate_name ? String(c.governorate_name) : extractName(c.governorate, "");
  return gov ? `\u2068${name}\u2069 — \u2068${gov}\u2069` : name;
}

export function resolveLookupId(
  items: Array<Record<string, unknown>> | undefined | null,
  labelOrName: string | undefined | null,
  fallbackId = 1
): number {
  if (!Array.isArray(items) || items.length === 0) return fallbackId;
  const needle = stripBidiIsolates(labelOrName ?? "").trim().toLowerCase();
  const baseNeedle = needle.split(" — ")[0].trim();
  if (needle) {
    const exact = items.find((it) => {
      const en = stripBidiIsolates(String(it.name_en ?? it.name ?? "")).trim().toLowerCase();
      const ar = stripBidiIsolates(String(it.name_ar ?? "")).trim().toLowerCase();
      const disp = stripBidiIsolates(String(it.display_name ?? it.label ?? "")).trim().toLowerCase();
      return (
        disp === needle ||
        en === needle ||
        ar === needle ||
        (baseNeedle.length > 0 && (en === baseNeedle || ar === baseNeedle))
      );
    });
    if (exact && exact.id !== undefined) return Number(exact.id);

    const partial = items.find((it) => {
      const en = stripBidiIsolates(String(it.name_en ?? it.name ?? it.label ?? "")).trim().toLowerCase();
      const ar = stripBidiIsolates(String(it.name_ar ?? "")).trim().toLowerCase();
      const disp = stripBidiIsolates(String(it.display_name ?? it.label ?? "")).trim().toLowerCase();
      return (
        (disp && (disp.includes(needle) || needle.includes(disp))) ||
        (en && (en.includes(needle) || needle.includes(en))) ||
        (baseNeedle.length > 0 && en && (en.includes(baseNeedle) || baseNeedle.includes(en))) ||
        (ar && (ar.includes(needle) || needle.includes(ar)))
      );
    });
    if (partial && partial.id !== undefined) return Number(partial.id);
  }
  return Number(items[0]?.id ?? fallbackId);
}

export function mapTaskPriorityToApi(
  priority?: string
): "low" | "normal" | "high" | "urgent" {
  const p = (priority ?? "normal").toLowerCase();
  if (p === "low" || p === "normal" || p === "high" || p === "urgent") return p;
  if (p === "medium") return "normal";
  return "normal";
}

export function mapCenterTypeToApi(
  type?: string
): "private_eye_center" | "private_hospital" | "government_hospital" | "clinic" {
  const t = (type ?? "").toLowerCase();
  if (t.includes("private hospital")) return "private_hospital";
  if (t.includes("government") || t.includes("public") || t.includes("academic")) {
    return "government_hospital";
  }
  if (t.includes("clinic")) return "clinic";
  return "private_eye_center";
}

export function mapProductStatusToApi(
  status?: string
): "available" | "demo_unit" | "archived" {
  const s = (status ?? "").toLowerCase();
  if (s.includes("demo")) return "demo_unit";
  if (s.includes("archiv")) return "archived";
  return "available";
}

export function mapVisitTypeToApi(
  visitType?: string
): "first_time" | "follow_up" | "check_device" | "collection" | "delivery" | "demo" {
  const v = (visitType ?? "").toLowerCase();
  if (v === "delivery" || v.includes("deliv") || v.includes("تسليم")) return "delivery";
  if (v === "follow_up" || v.includes("follow")) return "follow_up";
  if (v === "check_device" || v.includes("check")) return "check_device";
  if (v === "collection" || v.includes("collect")) return "collection";
  if (v === "demo" || v === "presentation" || v.includes("present") || v.includes("demo")) return "demo";
  return "first_time";
}

export function mapDemoStatusToApi(
  status?: string
): "scheduled" | "completed" | "cancelled" | "postponed" {
  const s = (status ?? "").toLowerCase();
  if (s === "completed" || s === "cancelled" || s === "postponed") return s;
  return "scheduled";
}

export function mapSaleTypeToApi(
  type?: string
): "device_sale" | "consumables" | "maintenance" {
  const t = (type ?? "").toLowerCase();
  if (t.includes("consum")) return "consumables";
  if (t.includes("maint")) return "maintenance";
  return "device_sale";
}

export function mapPaymentChannelToApi(
  channel?: string
): "cash" | "bank_transfer" | "instapay" | "vodafone_cash" | "card" | "other" {
  const c = (channel ?? "").toLowerCase();
  if (c.includes("cash") && c.includes("vodafone")) return "vodafone_cash";
  if (c.includes("cash")) return "cash";
  if (c.includes("insta")) return "instapay";
  if (c.includes("card")) return "card";
  if (c.includes("bank") || c.includes("transfer")) return "bank_transfer";
  return "other";
}

export function mapLostReasonToApi(
  reason?: string
):
  | "price_too_high"
  | "purchased_from_competitor"
  | "no_longer_interested"
  | "budget_not_available"
  | "product_not_suitable"
  | "postponed"
  | "other" {
  const r = (reason ?? "").toLowerCase();
  if (r.includes("price") || r.includes("expensive")) return "price_too_high";
  if (r.includes("competitor")) return "purchased_from_competitor";
  if (r.includes("interest")) return "no_longer_interested";
  if (r.includes("budget")) return "budget_not_available";
  if (r.includes("suitable") || r.includes("fit")) return "product_not_suitable";
  if (r.includes("postpone") || r.includes("later")) return "postponed";
  return "other";
}
