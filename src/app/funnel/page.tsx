"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import styles from "./funnel.module.css";
import {
  ApiRequestError,
  BackendOpportunityStage,
  centersService,
  defaultAllowedTransitionsForStage,
  doctorsService,
  emitToast,
  extractEnumOptions,
  extractLookupNames,
  formatShortDate,
  funnelService,
  type FunnelProductLostReason,
  mapFunnelProductFromApi,
  mapFunnelProductLostReason,
  mapLeadFromApi,
  mapLostReasonToApi,
  mapOpportunityFromApi,
  mapTaskPriorityToApi,
  opportunitiesService,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import type { OpportunityTabCounts } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { canEditModule } from "@/lib/permissions";
import { getProductDemoAvailability } from "@/lib/demoAvailability";
import { useVoice } from "@/context/VoiceContext";
import VoiceRecorderButton from "./../_Components/VoiceRecorderButton/VoiceRecorderButton";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faFilter,
  faLocationDot,
  faMagnifyingGlass,
  faPhone,
  faPen,
  faUser,
  faClock,
  faUserGroup,
  faTableCellsLarge,
  faList,
  faXmark,
  faCheck,
  faArrowRight,
  faArrowTrendUp,
  faCube,
  faFileLines,
  faRightLeft,
  faRotateLeft,
  faTrashCan,
  faVideo,
  faCalendarCheck,
  faMoneyBill,
} from "@fortawesome/free-solid-svg-icons";

// --- TYPES ---
export type LeadType =
  | "Doctor"
  | "Private Hospital"
  | "Private Eye Center"
  | "Public / Academic"
  | "Public / Ministry"
  | "Private Clinic";

export interface HistoryItem {
  date: string;
  action: string;
  desc: string;
  userName?: string;
}

export interface LeadItem {
  id: string;
  leadType?: "center" | "doctor";
  rawLeadId?: number;
  name: string;
  initials: string;
 
  type: LeadType;
  funnelCount: number;
  location: string;
  phone: string;
  notes?: string;
  doctorsText?: string;
  assignedEngineer: string;
  lastStageChangedByName?: string;
  lastActivity: string;
  history?: HistoryItem[];
}

export type OpportunityUiStage =
  | "interest"
  | "consideration"
  | "intent"
  | "purchase"
  | "fails";

export interface OpportunityItem {
  id: string;
  oppCode: string;
  leadId: string;
  customerName: string;
  initials: string;
 
  phone: string;
  product: string;
  assignedEngineer: string;
  followUpDate: string;
  stage: OpportunityUiStage;
  backendStage: BackendOpportunityStage;
  stageLabel?: string;
  allowedTransitions: BackendOpportunityStage[];
  canDelete?: boolean;
  hasPendingDemoOutcome?: boolean;
  pendingDemoId?: number;
  note: string;
  createdAt: string;
  stageChangedByName?: string;
  stageChangedAt?: string;
  initialPrice?: number;
  history?: HistoryItem[];
  demoDate?: string;
  contactPerson?: string;
  avatarBg?: string;
  dealValue?: string;
  expectedDate?: string;
  quotationCode?: string;
  // Purchase stage fields
  invoiceCode?: string;
  purchaseDate?: string;
  totalAmount?: string;
  purchaseStatus?: "Won";
  paymentStatus?: "Paid" | "Partial";
  // Fails stage fields
  failStageFrom?: string;
  failStatus?: "Lost";
}

export type FunnelStage =
  | "lead"
  | "interest"
  | "consideration"
  | "intent"
  | "purchase"
  | "fails"
  | "products";

export interface FunnelProductItem {
  id: string;
  name: string;
  brandModel: string;
  catalogPrice: number;
  acronym: string;
  bannerColor: string;
  specializations: string[];
  inInterestCount: number;
  demoCount: number;
  intentCount: number;
  lostCount: number;
  purchasedCount: number;
  lastStageChangedByName?: string;
  lostReasons?: FunnelProductLostReason[];
}

function matchesOpportunityQuery(opp: OpportunityItem, q: string): boolean {
  if (!q) return true;
  const haystacks = [
    opp.customerName,
    opp.phone,
    opp.product,
    opp.assignedEngineer,
    opp.oppCode,
    opp.note,
    opp.contactPerson,
    opp.quotationCode,
    opp.invoiceCode,
    opp.stageChangedByName,
  ];
  return haystacks.some((val) => (val ? val.toLowerCase().includes(q) : false));
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function stageToApiTab(
  stage: FunnelStage
): "interest" | "consideration" | "intent" | "purchase" | "lost" | null {
  switch (stage) {
    case "interest":
      return "interest";
    case "consideration":
      return "consideration";
    case "intent":
      return "intent";
    case "purchase":
      return "purchase";
    case "fails":
      return "lost";
    default:
      return null;
  }
}

const STAGE_OPTION_META: Record<
  BackendOpportunityStage,
  { title: string; desc: string }
> = {
  interest: {
    title: "Interest",
    desc: "Return opportunity to early interest stage with a note",
  },
  consideration: {
    title: "Consideration",
    desc: "Customer is evaluating product specifications and clinical fit",
  },
  demo: {
    title: "Demo",
    desc: "Schedule a live demonstration with an assigned engineer",
  },
  intent: {
    title: "Intent (Negotiation)",
    desc: "Move to commercial negotiation, pricing, and quotation",
  },
  purchased: {
    title: "Purchase",
    desc: "Won deal — create sales invoice and finalize purchase",
  },
  lost: {
    title: "Fail",
    desc: "Closed lost — record the lost reason",
  },
};

interface SalesFunnelPageProps {
  initialStage?: FunnelStage;
}

export default function SalesFunnelPage({
  initialStage = "lead",
}: SalesFunnelPageProps) {
  const router = useRouter();
  const { lookups, user, refreshLookups } = useAuth();
  const canEditFunnel = canEditModule(user, "funnel");
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [leadsTotal, setLeadsTotal] = useState<number>(0);
  const [funnelProducts, setFunnelProducts] = useState<FunnelProductItem[]>([]);
  const [activeStage, setActiveStage] = useState<FunnelStage>(initialStage);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [tabCounts, setTabCounts] = useState<OpportunityTabCounts | null>(null);

  const PRODUCT_OPTIONS = useMemo(
    () => extractLookupNames(lookups?.products),
    [lookups?.products]
  );

  const LOST_REASON_OPTIONS = useMemo(() => {
    const opts = extractEnumOptions(lookups?.enums?.lost_reasons);
    return opts.length > 0
      ? opts
      : [
          { value: "price_too_high", label: "Price / Budget constraint" },
          { value: "purchased_from_competitor", label: "Chose competitor" },
          { value: "postponed", label: "Project postponed / cancelled" },
          { value: "product_not_suitable", label: "Product not suitable" },
          { value: "no_longer_interested", label: "No longer interested" },
          { value: "budget_not_available", label: "Budget not available" },
          { value: "other", label: "Other" },
        ];
  }, [lookups?.enums?.lost_reasons]);

  // Opportunities stored per UI tab (fetched via GET /api/v1/opportunities?filter[tab]=...)
  const [tabOpportunities, setTabOpportunities] = useState<
    Record<OpportunityUiStage, OpportunityItem[]>
  >({
    interest: [],
    consideration: [],
    intent: [],
    purchase: [],
    fails: [],
  });

  const updateOpportunityAcrossTabs = useCallback(
    (oppId: string, updater: (o: OpportunityItem) => OpportunityItem) => {
      setTabOpportunities((prev) => ({
        interest: prev.interest.map((o) => (o.id === oppId ? updater(o) : o)),
        consideration: prev.consideration.map((o) =>
          o.id === oppId ? updater(o) : o
        ),
        intent: prev.intent.map((o) => (o.id === oppId ? updater(o) : o)),
        purchase: prev.purchase.map((o) => (o.id === oppId ? updater(o) : o)),
        fails: prev.fails.map((o) => (o.id === oppId ? updater(o) : o)),
      }));
    },
    []
  );

  const fetchTabOpportunities = useCallback(
    async (uiStage: OpportunityUiStage) => {
      const apiTab = stageToApiTab(uiStage) ?? "interest";
      const oppRes = await opportunitiesService.list({
        filters: { tab: apiTab },
        per_page: 100,
      });
      const oppRows = Array.isArray(oppRes.data) ? oppRes.data : [];
      const mapped = oppRows.map((o, idx) =>
        mapOpportunityFromApi(o as Record<string, unknown>, idx)
      );
      setTabOpportunities((prev) => ({
        ...prev,
        [uiStage]: mapped,
      }));
      if (oppRes.tab_counts) {
        setTabCounts(oppRes.tab_counts);
      }
      return mapped;
    },
    []
  );

  const refreshFunnelData = useCallback(
    async (stagesToRefresh?: OpportunityUiStage[]) => {
      const currentUiStage: OpportunityUiStage =
        activeStage === "interest" ||
        activeStage === "consideration" ||
        activeStage === "intent" ||
        activeStage === "purchase" ||
        activeStage === "fails"
          ? activeStage
          : "interest";
      const uniqueStages = Array.from(
        new Set<OpportunityUiStage>(
          stagesToRefresh && stagesToRefresh.length > 0
            ? [currentUiStage, ...stagesToRefresh]
            : [currentUiStage]
        )
      );

      await Promise.all([
        ...uniqueStages.map((st) => fetchTabOpportunities(st).catch(() => [])),
        funnelService
          .leads({ per_page: 50 })
          .then((leadsRes) => {
            const leadRows = Array.isArray(leadsRes.data) ? leadsRes.data : [];
            setLeads(
              leadRows.map((l) => mapLeadFromApi(l as Record<string, unknown>))
            );
            setLeadsTotal(
              typeof leadsRes.meta?.total === "number"
                ? leadsRes.meta.total
                : leadRows.length
            );
          })
          .catch(() => {}),
        funnelService
          .products()
          .then((prodRes) => {
            const prodRows = Array.isArray(prodRes.data) ? prodRes.data : [];
            setFunnelProducts(
              prodRows.map((p, idx) =>
                mapFunnelProductFromApi(p as Record<string, unknown>, idx)
              )
            );
          })
          .catch(() => {}),
      ]);
    },
    [activeStage, fetchTabOpportunities]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      funnelService.leads({ per_page: 50 }),
      funnelService.products().catch(() => ({ data: [] })),
    ])
      .then(([leadsRes, prodRes]) => {
        if (!active) return;
        const leadRows = Array.isArray(leadsRes.data) ? leadsRes.data : [];
        setLeads(leadRows.map((l) => mapLeadFromApi(l as Record<string, unknown>)));
        setLeadsTotal(
          typeof leadsRes.meta?.total === "number"
            ? leadsRes.meta.total
            : leadRows.length
        );
        const prodRows = Array.isArray(prodRes.data) ? prodRes.data : [];
        if (prodRows.length > 0) {
          setFunnelProducts(
            prodRows.map((p, idx) =>
              mapFunnelProductFromApi(p as Record<string, unknown>, idx)
            )
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load sales funnel data."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const targetTab: OpportunityUiStage =
      activeStage === "interest" ||
      activeStage === "consideration" ||
      activeStage === "intent" ||
      activeStage === "purchase" ||
      activeStage === "fails"
        ? activeStage
        : "interest";
    const apiTab = stageToApiTab(targetTab) ?? "interest";

    opportunitiesService
      .list({ filters: { tab: apiTab }, per_page: 100 })
      .then((oppRes) => {
        if (!active) return;
        const oppRows = Array.isArray(oppRes.data) ? oppRes.data : [];
        const mapped = oppRows.map((o, idx) =>
          mapOpportunityFromApi(o as Record<string, unknown>, idx)
        );
        setTabOpportunities((prev) => ({
          ...prev,
          [targetTab]: mapped,
        }));
        if (oppRes.tab_counts) {
          setTabCounts(oppRes.tab_counts);
        }
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError
            ? err.message
            : "Failed to load opportunities."
        );
      });

    return () => {
      active = false;
    };
  }, [activeStage]);

  useEffect(() => {
    return resumePendingForTargetType(
      "opportunity",
      (targetId) => {
        updateOpportunityAcrossTabs(targetId, (o) =>
          !o.note ? { ...o, note: "Transcribing voice note..." } : o
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await opportunitiesService.get(targetId);
          const freshText =
            String(latest.data?.notes ?? latest.data?.lost_notes ?? "").trim() ||
            transcript;
          updateOpportunityAcrossTabs(targetId, (o) => ({
            ...o,
            note: freshText,
          }));
        } catch {
          updateOpportunityAcrossTabs(targetId, (o) => ({
            ...o,
            note: transcript,
          }));
        }
      }
    );
  }, [resumePendingForTargetType, updateOpportunityAcrossTabs]);

  // Stage Lists & Live Badge Counts
  const leadCount = leadsTotal || leads.length;
  const interestOpportunities = tabOpportunities.interest;
  const interestCount = tabCounts?.interest ?? interestOpportunities.length;
  const considerationOpportunities = tabOpportunities.consideration;
  const considerationCount =
    tabCounts?.consideration ?? considerationOpportunities.length;
  const intentOpportunities = tabOpportunities.intent;
  const intentCount = tabCounts?.intent ?? intentOpportunities.length;
  const purchaseOpportunities = tabOpportunities.purchase;
  const purchaseCount = tabCounts?.purchase ?? purchaseOpportunities.length;
  const failsOpportunities = tabOpportunities.fails;
  const failsCount = tabCounts?.lost ?? failsOpportunities.length;
  const productsCount = funnelProducts.length;

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredLeads = useMemo(() => {
    if (!normalizedQuery) return leads;
    return leads.filter((lead) =>
      [
        lead.name,
        lead.type,
        lead.location,
        lead.phone,
        lead.assignedEngineer,
        lead.notes,
        lead.doctorsText,
        lead.lastStageChangedByName,
      ].some((val) => (val ? val.toLowerCase().includes(normalizedQuery) : false))
    );
  }, [leads, normalizedQuery]);

  const filteredInterestOpportunities = useMemo(
    () =>
      normalizedQuery
        ? interestOpportunities.filter((o) => matchesOpportunityQuery(o, normalizedQuery))
        : interestOpportunities,
    [interestOpportunities, normalizedQuery]
  );

  const filteredConsiderationOpportunities = useMemo(
    () =>
      normalizedQuery
        ? considerationOpportunities.filter((o) =>
            matchesOpportunityQuery(o, normalizedQuery)
          )
        : considerationOpportunities,
    [considerationOpportunities, normalizedQuery]
  );

  const filteredIntentOpportunities = useMemo(
    () =>
      normalizedQuery
        ? intentOpportunities.filter((o) => matchesOpportunityQuery(o, normalizedQuery))
        : intentOpportunities,
    [intentOpportunities, normalizedQuery]
  );

  const filteredPurchaseOpportunities = useMemo(
    () =>
      normalizedQuery
        ? purchaseOpportunities.filter((o) => matchesOpportunityQuery(o, normalizedQuery))
        : purchaseOpportunities,
    [purchaseOpportunities, normalizedQuery]
  );

  const filteredFailsOpportunities = useMemo(
    () =>
      normalizedQuery
        ? failsOpportunities.filter((o) => matchesOpportunityQuery(o, normalizedQuery))
        : failsOpportunities,
    [failsOpportunities, normalizedQuery]
  );

  const filteredFunnelProducts = useMemo(() => {
    if (!normalizedQuery) return funnelProducts;
    return funnelProducts.filter((prod) =>
      [
        prod.name,
        prod.brandModel,
        prod.acronym,
        prod.specializations.join(" "),
        prod.lastStageChangedByName,
      ].some((val) => (val ? val.toLowerCase().includes(normalizedQuery) : false))
    );
  }, [funnelProducts, normalizedQuery]);

  const searchPlaceholder =
    activeStage === "lead"
      ? "Search leads by name, phone, location, engineer..."
      : activeStage === "products"
        ? "Search products by name, brand, specialization..."
        : "Search customer, product, engineer, phone, code...";

  const activeMatchCount =
    activeStage === "lead"
      ? filteredLeads.length
      : activeStage === "interest"
        ? filteredInterestOpportunities.length
        : activeStage === "consideration"
          ? filteredConsiderationOpportunities.length
          : activeStage === "intent"
            ? filteredIntentOpportunities.length
            : activeStage === "purchase"
              ? filteredPurchaseOpportunities.length
              : activeStage === "fails"
                ? filteredFailsOpportunities.length
                : filteredFunnelProducts.length;

  // Modals for Leads
  const [viewingLead, setViewingLead] = useState<LeadItem | null>(null);
  const [historyLead, setHistoryLead] = useState<LeadItem | null>(null);
  const [editingLead, setEditingLead] = useState<LeadItem | null>(null);

  // Add Interest Modal (Image 1)
  const [interestTargetLead, setInterestTargetLead] = useState<LeadItem | null>(
    null
  );
  const [selectedProduct, setSelectedProduct] = useState("");
  const [initialPrice, setInitialPrice] = useState("");
  const [assignedEngineer, setAssignedEngineer] = useState("");
  const [customerContext, setCustomerContext] = useState("");

  // Modals for Interest Opportunities
  const [activeOppNote, setActiveOppNote] = useState<OpportunityItem | null>(null);

  // Schedule Demo Modal (media_1795976069915_e39642d1.png)
  const [schedulingDemoOpp, setSchedulingDemoOpp] =
    useState<OpportunityItem | null>(null);
  const [demoStartDate, setDemoStartDate] = useState(() => getTodayIso());
  const [demoStartTime, setDemoStartTime] = useState("");
  const [demoEndDate, setDemoEndDate] = useState("");
  const [demoDemonstratedBy, setDemoDemonstratedBy] = useState("");
  const [demoLocation, setDemoLocation] = useState("");
  const [demoPriority, setDemoPriority] = useState("Medium");
  const [demoNotes, setDemoNotes] = useState("");
  const [demoStartDateError, setDemoStartDateError] = useState<string | null>(null);
  const [demoEndDateError, setDemoEndDateError] = useState<string | null>(null);

  const schedulingDemoProdAvail = useMemo(() => {
    if (!schedulingDemoOpp) {
      return { hasActiveDemo: false, activeStatus: null, nextAvailableDate: null };
    }
    const matchedId = resolveLookupId(
      lookups?.products as Array<Record<string, unknown>> | undefined,
      schedulingDemoOpp.product,
      0
    );
    return getProductDemoAvailability(
      matchedId,
      lookups as Record<string, unknown> | null
    );
  }, [schedulingDemoOpp, lookups]);

  // Change Stage Modal
  const [changeStageOpp, setChangeStageOpp] = useState<OpportunityItem | null>(
    null
  );
  const [selectedStageOption, setSelectedStageOption] =
    useState<BackendOpportunityStage>("demo");
  const [changeStageLostReason, setChangeStageLostReason] = useState("");
  const [changeStageLostDate, setChangeStageLostDate] = useState(() => getTodayIso());
  const [changeStageLostNotes, setChangeStageLostNotes] = useState("");

  // Confirm Stage Change with Note Modal (for interest / consideration / intent)
  const [stageTransitionModal, setStageTransitionModal] = useState<{
    opp: OpportunityItem;
    toStage: "interest" | "consideration" | "intent";
  } | null>(null);
  const [stageTransitionNote, setStageTransitionNote] = useState("");

  // Edit Opportunity Modal (Fixed Edit Button)
  const [editingOpp, setEditingOpp] = useState<OpportunityItem | null>(null);
  const [editOppProduct, setEditOppProduct] = useState("");
  const [editOppEngineer, setEditOppEngineer] = useState("");
  const [editOppPhone, setEditOppPhone] = useState("");
  const [editOppFollowUp, setEditOppFollowUp] = useState("");
  const [editOppNote, setEditOppNote] = useState("");

  // Lead Edit form states
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editNotes, setEditNotes] = useState("");

  // Demo Outcome Modal
  const [recordOutcomeOpp, setRecordOutcomeOpp] =
    useState<OpportunityItem | null>(null);
  const [selectedOutcome, setSelectedOutcome] = useState<
    "ready" | "not" | "more"
  >("ready");
  const [customerFeedback, setCustomerFeedback] = useState("");
  // Additional fields for "Not interested" ("not")
  const [outcomeLostReason, setOutcomeLostReason] = useState("");
  const [outcomeLostDate, setOutcomeLostDate] = useState(() => getTodayIso());
  const [outcomeLostNotes, setOutcomeLostNotes] = useState("");
  // Additional fields for "Needs more time" ("more")
  const [outcomeNextFollowUpDate, setOutcomeNextFollowUpDate] = useState("");
  const [outcomeKeepIn, setOutcomeKeepIn] = useState<"demo" | "interest">("demo");

  // View Invoice Modal (Purchase Stage)
  const [viewingInvoiceOpp, setViewingInvoiceOpp] =
    useState<OpportunityItem | null>(null);
  const [viewingProductLost, setViewingProductLost] = useState<{
    product: FunnelProductItem;
    items: FunnelProductLostReason[];
    loading: boolean;
  } | null>(null);

  const handleOpenProductLostReasons = async (prod: FunnelProductItem) => {
    const initial = prod.lostReasons ?? [];
    setViewingProductLost({ product: prod, items: initial, loading: true });
    try {
      const res = await funnelService.productLost(prod.id);
      const rows = Array.isArray(res.data) ? res.data : [];
      const mapped = rows.map((r) =>
        mapFunnelProductLostReason(r as Record<string, unknown>)
      );
      setViewingProductLost((cur) =>
        cur && cur.product.id === prod.id
          ? { product: prod, items: mapped, loading: false }
          : cur
      );
    } catch {
      setViewingProductLost((cur) =>
        cur && cur.product.id === prod.id ? { ...cur, loading: false } : cur
      );
    }
  };

  // Open Lead History (fetched from backend API)
  const handleOpenLeadHistory = async (lead: LeadItem) => {
    setHistoryLead(lead);
    const isDoctor = lead.id.startsWith("doctor-") || lead.type === "Doctor";
    const numericId = Number(lead.id.replace(/^(doctor|center|lead)-/, ""));
    if (!numericId) return;
    try {
      const res = await funnelService.leadHistory(isDoctor ? "doctor" : "center", numericId);
      const dataObj = (res.data ?? {}) as unknown as Record<string, unknown>;
      const timeline = Array.isArray(dataObj.timeline)
        ? (dataObj.timeline as Array<Record<string, unknown>>)
        : [];
      const mappedHistory: HistoryItem[] = timeline.map((ev) => {
        const uObj = ev.user && typeof ev.user === "object"
          ? (ev.user as Record<string, unknown>)
          : null;
        const fromStage = ev.from_stage ? String(ev.from_stage) : undefined;
        const toStage = ev.to_stage ? String(ev.to_stage) : undefined;
        return {
          date: formatShortDate(ev.created_at),
          action:
            fromStage && toStage
              ? `${fromStage} → ${toStage}`
              : String(ev.type_label ?? ev.type ?? "Activity"),
          desc: String(ev.body ?? ""),
          userName: uObj?.name ? String(uObj.name) : undefined,
        };
      });
      setHistoryLead((prev) =>
        prev && prev.id === lead.id ? { ...prev, history: mappedHistory } : prev
      );
    } catch {
      // Non-fatal
    }
  };

  // Open Lead Edit
  const handleOpenEdit = (lead: LeadItem) => {
    setEditingLead(lead);
    setEditName(lead.name);
    setEditLocation(lead.location);
    setEditPhone(lead.phone);
    setEditNotes(lead.notes || "");
  };

  // Save Lead Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLead) return;
    const isDoctor = editingLead.id.startsWith("doctor-") || editingLead.type === "Doctor";
    const numericId = editingLead.id.replace(/^(doctor|center|lead)-/, "");

    try {
      if (isDoctor) {
        const existing = await doctorsService.get(numericId);
        const rec = (existing.data ?? {}) as Record<string, unknown>;
        await doctorsService.update(numericId, {
          name: editName,
          doctor_specialization_id: Number(rec.doctor_specialization_id ?? 1),
          phone: editPhone || null,
          notes: editNotes || null,
        });
      } else {
        const existing = await centersService.get(numericId);
        const rec = (existing.data ?? {}) as Record<string, unknown>;
        await centersService.update(numericId, {
          name: editName,
          type: String(rec.type ?? "private_eye_center"),
          governorate_id: Number(rec.governorate_id ?? 1),
          address: editLocation || null,
          phone: editPhone || null,
          notes: editNotes || null,
        });
      }
      setLeads((prev) =>
        prev.map((l) =>
          l.id === editingLead.id
            ? {
                ...l,
                name: editName,
                location: editLocation,
                phone: editPhone,
                notes: editNotes,
              }
            : l
        )
      );
      setEditingLead(null);
      emitToast("success", "Lead updated.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update lead."
      );
    }
  };

  // Open "Add Interest" Modal (Image 1)
  const handleOpenInterestModal = (lead: LeadItem) => {
    setInterestTargetLead(lead);
    setSelectedProduct("");
    setInitialPrice("");
    setAssignedEngineer(user?.name || "");
    setCustomerContext("");
  };

  const handleSelectInterestProduct = (productName: string) => {
    setSelectedProduct(productName);
    if (!productName) {
      setInitialPrice("");
      return;
    }
    const fromLookup = (
      (lookups?.products as Array<Record<string, unknown>> | undefined) ?? []
    ).find((p) => String(p.name ?? "") === productName);
    const fromFunnel = funnelProducts.find((p) => p.name === productName);
    const catalogPrice =
      fromLookup?.catalog_price !== undefined
        ? Number(fromLookup.catalog_price)
        : fromFunnel?.catalogPrice ?? 0;
    setInitialPrice(String(isNaN(catalogPrice) ? 0 : catalogPrice));
  };

  // Confirm & Create Opportunity in Interest Stage
  const handleConfirmInterest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interestTargetLead) return;

    if (!selectedProduct) {
      alert("Please select a product.");
      return;
    }

    const parsedInitialPrice = Number(initialPrice);
    if (initialPrice.trim() === "" || isNaN(parsedInitialPrice) || parsedInitialPrice < 0) {
      alert("Please enter a valid initial price (EGP).");
      return;
    }

    const existingContext = customerContext.trim();
    let savedId = "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "opportunities.interest_notes",
        async (transcript, tid) => {
          if (!savedId) return;
          const merged = existingContext ? `${existingContext} ${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: savedId,
            transcript: merged,
            transcriptionId: tid,
            fetchRecord: (id) => opportunitiesService.get(id),
            extractText: (data) => String(data.notes ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              opportunitiesService.update(id, {
                notes: finalText,
                ...(voiceId
                  ? { voice_transcription_id: voiceId, voice_transcription_field: "notes" }
                  : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              updateOpportunityAcrossTabs(id, (o) => ({ ...o, note: finalText }));
            },
          });
        },
        { targetType: "opportunity", targetField: "notes" }
      );

    if (!existingContext && !hasPendingVoice) {
      alert("Please describe what happened with the customer.");
      return;
    }

    const initialDisplayNote =
      existingContext || (hasPendingVoice ? "Transcribing voice note..." : "");

    const cleanEngineer = assignedEngineer.replace(" (you)", "");
    const isDoctorLead =
      interestTargetLead.leadType === "doctor" ||
      interestTargetLead.id.startsWith("doctor-") ||
      interestTargetLead.type === "Doctor";
    const numericLeadId =
      interestTargetLead.rawLeadId ||
      Number(interestTargetLead.id.replace(/^(doctor|center|lead)-/, "")) ||
      1;
    const productId = resolveLookupId(
      lookups?.products as Array<Record<string, unknown>> | undefined,
      selectedProduct,
      1
    );

    try {
      const res = await opportunitiesService.create({
        lead_type: isDoctorLead ? "doctor" : "center",
        lead_id: numericLeadId,
        product_id: productId,
        initial_price: parsedInitialPrice,
        notes: existingContext || null,
        ...(transcriptionId
          ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
          : {}),
      });

      savedId = String(res.data?.id ?? "");
      resolveTargetId(savedId);
      const newOpportunity: OpportunityItem = res.data
        ? mapOpportunityFromApi(res.data as Record<string, unknown>)
        : {
            id: savedId,
            oppCode: `OPP-${savedId}`,
            leadId: interestTargetLead.id,
            customerName: interestTargetLead.name,
            initials: interestTargetLead.initials,
            phone: interestTargetLead.phone,
            product: selectedProduct,
            assignedEngineer: cleanEngineer,
            followUpDate: "—",
            stage: "interest",
            backendStage: "interest",
            allowedTransitions: defaultAllowedTransitionsForStage("interest"),
            initialPrice: parsedInitialPrice,
            stageChangedByName: user?.name || cleanEngineer || undefined,
            note: initialDisplayNote,
            createdAt: new Date().toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
          };

      const historyEntry: HistoryItem = {
        date: newOpportunity.createdAt,
        action: "Lead → Interest",
        desc: `Created opportunity for ${selectedProduct}. ${initialDisplayNote}`,
      };

      setLeads((prev) =>
        prev.map((l) =>
          l.id === interestTargetLead.id
            ? {
                ...l,
                funnelCount: (l.funnelCount || 0) + 1,
                history: [historyEntry, ...(l.history || [])],
              }
            : l
        )
      );

      setTabOpportunities((prev) => ({
        ...prev,
        interest: [newOpportunity, ...prev.interest],
      }));
      setInterestTargetLead(null);
      setActiveStage("interest");
      void refreshFunnelData(["interest"]);
      emitToast("success", "Opportunity created.");
    } catch (err) {
      savedId = "";
      rejectTarget();
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to create opportunity."
      );
    }
  };

  // Open Opportunity History Modal
  const handleOpenOppHistory = (opp: OpportunityItem) => {
    if (opp.history && opp.history.length > 0) {
      setHistoryLead({
        id: opp.id,
        name: `${opp.customerName} (${opp.oppCode})`,
        initials: opp.initials,
        type: "Doctor",
        funnelCount: 1,
        location: "",
        phone: opp.phone,
        assignedEngineer: opp.assignedEngineer,
        lastActivity: opp.createdAt,
        history: opp.history,
      });
      return;
    }
    const parentLead = leads.find((l) => l.id === opp.leadId);
    if (parentLead) {
      void handleOpenLeadHistory(parentLead);
    } else {
      setHistoryLead({
        id: opp.id,
        name: opp.customerName,
        initials: opp.initials,
        type: "Doctor",
        funnelCount: 1,
        location: "",
        phone: opp.phone,
        assignedEngineer: opp.assignedEngineer,
        lastActivity: opp.createdAt,
        history: [
          {
            date: opp.createdAt,
            action: "Lead → Interest",
            desc: opp.note,
            userName: opp.stageChangedByName || opp.assignedEngineer || undefined,
          },
        ],
      });
    }
  };

  // Compute strict allowed transitions per Section 5.3
  const getStageChangeOptions = (opp: OpportunityItem): BackendOpportunityStage[] => {
    if (opp.backendStage === "interest") {
      return ["demo", "intent", "lost"];
    }
    if (opp.backendStage === "demo") {
      return ["interest", "intent", "lost"];
    }
    return opp.allowedTransitions && opp.allowedTransitions.length > 0
      ? opp.allowedTransitions
      : defaultAllowedTransitionsForStage(opp.backendStage);
  };

  // Open Change Stage Modal
  const handleOpenChangeStage = (opp: OpportunityItem) => {
    const allowed = getStageChangeOptions(opp);
    setChangeStageOpp({ ...opp, allowedTransitions: allowed });
    setSelectedStageOption(allowed[0] ?? "intent");
    setChangeStageLostReason("");
    setChangeStageLostDate(getTodayIso());
    setChangeStageLostNotes("");
  };

  // Open Confirm Stage Transition (with note) Modal
  const handleOpenStageTransitionModal = (
    opp: OpportunityItem,
    toStage: "interest" | "consideration" | "intent"
  ) => {
    setStageTransitionModal({ opp, toStage });
    setStageTransitionNote("");
  };

  const handleConfirmStageTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageTransitionModal) return;
    const { opp, toStage } = stageTransitionModal;
    const cleanNote = stageTransitionNote.trim();
    if (!cleanNote) {
      alert("Please enter a note for this stage change.");
      return;
    }
    try {
      await opportunitiesService.transitionStage(opp.id, {
        to_stage: toStage,
        note: cleanNote,
      });
      setStageTransitionModal(null);
      await refreshFunnelData([
        opp.stage,
        toStage === "interest"
          ? "interest"
          : toStage === "consideration"
            ? "consideration"
            : "intent",
      ]);
      emitToast(
        "success",
        `${opp.customerName} moved to ${STAGE_OPTION_META[toStage].title}.`
      );
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to change stage."
      );
    }
  };

  // Open Schedule Demo Modal
  const handleOpenScheduleDemo = (opp: OpportunityItem) => {
    const todayIso = getTodayIso();
    const matchedId = resolveLookupId(
      lookups?.products as Array<Record<string, unknown>> | undefined,
      opp.product,
      0
    );
    const avail = getProductDemoAvailability(
      matchedId,
      lookups as Record<string, unknown> | null
    );
    const initialDate =
      avail.hasActiveDemo && avail.nextAvailableDate && avail.nextAvailableDate > todayIso
        ? avail.nextAvailableDate
        : todayIso;
    setSchedulingDemoOpp(opp);
    setDemoStartDate(initialDate);
    setDemoStartTime("");
    setDemoEndDate(initialDate);
    setDemoStartDateError(null);
    setDemoEndDateError(null);
    setDemoDemonstratedBy(user?.name || opp.assignedEngineer || "");
    const parentLead = leads.find((l) => l.id === opp.leadId);
    setDemoLocation(parentLead?.location || "");
    setDemoPriority("Medium");
    setDemoNotes("");
  };

  // Confirm Schedule Demo
  const handleConfirmScheduleDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingDemoOpp) return;

    const oppId = schedulingDemoOpp.id;
    const existingDemoNotes = demoNotes.trim();
    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "opportunities.demo_notes",
        async (transcript, tid) => {
          const merged = existingDemoNotes ? `${existingDemoNotes} ${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: oppId,
            transcript: merged,
            transcriptionId: tid,
            fetchRecord: (id) => opportunitiesService.get(id),
            extractText: (data) => String(data.notes ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              opportunitiesService.update(id, {
                notes: finalText,
                ...(voiceId
                  ? { voice_transcription_id: voiceId, voice_transcription_field: "notes" }
                  : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              updateOpportunityAcrossTabs(id, (o) => ({ ...o, note: finalText }));
            },
          });
        },
        { targetType: "opportunity", targetField: "notes" }
      );

    try {
      await opportunitiesService.scheduleDemo(oppId, {
        start_date: demoStartDate,
        start_time: demoStartTime || null,
        end_date: demoEndDate || demoStartDate,
        location: demoLocation || null,
        priority: mapTaskPriorityToApi(demoPriority),
        notes: existingDemoNotes || null,
        move_to_demo: schedulingDemoOpp.backendStage !== "demo",
        ...(transcriptionId
          ? { voice_transcription_id: transcriptionId, voice_transcription_field: "notes" }
          : {}),
      });
      resolveTargetId(oppId);

      updateOpportunityAcrossTabs(oppId, (o) => ({
        ...o,
        stage: "consideration",
        backendStage: "demo",
        allowedTransitions: defaultAllowedTransitionsForStage("demo"),
        hasPendingDemoOutcome: true,
        followUpDate: demoStartDate,
        ...(hasPendingVoice && !existingDemoNotes
          ? { note: "Transcribing voice note..." }
          : {}),
      }));

      setSchedulingDemoOpp(null);
      await refreshFunnelData(["interest", "consideration"]);
      void refreshLookups();
      emitToast(
        "success",
        schedulingDemoProdAvail.hasActiveDemo
          ? "Demo queued as Busy."
          : "Demo scheduled."
      );
    } catch (err) {
      rejectTarget();
      if (err instanceof ApiRequestError && err.status === 422 && err.errors) {
        if (err.errors.start_date?.[0]) setDemoStartDateError(err.errors.start_date[0]);
        if (err.errors.end_date?.[0]) setDemoEndDateError(err.errors.end_date[0]);
      }
      const prodErr =
        err instanceof ApiRequestError && err.status === 422
          ? err.errors?.start_date?.[0] ?? err.errors?.product_id?.[0]
          : undefined;
      emitToast(
        "error",
        prodErr || (err instanceof ApiRequestError ? err.message : "Failed to schedule demo.")
      );
    }
  };

  // Confirm Change Stage
  const handleConfirmChangeStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeStageOpp) return;

    const opp = changeStageOpp;

    if (selectedStageOption === "lost") {
      if (!changeStageLostReason) {
        alert("Please select a lost reason.");
        return;
      }
      try {
        await opportunitiesService.transitionStage(opp.id, {
          to_stage: "fail",
          note: changeStageLostNotes.trim() || `Marked as failed (${changeStageLostReason})`,
          lost_reason: changeStageLostReason,
          lost_date: changeStageLostDate || null,
          lost_notes: changeStageLostNotes.trim() || null,
        });
        setChangeStageOpp(null);
        await refreshFunnelData(["interest", "consideration", "intent", "fails"]);
        emitToast("success", "Opportunity marked as failed.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to mark opportunity as lost."
        );
      }
      return;
    }

    setChangeStageOpp(null);

    if (selectedStageOption === "demo") {
      handleOpenScheduleDemo(opp);
    } else if (selectedStageOption === "purchased") {
      handleOpenCreateInvoice(opp);
    } else if (
      selectedStageOption === "interest" ||
      selectedStageOption === "consideration" ||
      selectedStageOption === "intent"
    ) {
      handleOpenStageTransitionModal(opp, selectedStageOption);
    }
  };

  // Open Edit Opportunity Modal
  const handleOpenEditOpp = (opp: OpportunityItem) => {
    setEditingOpp(opp);
    setEditOppProduct(opp.product);
    setEditOppEngineer(opp.assignedEngineer || user?.name || "");
    setEditOppPhone(opp.phone);
    setEditOppFollowUp(opp.followUpDate === "—" ? "" : opp.followUpDate);
    setEditOppNote(opp.note);
  };

  // Save Edit Opportunity
  const handleSaveEditOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOpp) return;

    const productId = resolveLookupId(
      lookups?.products as Array<Record<string, unknown>> | undefined,
      editOppProduct,
      0
    );

    try {
      await opportunitiesService.update(editingOpp.id, {
        ...(productId > 0 ? { product_id: productId } : {}),
        notes: editOppNote || null,
      });
      updateOpportunityAcrossTabs(editingOpp.id, (o) => ({
        ...o,
        product: editOppProduct,
        phone: editOppPhone,
        followUpDate: editOppFollowUp.trim() ? editOppFollowUp.trim() : "—",
        note: editOppNote,
      }));
      setEditingOpp(null);
      emitToast("success", "Opportunity updated.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to update opportunity."
      );
    }
  };

  // Remove Opportunity
  const handleRemoveOpportunity = async (opp: OpportunityItem) => {
    if (
      !confirm(
        `Are you sure you want to remove this opportunity for ${opp.customerName} (${opp.product})?`
      )
    ) {
      return;
    }

    try {
      await opportunitiesService.remove(opp.id);
      setTabOpportunities((prev) => ({
        interest: prev.interest.filter((o) => o.id !== opp.id),
        consideration: prev.consideration.filter((o) => o.id !== opp.id),
        intent: prev.intent.filter((o) => o.id !== opp.id),
        purchase: prev.purchase.filter((o) => o.id !== opp.id),
        fails: prev.fails.filter((o) => o.id !== opp.id),
      }));
      setLeads((prev) =>
        prev.map((l) =>
          l.id === opp.leadId
            ? { ...l, funnelCount: Math.max(0, (l.funnelCount || 1) - 1) }
            : l
        )
      );
      void refreshFunnelData([opp.stage]);
      emitToast("success", "Opportunity removed.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to delete opportunity."
      );
    }
  };

  // Open Record Outcome Modal (Demo cards)
  const handleOpenRecordOutcome = (opp: OpportunityItem) => {
    setRecordOutcomeOpp(opp);
    setSelectedOutcome("ready");
    setCustomerFeedback("");
    setOutcomeLostReason("");
    setOutcomeLostDate(getTodayIso());
    setOutcomeLostNotes("");
    setOutcomeNextFollowUpDate("");
    setOutcomeKeepIn("demo");
  };

  // Save Demo Outcome
  const handleSaveOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordOutcomeOpp) return;

    if (selectedOutcome === "not" && !outcomeLostReason) {
      alert("Please select a lost reason.");
      return;
    }
    if (selectedOutcome === "more" && !outcomeNextFollowUpDate) {
      alert("Please enter the next follow-up date.");
      return;
    }

    try {
      if (selectedOutcome === "ready") {
        await opportunitiesService.recordDemoOutcome(recordOutcomeOpp.id, {
          outcome: "ready",
          feedback: customerFeedback || null,
        });
        await refreshFunnelData(["consideration", "intent"]);
        emitToast("success", `${recordOutcomeOpp.customerName} moved to Intent stage.`);
      } else if (selectedOutcome === "not") {
        await opportunitiesService.recordDemoOutcome(recordOutcomeOpp.id, {
          outcome: "not",
          feedback: customerFeedback || null,
          lost_reason: mapLostReasonToApi(outcomeLostReason),
          lost_date: outcomeLostDate || null,
          lost_notes: outcomeLostNotes || null,
        });
        await refreshFunnelData(["consideration", "fails"]);
        emitToast("success", `${recordOutcomeOpp.customerName} marked as not interested.`);
      } else {
        await opportunitiesService.recordDemoOutcome(recordOutcomeOpp.id, {
          outcome: "more",
          feedback: customerFeedback || null,
          follow_up_date: outcomeNextFollowUpDate,
          keep_in: outcomeKeepIn,
        });
        await refreshFunnelData(["consideration", "interest"]);
        emitToast("success", `Follow-up saved for ${recordOutcomeOpp.customerName}.`);
      }

      setRecordOutcomeOpp(null);
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save demo outcome."
      );
    }
  };

  // Reopen a Lost Opportunity
  const handleReopenOpportunity = async (opp: OpportunityItem) => {
    try {
      await opportunitiesService.reopen(opp.id);
      await refreshFunnelData(["fails", "interest", "consideration", "intent"]);
      emitToast("success", `${opp.customerName} reopened and returned to its previous stage.`);
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to reopen opportunity."
      );
    }
  };

  // Create Invoice (Navigate to New Sale with opportunity_id)
  const handleOpenCreateInvoice = (opp: OpportunityItem) => {
    router.push(`/sales?opportunity_id=${encodeURIComponent(opp.id)}`);
  };

  return (
    <div className={styles.container}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Sales Funnel</h1>
          
        </div>
       
      </div>

      {/* Stage Navigation Tabs Bar */}
      <div className={styles.stageTabsBar}>
        <button
          type="button"
          className={`${styles.stageTabBtn} ${
            activeStage === "lead" ? styles.stageTabActive : ""
          }`}
          onClick={() => setActiveStage("lead")}
        >
          <span>Lead</span>
          <span
            className={`${styles.tabCountBadge} ${
              activeStage === "lead" ? "" : styles.tabCountBadgeInactive
            }`}
          >
            {leadCount}
          </span>
        </button>

        <button
          type="button"
          className={`${styles.stageTabBtn} ${
            activeStage === "interest" ? styles.stageTabActive : ""
          }`}
          onClick={() => setActiveStage("interest")}
        >
          <span>Interest</span>
          <span
            className={`${styles.tabCountBadge} ${
              activeStage === "interest" ? "" : styles.tabCountBadgeInactive
            }`}
          >
            {interestCount}
          </span>
        </button>

        <button
          type="button"
          className={`${styles.stageTabBtn} ${
            activeStage === "consideration" ? styles.stageTabActive : ""
          }`}
          onClick={() => setActiveStage("consideration")}
        >
          <span>Consideration (Demo)</span>
          <span
            className={`${styles.tabCountBadge} ${
              activeStage === "consideration" ? "" : styles.tabCountBadgeInactive
            }`}
          >
            {considerationCount}
          </span>
        </button>

        <button
          type="button"
          className={`${styles.stageTabBtn} ${
            activeStage === "intent" ? styles.stageTabActive : ""
          }`}
          onClick={() => setActiveStage("intent")}
        >
          <span>Intent (Negotiation)</span>
          <span
            className={`${styles.tabCountBadge} ${
              activeStage === "intent" ? "" : styles.tabCountBadgeInactive
            }`}
          >
            {intentCount}
          </span>
        </button>

        <button
          type="button"
          className={`${styles.stageTabBtn} ${
            activeStage === "purchase" ? styles.stageTabActive : ""
          }`}
          onClick={() => setActiveStage("purchase")}
        >
          <span>Purchase</span>
          <span
            className={`${styles.tabCountBadge} ${
              activeStage === "purchase" ? "" : styles.tabCountBadgeInactive
            }`}
          >
            {purchaseCount}
          </span>
        </button>

        <button
          type="button"
          className={`${styles.stageTabBtn} ${
            activeStage === "fails" ? styles.stageTabActive : ""
          }`}
          onClick={() => setActiveStage("fails")}
        >
          <span>Fails</span>
          <span
            className={`${styles.tabCountBadge} ${
              activeStage === "fails" ? "" : styles.tabCountBadgeInactive
            }`}
          >
            {failsCount}
          </span>
        </button>

        <button
          type="button"
          className={`${styles.stageTabBtn} ${
            activeStage === "products" ? styles.stageTabActive : ""
          }`}
          onClick={() => setActiveStage("products")}
        >
          <span>Products</span>
          <span
            className={`${styles.tabCountBadge} ${
              activeStage === "products" ? "" : styles.tabCountBadgeInactive
            }`}
          >
            {productsCount}
          </span>
        </button>
      </div>

      {/* Search Bar */}
      <div className={styles.funnelSearchBar}>
        <div className={styles.funnelSearchBox}>
          <FontAwesomeIcon
            icon={faMagnifyingGlass}
            className={styles.funnelSearchIcon}
          />
          <input
            type="text"
            className={styles.funnelSearchInput}
            placeholder={searchPlaceholder}
            aria-label="Search sales funnel"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className={styles.funnelClearSearchBtn}
              aria-label="Clear search"
              title="Clear search"
              onClick={() => setSearchQuery("")}
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          )}
        </div>
        {normalizedQuery && (
          <span className={styles.funnelSearchCount}>
            {activeMatchCount} matching result{activeMatchCount === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {/* ================= STAGE 1: LEAD TAB ================= */}
      {activeStage === "lead" && (
        <>
          {/* Subheader and View Switcher */}
          <div className={styles.subHeaderRow}>
            <span className={styles.leadCountText}>
              {normalizedQuery
                ? `Showing ${filteredLeads.length} of ${leads.length} loaded leads`
                : `${leadCount} lead sources — doctors, centers and hospitals from the CRM database`}
            </span>

            <div className={styles.viewToggleGroup}>
              <button
                type="button"
                className={`${styles.viewToggleBtn} ${
                  viewMode === "grid" ? styles.viewToggleActive : ""
                }`}
                onClick={() => setViewMode("grid")}
              >
                <FontAwesomeIcon icon={faTableCellsLarge} />
                <span>Grid</span>
              </button>
              <button
                type="button"
                className={`${styles.viewToggleBtn} ${
                  viewMode === "list" ? styles.viewToggleActive : ""
                }`}
                onClick={() => setViewMode("list")}
              >
                <FontAwesomeIcon icon={faList} />
                <span>List</span>
              </button>
            </div>
          </div>

          {filteredLeads.length === 0 && normalizedQuery ? (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>No matching leads found</h3>
              <p className={styles.emptyStateDesc}>
                No leads matched &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
              <button
                type="button"
                className={styles.actionOutlineBtn}
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </button>
            </div>
          ) : viewMode === "grid" ? (
            <div className={styles.leadsGrid}>
              {filteredLeads.map((lead) => {
                let badgeClass = styles.categoryBadgeDoctor;
                if (lead.type === "Private Hospital")
                  badgeClass = styles.categoryBadgeHospital;
                if (lead.type.includes("Center"))
                  badgeClass = styles.categoryBadgeCenter;

                return (
                  <div key={lead.id} className={styles.leadCard}>
                    <div>
                      {/* Top Row: Identity & Badges */}
                      <div className={styles.cardTopRow}>
                        <div className={styles.cardIdentity}>
                    
                          <h3 className={styles.leadName}>{lead.name}</h3>
                        </div>

                        <div className={styles.cardBadgeGroup}>
                          <span className={badgeClass}>{lead.type}</span>
                          <span className={styles.funnelCounterBadge}>
                            <FontAwesomeIcon
                              icon={faFilter}
                              className={styles.funnelIcon}
                            />
                            <span>{lead.funnelCount}</span>
                          </span>
                        </div>
                      </div>

                      {/* Info Rows */}
                      <div
                        className={styles.cardInfoList}
                        style={{ marginTop: 14 }}
                      >
                        <div className={styles.infoRow} title={lead.location}>
                          <FontAwesomeIcon
                            icon={faLocationDot}
                            className={styles.infoIcon}
                          />
                          <span>{lead.location}</span>
                        </div>

                        <div className={styles.infoRow}>
                          <FontAwesomeIcon
                            icon={faPhone}
                            className={styles.infoIcon}
                          />
                          <span>{lead.phone}</span>
                        </div>

                        {lead.notes && (
                          <div className={styles.infoRow} title={lead.notes}>
                            <FontAwesomeIcon
                              icon={faPen}
                              className={styles.infoIcon}
                            />
                            <span>{lead.notes}</span>
                          </div>
                        )}

                        {lead.doctorsText && (
                          <div
                            className={styles.infoRow}
                            title={lead.doctorsText}
                          >
                            <FontAwesomeIcon
                              icon={faUserGroup}
                              className={styles.infoIcon}
                            />
                            <span>{lead.doctorsText}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      {/* Meta Footer: Engineer, Last Activity & State Updater */}
                      <div className={styles.cardMetaFooter}>
                        <div className={styles.metaRow}>
                          <FontAwesomeIcon
                            icon={faUser}
                            className={styles.metaIcon}
                          />
                          <span>{lead.assignedEngineer}</span>
                        </div>
                        <div className={styles.metaRow}>
                          <FontAwesomeIcon
                            icon={faClock}
                            className={styles.metaIcon}
                          />
                          <span>{lead.lastActivity}</span>
                        </div>
                        {lead.lastStageChangedByName && (
                          <div className={styles.metaRow}>
                            <span>
                              State updated by{" "}
                              <strong>{lead.lastStageChangedByName}</strong>
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Card Action Buttons */}
                      <div className={styles.cardActionsRow}>
                        <button
                          type="button"
                          className={styles.actionOutlineBtn}
                          onClick={() => setViewingLead(lead)}
                        >
                          View details
                        </button>
                        <button
                          type="button"
                          className={styles.actionOutlineBtn}
                          onClick={() => void handleOpenLeadHistory(lead)}
                        >
                          History
                        </button>
                        {canEditFunnel && (
                          <>
                            <button
                              type="button"
                              className={styles.actionOutlineBtn}
                              onClick={() => handleOpenEdit(lead)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className={styles.actionInterestBtn}
                              onClick={() => handleOpenInterestModal(lead)}
                            >
                              Interest
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* List View */
            <div className={styles.listViewContainer}>
              <table className={styles.listTable}>
                <thead>
                  <tr>
                    <th>Lead Name</th>
                    <th>Type</th>
                    <th>Location</th>
                    <th>Phone</th>
                    <th>Funnel</th>
                    <th>Engineer</th>
                    <th>Last Activity</th>
                    <th>State Updated By</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map((lead) => (
                    <tr key={lead.id}>
                      <td>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          
                          <strong>{lead.name}</strong>
                        </div>
                      </td>
                      <td>
                        <span className={styles.categoryBadgeDoctor}>
                          {lead.type}
                        </span>
                      </td>
                      <td>{lead.location}</td>
                      <td>{lead.phone}</td>
                      <td>
                        <span className={styles.funnelCounterBadge}>
                          <FontAwesomeIcon
                            icon={faFilter}
                            className={styles.funnelIcon}
                          />
                          <span>{lead.funnelCount}</span>
                        </span>
                      </td>
                      <td>{lead.assignedEngineer}</td>
                      <td>{lead.lastActivity}</td>
                      <td>{lead.lastStageChangedByName || "—"}</td>
                      <td style={{ textAlign: "right" }}>
                        <div
                          style={{
                            display: "inline-flex",
                            gap: 6,
                            justifyContent: "flex-end",
                          }}
                        >
                          <button
                            type="button"
                            className={styles.actionOutlineBtn}
                            style={{ padding: "4px 8px", fontSize: 11 }}
                            onClick={() => setViewingLead(lead)}
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            className={styles.actionInterestBtn}
                            style={{ padding: "4px 10px", fontSize: 11 }}
                            onClick={() => handleOpenInterestModal(lead)}
                          >
                            Interest
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* ================= STAGE 2: INTEREST TAB (Image 2) ================= */}
      {activeStage === "interest" && (
        <>
          {/* Subheader */}
          <div className={styles.subHeaderRow}>
            <span className={styles.leadCountText}>
              {normalizedQuery
                ? `Showing ${filteredInterestOpportunities.length} of ${interestOpportunities.length} interests`
                : `${interestOpportunities.length} interest${interestOpportunities.length === 1 ? "" : "s"} — one customer can have many, each travels its own stages`}
            </span>
          </div>

          {filteredInterestOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {filteredInterestOpportunities.map((opp) => (
                <div key={opp.id} className={styles.interestCard}>
                  <div>
                    {/* Top Row: Customer info & Interest badge */}
                    <div className={styles.cardTopRow}>
                      <div className={styles.cardIdentity}>
                       
                        <div>
                          <h3 className={styles.leadName}>{opp.customerName}</h3>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: "12px",
                              color: "#64748b",
                              marginTop: 2,
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faPhone}
                              style={{ fontSize: "11px" }}
                            />
                            <span>{opp.phone}</span>
                          </div>
                        </div>
                      </div>

                      <span className={styles.interestBadge}>Interest</span>
                    </div>

                    {/* Middle Details: Product, Engineer, Follow-up */}
                    <div
                      className={styles.interestMetaList}
                      style={{ marginTop: 16 }}
                    >
                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faCube}
                          className={styles.metaItemIcon}
                        />
                        <span className={styles.metaProductText}>
                          {opp.product}
                        </span>
                      </div>

                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faUser}
                          className={styles.metaItemIcon}
                        />
                        <span>{opp.assignedEngineer}</span>
                      </div>

                      {opp.initialPrice !== undefined && (
                        <div className={styles.interestMetaItem}>
                          <FontAwesomeIcon
                            icon={faMoneyBill}
                            className={styles.metaItemIcon}
                          />
                          <span>
                            Initial price: EGP{" "}
                            {opp.initialPrice.toLocaleString()}
                          </span>
                        </div>
                      )}

                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faClock}
                          className={styles.metaItemIcon}
                        />
                        <span>Follow-up {opp.followUpDate}</span>
                      </div>

                      {opp.stageChangedByName && (
                        <div className={styles.interestMetaItem}>
                          <span>
                            State updated by{" "}
                            <strong>{opp.stageChangedByName}</strong>
                            {opp.stageChangedAt
                              ? ` · ${opp.stageChangedAt}`
                              : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Action Buttons Row */}
                  <div className={styles.interestActionsRow}>
                    <button
                      type="button"
                      className={styles.interestOutlineBtn}
                      onClick={() => handleOpenOppHistory(opp)}
                    >
                      History
                    </button>

                    <button
                      type="button"
                      className={styles.interestOutlineBtn}
                      onClick={() => setActiveOppNote(opp)}
                    >
                      Note
                    </button>

                    {canEditFunnel && (
                      <>
                        {/* Change Stage Button (replaces old link opportunity button) */}
                        <button
                          type="button"
                          className={styles.interestIconBtn}
                          title="Change stage"
                          aria-label="Change stage"
                          onClick={() => handleOpenChangeStage(opp)}
                        >
                          <FontAwesomeIcon icon={faRightLeft} />
                        </button>

                        {/* Fixed Edit Button */}
                        <button
                          type="button"
                          className={styles.interestIconBtn}
                          title="Edit Opportunity"
                          aria-label="Edit Opportunity"
                          onClick={() => handleOpenEditOpp(opp)}
                        >
                          <FontAwesomeIcon icon={faPen} />
                        </button>

                        {/* Delete Button (strictly when backend can.delete === true) */}
                        {opp.canDelete === true && (
                          <button
                            type="button"
                            className={`${styles.interestIconBtn} ${styles.interestRemoveBtn}`}
                            title="Delete Opportunity"
                            aria-label="Delete Opportunity"
                            onClick={() => handleRemoveOpportunity(opp)}
                          >
                            <FontAwesomeIcon icon={faTrashCan} />
                          </button>
                        )}

                        <button
                          type="button"
                          className={styles.scheduleDemoBtn}
                          onClick={() => handleOpenScheduleDemo(opp)}
                        >
                          Schedule Demo
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : normalizedQuery && interestOpportunities.length > 0 ? (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No matching Interest opportunities
              </h3>
              <p className={styles.emptyStateDesc}>
                No opportunities matched &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
              <button
                type="button"
                className={styles.actionOutlineBtn}
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No opportunities in Interest stage yet
              </h3>
              <p className={styles.emptyStateDesc}>
                Click the green <strong>Interest</strong> button on any doctor or
                center card in the Lead tab to register an opportunity for a product.
              </p>
              <button
                type="button"
                className={styles.actionInterestBtn}
                style={{ padding: "9px 24px" }}
                onClick={() => setActiveStage("lead")}
              >
                Go to Leads ({leadCount})
              </button>
            </div>
          )}
        </>
      )}

      {/* ================= STAGE 3: CONSIDERATION (DEMO) TAB ================= */}
      {activeStage === "consideration" && (
        <>
          {/* Subheader */}
          <div className={styles.subHeaderRow}>
            <span className={styles.leadCountText}>
              {normalizedQuery
                ? `Showing ${filteredConsiderationOpportunities.length} of ${considerationOpportunities.length} considerations`
                : `${considerationOpportunities.length} interest${considerationOpportunities.length === 1 ? "" : "s"} — one customer can have many, each travels its own stages`}
            </span>
          </div>

          {filteredConsiderationOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {filteredConsiderationOpportunities.map((opp) => {
                const isDemo = opp.backendStage === "demo";
                const canRecordOutcome =
                  isDemo && opp.hasPendingDemoOutcome !== false;
                return (
                  <div key={opp.id} className={styles.interestCard}>
                    <div>
                      {/* Top Row: Avatar, Name, Badge */}
                      <div className={styles.cardTopRow}>
                        <div className={styles.cardIdentity}>
                          <div
                            className={styles.avatarCircle}
                            style={{
                              backgroundColor: opp.avatarBg || "#059669",
                            }}
                          >
                            {opp.initials}
                          </div>
                          <div>
                            <h3 className={styles.leadName}>
                              {opp.customerName}
                            </h3>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                fontSize: "12px",
                                color: "#64748b",
                                marginTop: 2,
                              }}
                            >
                              {opp.contactPerson ? (
                                <>
                                  <FontAwesomeIcon
                                    icon={faUserGroup}
                                    style={{ fontSize: "11px" }}
                                  />
                                  <span>{opp.contactPerson}</span>
                                </>
                              ) : (
                                <>
                                  <FontAwesomeIcon
                                    icon={faPhone}
                                    style={{ fontSize: "11px" }}
                                  />
                                  <span>{opp.phone}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <span
                          className={
                            isDemo
                              ? styles.demoBadge
                              : styles.considerationBadge
                          }
                        >
                          {isDemo ? "Demo" : "Consideration"}
                        </span>
                      </div>

                      {/* Middle Details */}
                      <div
                        className={styles.interestMetaList}
                        style={{ marginTop: 16 }}
                      >
                        <div className={styles.interestMetaItem}>
                          <FontAwesomeIcon
                            icon={faCube}
                            className={styles.metaItemIcon}
                          />
                          <span className={styles.metaProductText}>
                            {opp.product}
                          </span>
                        </div>

                        {isDemo ? (
                          <div className={styles.interestMetaItem}>
                            <FontAwesomeIcon
                              icon={faCalendarCheck}
                              className={styles.metaItemIcon}
                            />
                            <span>{opp.demoDate}</span>
                          </div>
                        ) : (
                          <>
                            {opp.note && (
                              <div className={styles.interestMetaItem}>
                                <FontAwesomeIcon
                                  icon={faFileLines}
                                  className={styles.metaItemIcon}
                                />
                                <span>{opp.note}</span>
                              </div>
                            )}
                            <div className={styles.interestMetaItem}>
                              <FontAwesomeIcon
                                icon={faClock}
                                className={styles.metaItemIcon}
                              />
                              <span>Follow-up {opp.followUpDate}</span>
                            </div>
                          </>
                        )}
                        {opp.initialPrice !== undefined && (
                          <div className={styles.interestMetaItem}>
                            <FontAwesomeIcon
                              icon={faMoneyBill}
                              className={styles.metaItemIcon}
                            />
                            <span>
                              Initial price: EGP{" "}
                              {opp.initialPrice.toLocaleString()}
                            </span>
                          </div>
                        )}
                        {opp.stageChangedByName && (
                          <div className={styles.interestMetaItem}>
                            <span>
                              State updated by{" "}
                              <strong>{opp.stageChangedByName}</strong>
                              {opp.stageChangedAt
                                ? ` · ${opp.stageChangedAt}`
                                : ""}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action Buttons Row */}
                    <div className={styles.interestActionsRow}>
                      <button
                        type="button"
                        className={styles.interestOutlineBtn}
                        onClick={() => handleOpenOppHistory(opp)}
                      >
                        History
                      </button>

                      <button
                        type="button"
                        className={styles.interestOutlineBtn}
                        onClick={() => setActiveOppNote(opp)}
                      >
                        Note
                      </button>

                      {canEditFunnel && (
                        <>
                          <button
                            type="button"
                            className={styles.interestIconBtn}
                            title="Change stage"
                            aria-label="Change stage"
                            onClick={() => handleOpenChangeStage(opp)}
                          >
                            <FontAwesomeIcon icon={faRightLeft} />
                          </button>

                          <button
                            type="button"
                            className={styles.interestIconBtn}
                            title="Edit Opportunity"
                            aria-label="Edit Opportunity"
                            onClick={() => handleOpenEditOpp(opp)}
                          >
                            <FontAwesomeIcon icon={faPen} />
                          </button>

                          {canRecordOutcome ? (
                            <button
                              type="button"
                              className={styles.recordOutcomeBtn}
                              onClick={() => handleOpenRecordOutcome(opp)}
                            >
                              Record outcome
                            </button>
                          ) : opp.backendStage === "consideration" ? (
                            <div
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 8,
                                marginLeft: "auto",
                                flexWrap: "wrap",
                              }}
                            >
                              <button
                                type="button"
                                className={styles.interestOutlineBtn}
                                onClick={() =>
                                  handleOpenStageTransitionModal(opp, "intent")
                                }
                              >
                                Move to Intent
                              </button>
                              <button
                                type="button"
                                className={styles.scheduleDemoBtn}
                                style={{ marginLeft: 0 }}
                                onClick={() => handleOpenScheduleDemo(opp)}
                              >
                                Schedule Demo
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className={styles.scheduleDemoBtn}
                              onClick={() => handleOpenScheduleDemo(opp)}
                            >
                              Schedule Demo
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : normalizedQuery && considerationOpportunities.length > 0 ? (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No matching Consideration opportunities
              </h3>
              <p className={styles.emptyStateDesc}>
                No opportunities matched &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
              <button
                type="button"
                className={styles.actionOutlineBtn}
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No opportunities in Consideration stage yet
              </h3>
              <p className={styles.emptyStateDesc}>
                Opportunities move here from Interest via the Change Stage or
                Schedule Demo flow.
              </p>
              <button
                type="button"
                className={styles.actionInterestBtn}
                onClick={() => setActiveStage("interest")}
              >
                View Interests ({interestCount})
              </button>
            </div>
          )}
        </>
      )}

      {/* ================= STAGE 4: INTENT (NEGOTIATION) TAB ================= */}
      {activeStage === "intent" && (
        <>
          {/* Subheader */}
          <div className={styles.subHeaderRow}>
            <span className={styles.leadCountText}>
              {normalizedQuery
                ? `Showing ${filteredIntentOpportunities.length} of ${intentOpportunities.length} intents`
                : `${intentOpportunities.length} interest${intentOpportunities.length === 1 ? "" : "s"} — one customer can have many, each travels its own stages`}
            </span>
          </div>

          {filteredIntentOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {filteredIntentOpportunities.map((opp) => (
                <div key={opp.id} className={styles.interestCard}>
                  <div>
                    {/* Top Row: Avatar, Name, Badge */}
                    <div className={styles.cardTopRow}>
                      <div className={styles.cardIdentity}>
                        <div
                          className={styles.avatarCircle}
                          style={{
                            backgroundColor: opp.avatarBg || "#059669",
                          }}
                        >
                          {opp.initials}
                        </div>
                        <div>
                          <h3 className={styles.leadName}>
                            {opp.customerName}
                          </h3>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: "12px",
                              color: "#64748b",
                              marginTop: 2,
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faPhone}
                              style={{ fontSize: "11px" }}
                            />
                            <span>{opp.phone}</span>
                          </div>
                        </div>
                      </div>

                      <span className={styles.intentBadge}>Intent</span>
                    </div>

                    {/* Middle Details: Product, Deal Value, Expected Date / Quotation */}
                    <div
                      className={styles.interestMetaList}
                      style={{ marginTop: 16 }}
                    >
                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faCube}
                          className={styles.metaItemIcon}
                        />
                        <span className={styles.metaProductText}>
                          {opp.product}
                        </span>
                      </div>

                      {opp.dealValue && (
                        <div className={styles.interestMetaItem}>
                          <FontAwesomeIcon
                            icon={faMoneyBill}
                            className={styles.metaItemIcon}
                          />
                          <span>{opp.dealValue}</span>
                        </div>
                      )}

                      {opp.initialPrice !== undefined && (
                        <div className={styles.interestMetaItem}>
                          <FontAwesomeIcon
                            icon={faMoneyBill}
                            className={styles.metaItemIcon}
                          />
                          <span>
                            Initial price: EGP{" "}
                            {opp.initialPrice.toLocaleString()}
                          </span>
                        </div>
                      )}

                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faClock}
                          className={styles.metaItemIcon}
                        />
                        <span>
                          {opp.expectedDate || `Expected ${opp.followUpDate}`}
                          {opp.quotationCode ? ` · ${opp.quotationCode}` : ""}
                        </span>
                      </div>

                      {opp.stageChangedByName && (
                        <div className={styles.interestMetaItem}>
                          <span>
                            State updated by{" "}
                            <strong>{opp.stageChangedByName}</strong>
                            {opp.stageChangedAt
                              ? ` · ${opp.stageChangedAt}`
                              : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Action Buttons Row */}
                  <div className={styles.interestActionsRow}>
                    <button
                      type="button"
                      className={styles.interestOutlineBtn}
                      onClick={() => handleOpenOppHistory(opp)}
                    >
                      History
                    </button>

                    <button
                      type="button"
                      className={styles.interestOutlineBtn}
                      onClick={() => setActiveOppNote(opp)}
                    >
                      Note
                    </button>

                    {canEditFunnel && (
                      <>
                        <button
                          type="button"
                          className={styles.interestIconBtn}
                          title="Change stage"
                          aria-label="Change stage"
                          onClick={() => handleOpenChangeStage(opp)}
                        >
                          <FontAwesomeIcon icon={faRightLeft} />
                        </button>

                        <button
                          type="button"
                          className={styles.interestIconBtn}
                          title="Edit Opportunity"
                          aria-label="Edit Opportunity"
                          onClick={() => handleOpenEditOpp(opp)}
                        >
                          <FontAwesomeIcon icon={faPen} />
                        </button>

                        <button
                          type="button"
                          className={styles.createInvoiceBtn}
                          onClick={() => handleOpenCreateInvoice(opp)}
                        >
                          Create invoice (Sales)
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : normalizedQuery && intentOpportunities.length > 0 ? (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No matching Intent opportunities
              </h3>
              <p className={styles.emptyStateDesc}>
                No opportunities matched &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
              <button
                type="button"
                className={styles.actionOutlineBtn}
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No opportunities in Intent stage yet
              </h3>
              <p className={styles.emptyStateDesc}>
                Opportunities move here from Consideration after product
                evaluations and quotations.
              </p>
              <button
                type="button"
                className={styles.actionInterestBtn}
                onClick={() => setActiveStage("consideration")}
              >
                View Consideration ({considerationCount})
              </button>
            </div>
          )}
        </>
      )}

      {/* ================= STAGE 5: PURCHASE TAB ================= */}
      {activeStage === "purchase" && (
        <>
          {/* Subheader */}
          <div className={styles.subHeaderRow}>
            <span className={styles.leadCountText}>
              {normalizedQuery
                ? `Showing ${filteredPurchaseOpportunities.length} of ${purchaseOpportunities.length} purchases`
                : `${purchaseOpportunities.length} interest${purchaseOpportunities.length === 1 ? "" : "s"} — one customer can have many, each travels its own stages`}
            </span>
          </div>

          {filteredPurchaseOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {filteredPurchaseOpportunities.map((opp) => (
                <div key={opp.id} className={styles.interestCard}>
                  <div>
                    {/* Top Row: Avatar, Name, Badges Stack */}
                    <div className={styles.cardTopRow}>
                      <div className={styles.cardIdentity}>
                        <div
                          className={styles.avatarCircle}
                          style={{
                            backgroundColor: opp.avatarBg || "#059669",
                          }}
                        >
                          {opp.initials}
                        </div>
                        <div>
                          <h3 className={styles.leadName}>
                            {opp.customerName}
                          </h3>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: "12px",
                              color: "#64748b",
                              marginTop: 2,
                            }}
                          >
                            {opp.contactPerson ? (
                              <>
                                <FontAwesomeIcon
                                  icon={faUserGroup}
                                  style={{ fontSize: "11px" }}
                                />
                                <span>{opp.contactPerson}</span>
                              </>
                            ) : (
                              <>
                                <FontAwesomeIcon
                                  icon={faPhone}
                                  style={{ fontSize: "11px" }}
                                />
                                <span>{opp.phone}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Badges Stack */}
                      <div className={styles.badgesStack}>
                        <span className={styles.purchaseBadge}>Purchase</span>
                        <span className={styles.wonBadge}>Won</span>
                        {opp.paymentStatus === "Paid" ? (
                          <span className={styles.paidBadge}>Paid</span>
                        ) : (
                          <span className={styles.partialBadge}>Partial</span>
                        )}
                      </div>
                    </div>

                    {/* Middle Details: Key-Value Table matching screenshot */}
                    <div className={styles.purchaseDetailsList}>
                      <div className={styles.purchaseDetailRow}>
                        <span className={styles.purchaseDetailLabel}>Product</span>
                        <span className={styles.purchaseDetailValue}>
                          {opp.product}
                        </span>
                      </div>

                      <div className={styles.purchaseDetailRow}>
                        <span className={styles.purchaseDetailLabel}>Invoice</span>
                        <span className={styles.purchaseDetailValue}>
                          {opp.invoiceCode || "—"}
                        </span>
                      </div>

                      <div className={styles.purchaseDetailRow}>
                        <span className={styles.purchaseDetailLabel}>Purchase date</span>
                        <span className={styles.purchaseDetailValue}>
                          {opp.purchaseDate || "—"}
                        </span>
                      </div>

                      <div className={styles.purchaseDetailRow}>
                        <span className={styles.purchaseDetailLabel}>Total amount</span>
                        <span className={styles.purchaseDetailValue}>
                          {opp.totalAmount || opp.dealValue || "—"}
                        </span>
                      </div>

                      <div className={styles.purchaseDetailRow}>
                        <span className={styles.purchaseDetailLabel}>Engineer</span>
                        <span className={styles.purchaseDetailValue}>
                          {opp.assignedEngineer}
                        </span>
                      </div>

                      {opp.initialPrice !== undefined && (
                        <div className={styles.purchaseDetailRow}>
                          <span className={styles.purchaseDetailLabel}>
                            Initial price
                          </span>
                          <span className={styles.purchaseDetailValue}>
                            EGP {opp.initialPrice.toLocaleString()}
                          </span>
                        </div>
                      )}

                      {opp.stageChangedByName && (
                        <div className={styles.purchaseDetailRow}>
                          <span className={styles.purchaseDetailLabel}>
                            State updated by
                          </span>
                          <span className={styles.purchaseDetailValue}>
                            {opp.stageChangedByName}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Action Buttons Row */}
                  <div className={styles.interestActionsRow}>
                    <button
                      type="button"
                      className={styles.interestOutlineBtn}
                      onClick={() => handleOpenOppHistory(opp)}
                    >
                      History
                    </button>

                    <button
                      type="button"
                      className={styles.interestOutlineBtn}
                      onClick={() => setActiveOppNote(opp)}
                    >
                      Note
                    </button>

                    {canEditFunnel && (
                      <>
                        <button
                          type="button"
                          className={styles.interestIconBtn}
                          title="Change stage"
                          aria-label="Change stage"
                          onClick={() => handleOpenChangeStage(opp)}
                        >
                          <FontAwesomeIcon icon={faRightLeft} />
                        </button>

                        <button
                          type="button"
                          className={styles.interestIconBtn}
                          title="Edit Opportunity"
                          aria-label="Edit Opportunity"
                          onClick={() => handleOpenEditOpp(opp)}
                        >
                          <FontAwesomeIcon icon={faPen} />
                        </button>
                      </>
                    )}

                    {(opp.canDelete ?? user?.role === "admin") && (
                      <button
                        type="button"
                        className={`${styles.interestIconBtn} ${styles.interestRemoveBtn}`}
                        title="Delete Opportunity"
                        aria-label="Delete Opportunity"
                        onClick={() => handleRemoveOpportunity(opp)}
                      >
                        <FontAwesomeIcon icon={faTrashCan} />
                      </button>
                    )}

                    <button
                      type="button"
                      className={styles.viewInvoiceBtn}
                      onClick={() => setViewingInvoiceOpp(opp)}
                    >
                      View invoice
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : normalizedQuery && purchaseOpportunities.length > 0 ? (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No matching Purchase opportunities
              </h3>
              <p className={styles.emptyStateDesc}>
                No opportunities matched &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
              <button
                type="button"
                className={styles.actionOutlineBtn}
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No closed won opportunities in Purchase stage yet
              </h3>
              <p className={styles.emptyStateDesc}>
                Opportunities advance here once an invoice is issued or a purchase
                is finalized.
              </p>
              <button
                type="button"
                className={styles.actionInterestBtn}
                onClick={() => setActiveStage("intent")}
              >
                View Intent ({intentCount})
              </button>
            </div>
          )}
        </>
      )}

      {/* ================= STAGE 6: FAILS TAB ================= */}
      {activeStage === "fails" && (
        <>
          {/* Subheader */}
          <div className={styles.subHeaderRow}>
            <span className={styles.leadCountText}>
              {normalizedQuery
                ? `Showing ${filteredFailsOpportunities.length} of ${failsOpportunities.length} fails`
                : `${failsOpportunities.length} interest${failsOpportunities.length === 1 ? "" : "s"} — one customer can have many, each travels its own stages`}
            </span>
          </div>

          {filteredFailsOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {filteredFailsOpportunities.map((opp) => (
                <div key={opp.id} className={styles.interestCard}>
                  <div>
                    {/* Top Row: Avatar, Name, Badges Stack */}
                    <div className={styles.cardTopRow}>
                      <div className={styles.cardIdentity}>
                        <div
                          className={styles.avatarCircle}
                          style={{
                            backgroundColor: opp.avatarBg || "#334155",
                          }}
                        >
                          {opp.initials}
                        </div>
                        <div>
                          <h3 className={styles.leadName}>
                            {opp.customerName}
                          </h3>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: "12px",
                              color: "#64748b",
                              marginTop: 2,
                            }}
                          >
                            <FontAwesomeIcon
                              icon={faPhone}
                              style={{ fontSize: "11px" }}
                            />
                            <span>{opp.phone}</span>
                          </div>
                        </div>
                      </div>

                      {/* Badges Stack */}
                      <div className={styles.badgesStack}>
                        <span className={styles.failInterestBadge}>
                          {opp.failStageFrom || "Interest"}
                        </span>
                        <span className={styles.lostBadge}>
                          {opp.failStatus || "Lost"}
                        </span>
                      </div>
                    </div>

                    {/* Middle Details: Product, Engineer, Follow-up */}
                    <div
                      className={styles.interestMetaList}
                      style={{ marginTop: 16 }}
                    >
                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faCube}
                          className={styles.metaItemIcon}
                        />
                        <span className={styles.metaProductText}>
                          {opp.product}
                        </span>
                      </div>

                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faUser}
                          className={styles.metaItemIcon}
                        />
                        <span>{opp.assignedEngineer}</span>
                      </div>

                      {opp.initialPrice !== undefined && (
                        <div className={styles.interestMetaItem}>
                          <FontAwesomeIcon
                            icon={faMoneyBill}
                            className={styles.metaItemIcon}
                          />
                          <span>
                            Initial price: EGP{" "}
                            {opp.initialPrice.toLocaleString()}
                          </span>
                        </div>
                      )}

                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faClock}
                          className={styles.metaItemIcon}
                        />
                        <span>{opp.followUpDate || "Follow-up —"}</span>
                      </div>

                      {opp.stageChangedByName && (
                        <div className={styles.interestMetaItem}>
                          <span>
                            State updated by{" "}
                            <strong>{opp.stageChangedByName}</strong>
                            {opp.stageChangedAt
                              ? ` · ${opp.stageChangedAt}`
                              : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Action Buttons Row */}
                  <div className={styles.interestActionsRow}>
                    <button
                      type="button"
                      className={styles.interestOutlineBtn}
                      onClick={() => handleOpenOppHistory(opp)}
                    >
                      History
                    </button>

                    <button
                      type="button"
                      className={styles.interestOutlineBtn}
                      onClick={() => setActiveOppNote(opp)}
                    >
                      Note
                    </button>

                    {canEditFunnel && opp.allowedTransitions.length > 0 && (
                      <button
                        type="button"
                        className={styles.interestIconBtn}
                        title="Change stage"
                        aria-label="Change stage"
                        onClick={() => handleOpenChangeStage(opp)}
                      >
                        <FontAwesomeIcon icon={faRightLeft} />
                      </button>
                    )}

                    {canEditFunnel && (
                      <>
                        <button
                          type="button"
                          className={styles.interestIconBtn}
                          title="Edit Opportunity"
                          aria-label="Edit Opportunity"
                          onClick={() => handleOpenEditOpp(opp)}
                        >
                          <FontAwesomeIcon icon={faPen} />
                        </button>

                        {(opp.canDelete ?? user?.role === "admin") && (
                          <button
                            type="button"
                            className={`${styles.interestIconBtn} ${styles.interestRemoveBtn}`}
                            title="Delete Opportunity"
                            aria-label="Delete Opportunity"
                            onClick={() => handleRemoveOpportunity(opp)}
                          >
                            <FontAwesomeIcon icon={faTrashCan} />
                          </button>
                        )}

                        <button
                          type="button"
                          className={styles.interestOutlineBtn}
                          style={{ marginLeft: "auto" }}
                          onClick={() => void handleReopenOpportunity(opp)}
                        >
                          <FontAwesomeIcon icon={faRotateLeft} style={{ marginRight: 6 }} />
                          Reopen
                        </button>

                        <button
                          type="button"
                          className={styles.createNewInterestBtn}
                          style={{ marginLeft: 0 }}
                          onClick={() => {
                            const targetLead =
                              leads.find((l) => l.id === opp.leadId) || {
                                id: opp.leadId,
                                name: opp.customerName,
                                initials: opp.initials,
                                type: "Doctor" as const,
                                funnelCount: 1,
                                location: "Clinic",
                                phone: opp.phone,
                                assignedEngineer: opp.assignedEngineer,
                                lastActivity: opp.createdAt,
                              };
                            handleOpenInterestModal(targetLead);
                          }}
                        >
                          Create new interest
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : normalizedQuery && failsOpportunities.length > 0 ? (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No matching Fails opportunities
              </h3>
              <p className={styles.emptyStateDesc}>
                No opportunities matched &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
              <button
                type="button"
                className={styles.actionOutlineBtn}
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>
                No lost opportunities in Fails stage
              </h3>
              <p className={styles.emptyStateDesc}>
                Opportunities marked as closed lost are archived here for
                analytical and re-engagement tracking.
              </p>
            </div>
          )}
        </>
      )}

      {/* ================= STAGE 7: PRODUCTS TAB ================= */}
      {activeStage === "products" && (
        <>
          {/* Subheader */}
          <div className={styles.subHeaderRow}>
            <span className={styles.leadCountText}>
              {normalizedQuery
                ? `Showing ${filteredFunnelProducts.length} of ${funnelProducts.length} products`
                : `${funnelProducts.length} products — the catalog behind every interest and purchase`}
            </span>
          </div>

          {filteredFunnelProducts.length > 0 ? (
            <div className={styles.leadsGrid}>
              {filteredFunnelProducts.map((prod) => (
              <div key={prod.id} className={styles.funnelProductCard}>
                {/* Top Banner with Large Acronym */}
                <div
                  className={styles.productBanner}
                  style={{ backgroundColor: prod.bannerColor }}
                >
                  {prod.acronym}
                </div>

                {/* Card Body */}
                <div className={styles.productCardBody}>
                  <div>
                    {/* Title & Catalog Price */}
                    <div className={styles.productTitleRow}>
                      <div>
                        <h4 className={styles.productName}>{prod.name}</h4>
                        <div className={styles.productModelCode}>
                          {prod.brandModel}
                        </div>
                      </div>

                      {prod.catalogPrice > 0 && (
                        <span className={styles.productStatusAvailable}>
                          EGP {prod.catalogPrice.toLocaleString()}
                        </span>
                      )}
                    </div>

                    {/* Tags: Specializations */}
                    <div
                      className={styles.productTagsRow}
                      style={{ marginTop: 12 }}
                    >
                      {prod.specializations.map((spec) => (
                        <span key={spec} className={styles.productTagPill}>
                          {spec}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Funnel Pipeline Row */}
                  <div>
                    <div className={styles.productPipelineRow}>
                      <span className={styles.pipelinePillGreen}>
                        {prod.inInterestCount} in Interest
                      </span>
                      <span className={styles.pipelinePillGreen}>
                        {prod.demoCount} in Demo
                      </span>
                      <span className={styles.pipelinePillGreen}>
                        {prod.intentCount} in Intent
                      </span>
                      <button
                        type="button"
                        className={styles.pipelinePillRed}
                        style={{ border: "none", cursor: "pointer" }}
                        title="View lost reasons"
                        onClick={() => void handleOpenProductLostReasons(prod)}
                      >
                        {prod.lostCount} lost
                      </button>
                      <span className={styles.pipelinePillGreen}>
                        {prod.purchasedCount} purchased
                      </span>
                    </div>
                    {prod.lastStageChangedByName && (
                      <div
                        style={{
                          fontSize: 11,
                          color: "#64748b",
                          marginTop: 8,
                        }}
                      >
                        State updated by{" "}
                        <strong>{prod.lastStageChangedByName}</strong>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            </div>
          ) : (
            <div className={styles.emptyStateContainer}>
              <h3 className={styles.emptyStateTitle}>No matching products found</h3>
              <p className={styles.emptyStateDesc}>
                No products matched &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
              {normalizedQuery && (
                <button
                  type="button"
                  className={styles.actionOutlineBtn}
                  onClick={() => setSearchQuery("")}
                >
                  Clear search
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* ================= CHANGE STAGE MODAL (media_1795973813644_75a4a53f.png) ================= */}
      {changeStageOpp && (
        <div
          className={styles.modalOverlay}
          onClick={() => setChangeStageOpp(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 540 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Change stage</h2>
                <p className={styles.modalSubtitle}>
                  {changeStageOpp.oppCode} —{" "}
                  {changeStageOpp.customerName} · {changeStageOpp.product}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setChangeStageOpp(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form onSubmit={handleConfirmChangeStage}>
              {/* Radio options driven by allowed_transitions */}
              <div className={styles.stageOptionsList}>
                {(changeStageOpp.allowedTransitions.length > 0
                  ? changeStageOpp.allowedTransitions
                  : defaultAllowedTransitionsForStage(changeStageOpp.backendStage)
                ).map((optionKey) => {
                  const meta = STAGE_OPTION_META[optionKey];
                  const isSelected = selectedStageOption === optionKey;
                  return (
                    <div
                      key={optionKey}
                      className={`${styles.stageOptionCard} ${
                        isSelected ? styles.stageOptionCardSelected : ""
                      }`}
                      onClick={() => setSelectedStageOption(optionKey)}
                    >
                      <div
                        className={`${styles.stageRadioCircle} ${
                          isSelected ? styles.stageRadioCircleSelected : ""
                        }`}
                      >
                        {isSelected && (
                          <div className={styles.stageRadioInnerDot} />
                        )}
                      </div>
                      <div className={styles.stageOptionText}>
                        <span className={styles.stageOptionTitle}>
                          {meta.title}
                        </span>
                        <span className={styles.stageOptionDesc}>
                          {meta.desc}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedStageOption === "lost" && (
                <div className={styles.formContainer} style={{ marginTop: 14 }}>
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>
                      Lost reason <span className={styles.requiredStar}>*</span>
                    </label>
                    <select
                      required
                      className={styles.input}
                      value={changeStageLostReason}
                      onChange={(e) => setChangeStageLostReason(e.target.value)}
                    >
                      <option value="">Select reason...</option>
                      {LOST_REASON_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.formRow}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Lost date</label>
                      <input
                        type="date"
                        className={styles.input}
                        value={changeStageLostDate}
                        onChange={(e) => setChangeStageLostDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Lost notes</label>
                    <textarea
                      rows={3}
                      className={styles.textarea}
                      placeholder="Optional context about why this opportunity failed..."
                      value={changeStageLostNotes}
                      onChange={(e) => setChangeStageLostNotes(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {/* Helper text */}
              <p className={styles.changeStageHelperText}>
                Every stage change is confirmed and recorded in the interest
                history. Available transitions depend on the opportunity&apos;s
                current stage.
              </p>

              {/* Modal Footer */}
              <div className={styles.modalFooter} style={{ marginTop: 20 }}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setChangeStageOpp(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn}>
                  <span>
                    {selectedStageOption === "lost"
                      ? "Confirm Fail"
                      : "Continue"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= CONFIRM STAGE CHANGE (WITH NOTE) MODAL ================= */}
      {stageTransitionModal && (
        <div
          className={styles.modalOverlay}
          onClick={() => setStageTransitionModal(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 520 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Confirm stage change</h2>
                <p className={styles.modalSubtitle}>
                  {stageTransitionModal.opp.oppCode} —{" "}
                  {stageTransitionModal.opp.customerName} · Move to{" "}
                  {STAGE_OPTION_META[stageTransitionModal.toStage].title}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setStageTransitionModal(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form
              onSubmit={handleConfirmStageTransition}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div className={styles.formField}>
                <label className={styles.formLabel}>
                  Stage transition note{" "}
                  <span className={styles.requiredStar}>*</span>
                </label>
                <textarea
                  required
                  className={styles.textarea}
                  placeholder="Explain why the opportunity is moving to this stage..."
                  value={stageTransitionNote}
                  onChange={(e) => setStageTransitionNote(e.target.value)}
                />
              </div>

              <div className={styles.modalFooter} style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setStageTransitionModal(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>Confirm move</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= EDIT OPPORTUNITY MODAL (Fixed Edit) ================= */}
      {editingOpp && (
        <div
          className={styles.modalOverlay}
          onClick={() => setEditingOpp(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 580 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Edit Opportunity</h2>
                <p className={styles.modalSubtitle}>
                  Update opportunity details for {editingOpp.customerName}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setEditingOpp(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form
              onSubmit={handleSaveEditOpp}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div className={styles.formField}>
                <label className={styles.formLabel}>Doctor / Center</label>
                <input
                  type="text"
                  readOnly
                  className={`${styles.input} ${styles.inputReadOnly}`}
                  value={editingOpp.customerName}
                />
              </div>

              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Product</label>
                  <select
                    className={styles.input}
                    value={editOppProduct}
                    onChange={(e) => setEditOppProduct(e.target.value)}
                  >
                    {PRODUCT_OPTIONS.map((prod) => (
                      <option key={prod} value={prod}>
                        {prod}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>Assigned Engineer</label>
                  <input
                    type="text"
                    readOnly
                    className={styles.input}
                    style={{
                      backgroundColor: "#f8fafc",
                      color: "#475569",
                      cursor: "not-allowed",
                    }}
                    value={editOppEngineer || user?.name || ""}
                  />
                </div>
              </div>

              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Phone Number</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={editOppPhone}
                    onChange={(e) => setEditOppPhone(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>Follow-up Note / Date</label>
                  <input
                    type="text"
                    placeholder="e.g. Next week, Nov 10, or —"
                    className={styles.input}
                    value={editOppFollowUp}
                    onChange={(e) => setEditOppFollowUp(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel}>Opportunity Notes</label>
                <textarea
                  className={styles.textarea}
                  value={editOppNote}
                  onChange={(e) => setEditOppNote(e.target.value)}
                />
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setEditingOpp(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= ADD INTEREST MODAL (Image 1) ================= */}
      {interestTargetLead && (
        <div
          className={styles.modalOverlay}
          onClick={() => setInterestTargetLead(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 660 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Add Interest</h2>
                <p className={styles.modalSubtitle}>
                  Creates a new sales opportunity for the selected product — the
                  original lead card stays permanently in the Lead tab.
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setInterestTargetLead(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form onSubmit={handleConfirmInterest}>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                  padding: "4px 0",
                }}
              >
                {/* 1. Selected Doctor / Center */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Selected doctor / center
                  </label>
                  <input
                    type="text"
                    readOnly
                    className={`${styles.input} ${styles.inputReadOnly}`}
                    value={interestTargetLead.name}
                  />
                </div>

                {/* 2. Product and Assigned Engineer 2-Column Row */}
                <div className={styles.formRow}>
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>
                      Product <span className={styles.requiredStar}>*</span>
                    </label>
                    <select
                      required
                      className={styles.input}
                      value={selectedProduct}
                      onChange={(e) =>
                        handleSelectInterestProduct(e.target.value)
                      }
                    >
                      <option value="">Select a product...</option>
                      {PRODUCT_OPTIONS.map((prod) => (
                        <option key={prod} value={prod}>
                          {prod}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Assigned engineer</label>
                    <input
                      type="text"
                      readOnly
                      className={styles.input}
                      style={{
                        backgroundColor: "#f8fafc",
                        color: "#475569",
                        cursor: "not-allowed",
                      }}
                      value={user?.name || assignedEngineer}
                    />
                  </div>
                </div>

                {/* 2b. Initial Price */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Initial Price (EGP){" "}
                    <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    className={styles.input}
                    placeholder="e.g. 1200000"
                    value={initialPrice}
                    onChange={(e) => setInitialPrice(e.target.value)}
                  />
                </div>

                {/* 3. What happened with the customer? */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    What happened with the customer?{" "}
                    <span className={styles.requiredStar}>*</span>
                  </label>
                  <div className={styles.textareaWrapper}>
                    <textarea
                      className={styles.textareaWithMic}
                      placeholder="Describe what happened — context, entry point, potential..."
                      value={customerContext}
                      onChange={(e) => setCustomerContext(e.target.value)}
                    />
                    <VoiceRecorderButton
                      context="opportunities.notes"
                      fieldKey="opportunities.interest_notes"
                      className={styles.micIcon}
                      onTranscript={(t) =>
                        setCustomerContext((prev) => (prev ? `${prev} ${t}` : t))
                      }
                    />
                  </div>

                  {/* Micro-copy below textarea */}
                  <div className={styles.formMicroCopy}>
                    <span>
                      Saved in the card’s history with the Lead → Interest
                      transition.
                    </span>
                    <span>
                      The same doctor or center can have multiple opportunities
                      — one per product.
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className={styles.modalFooter} style={{ marginTop: 20 }}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setInterestTargetLead(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.confirmOpportunityBtn}>
                  <FontAwesomeIcon icon={faArrowTrendUp} />
                  <span>Confirm & Create Opportunity</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= VIEW DETAILS MODAL ================= */}
      {viewingLead && (
        <div
          className={styles.modalOverlay}
          onClick={() => setViewingLead(null)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                
                <div>
                  <h2 className={styles.modalTitle}>{viewingLead.name}</h2>
                  <p className={styles.modalSubtitle}>
                    {viewingLead.type} · Lead Source
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setViewingLead(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div className={styles.detailList}>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Location</span>
                <span className={styles.detailValue}>
                  {viewingLead.location}
                </span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Phone Number</span>
                <span className={styles.detailValue}>{viewingLead.phone}</span>
              </div>
              {viewingLead.notes && (
                <div className={styles.detailRow}>
                  <span className={styles.detailLabel}>Clinical Notes</span>
                  <span className={styles.detailValue}>{viewingLead.notes}</span>
                </div>
              )}
              {viewingLead.doctorsText && (
                <div className={styles.detailRow}>
                  <span className={styles.detailLabel}>Affiliated Doctors</span>
                  <span className={styles.detailValue}>
                    {viewingLead.doctorsText}
                  </span>
                </div>
              )}
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Assigned Engineer</span>
                <span className={styles.detailValue}>
                  {viewingLead.assignedEngineer}
                </span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Activity Status</span>
                <span className={styles.detailValue}>
                  {viewingLead.lastActivity}
                </span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailLabel}>Active Opportunities</span>
                <span
                  className={styles.detailValue}
                  style={{ color: "#059669" }}
                >
                  {viewingLead.funnelCount} active pipeline item(s)
                </span>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setViewingLead(null)}
              >
                Close
              </button>
              <button
                type="button"
                className={styles.saveBtn}
                onClick={() => {
                  const target = viewingLead;
                  setViewingLead(null);
                  handleOpenInterestModal(target);
                }}
              >
                <span>Convert to Interest</span>
                <FontAwesomeIcon icon={faArrowRight} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= HISTORY TIMELINE MODAL ================= */}
      {historyLead && (
        <div
          className={styles.modalOverlay}
          onClick={() => setHistoryLead(null)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Interaction History</h2>
                <p className={styles.modalSubtitle}>
                  {historyLead.name} — Activity log
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setHistoryLead(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div className={styles.historyTimeline}>
              {historyLead.history && historyLead.history.length > 0 ? (
                historyLead.history.map((h, i) => (
                  <div key={i} className={styles.timelineItem}>
                    <div className={styles.timelineDot} />
                    <div className={styles.timelineContent}>
                      <div className={styles.timelineAction}>{h.action}</div>
                      <div className={styles.timelineDate}>
                        {h.date}
                        {h.userName ? ` · Updated by ${h.userName}` : ""}
                      </div>
                      <div className={styles.timelineDesc}>{h.desc}</div>
                    </div>
                  </div>
                ))
              ) : (
                <p style={{ color: "#94a3b8", fontSize: 13 }}>
                  No historical activity logged yet.
                </p>
              )}
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setHistoryLead(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= EDIT LEAD MODAL ================= */}
      {editingLead && (
        <div
          className={styles.modalOverlay}
          onClick={() => setEditingLead(null)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Edit Lead Source</h2>
                <p className={styles.modalSubtitle}>
                  Update CRM details for {editingLead.name}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setEditingLead(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form
              onSubmit={handleSaveEdit}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div className={styles.formField}>
                <label className={styles.formLabel}>Lead / Doctor Name</label>
                <input
                  type="text"
                  required
                  className={styles.input}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel}>Location / Facility</label>
                <input
                  type="text"
                  className={styles.input}
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                />
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel}>Phone Number</label>
                <input
                  type="text"
                  className={styles.input}
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel}>Clinical Notes</label>
                <textarea
                  className={styles.textarea}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setEditingLead(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= NOTE MODAL FOR INTEREST OPPORTUNITY ================= */}
      {activeOppNote && (
        <div
          className={styles.modalOverlay}
          onClick={() => setActiveOppNote(null)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <FontAwesomeIcon
                  icon={faFileLines}
                  style={{ color: "#059669", fontSize: 18 }}
                />
                <div>
                  <h2 className={styles.modalTitle}>Opportunity Note</h2>
                  <p className={styles.modalSubtitle}>
                    {activeOppNote.customerName} · {activeOppNote.product}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setActiveOppNote(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div style={{ padding: "8px 0" }}>
              <div
                style={{
                  backgroundColor: "#f8fafc",
                  padding: "16px",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                  fontSize: "13.5px",
                  color: "#1e293b",
                  lineHeight: 1.6,
                }}
              >
                {activeOppNote.note || "No specific notes recorded."}
              </div>
              <div
                style={{
                  marginTop: 12,
                  fontSize: "12px",
                  color: "#64748b",
                  display: "flex",
                  gap: 16,
                }}
              >
                <span>Created: {activeOppNote.createdAt}</span>
                <span>Engineer: {activeOppNote.assignedEngineer}</span>
              </div>
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setActiveOppNote(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SCHEDULE DEMO MODAL (media_1795976069915_e39642d1.png) ================= */}
      {schedulingDemoOpp && (
        <div
          className={styles.modalOverlay}
          onClick={() => setSchedulingDemoOpp(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 640 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Schedule demo</h2>
                <p className={styles.modalSubtitle}>
                  {schedulingDemoOpp.oppCode} —{" "}
                  {schedulingDemoOpp.customerName} · {schedulingDemoOpp.product}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setSchedulingDemoOpp(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form
              onSubmit={handleConfirmScheduleDemo}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              {schedulingDemoProdAvail.hasActiveDemo && (
                <div
                  style={{
                    padding: "8px 12px",
                    borderRadius: 8,
                    backgroundColor: "#fffbeb",
                    border: "1px solid #fde68a",
                    color: "#92400e",
                    fontSize: 12.5,
                  }}
                >
                  {schedulingDemoProdAvail.nextAvailableDate ? (
                    <>
                      Active demo for <strong>{schedulingDemoOpp.product}</strong>{" "}
                      ends on <strong>{schedulingDemoProdAvail.nextAvailableDate}</strong>.
                      Scheduling on or after this date will automatically be set
                      to <strong>Busy</strong>.
                    </>
                  ) : (
                    <>
                      <strong>{schedulingDemoOpp.product}</strong> is currently
                      scheduled in an active demo.
                    </>
                  )}
                </div>
              )}
              {/* Row 1: Start date & Start time */}
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Start date <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    min={
                      schedulingDemoProdAvail.hasActiveDemo &&
                      schedulingDemoProdAvail.nextAvailableDate
                        ? schedulingDemoProdAvail.nextAvailableDate
                        : undefined
                    }
                    className={styles.input}
                    value={demoStartDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setDemoStartDate(nextStart);
                      setDemoStartDateError(null);
                      if (demoEndDate < nextStart) {
                        setDemoEndDate(nextStart);
                      }
                    }}
                  />
                  {demoStartDateError && (
                    <span style={{ fontSize: 12, color: "#e11d48", marginTop: 4 }}>
                      {demoStartDateError}
                    </span>
                  )}
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>Start time</label>
                  <input
                    type="time"
                    className={styles.input}
                    value={demoStartTime}
                    onChange={(e) => setDemoStartTime(e.target.value)}
                  />
                </div>
              </div>

              {/* Row 2: End date & Demonstrated by */}
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    End date <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    min={demoStartDate || undefined}
                    className={styles.input}
                    value={demoEndDate}
                    onChange={(e) => {
                      setDemoEndDate(e.target.value);
                      setDemoEndDateError(null);
                    }}
                  />
                  {demoEndDateError && (
                    <span style={{ fontSize: 12, color: "#e11d48", marginTop: 4 }}>
                      {demoEndDateError}
                    </span>
                  )}
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>Demonstrated by</label>
                  <input
                    type="text"
                    readOnly
                    className={styles.input}
                    style={{
                      backgroundColor: "#f8fafc",
                      color: "#475569",
                      cursor: "not-allowed",
                    }}
                    value={user?.name || demoDemonstratedBy}
                  />
                </div>
              </div>

              {/* Row 3: Demo location & Priority level */}
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Demo location</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={demoLocation}
                    onChange={(e) => setDemoLocation(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>Priority level</label>
                  <select
                    className={styles.input}
                    value={demoPriority}
                    onChange={(e) => setDemoPriority(e.target.value)}
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>

              {/* Row 4: Notes */}
              <div className={styles.formField}>
                <label className={styles.formLabel}>Notes</label>
                <div className={styles.textareaWrapper}>
                  <textarea
                    className={styles.textareaWithMic}
                    placeholder="Preparation, attendees, devices to bring..."
                    value={demoNotes}
                    onChange={(e) => setDemoNotes(e.target.value)}
                  />
                  <VoiceRecorderButton
                    context="opportunities.notes"
                    fieldKey="opportunities.demo_notes"
                    className={styles.micIcon}
                    onTranscript={(t) =>
                      setDemoNotes((prev) => (prev ? `${prev} ${t}` : t))
                    }
                  />
                </div>
              </div>

              <div className={styles.modalFooter} style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setSchedulingDemoOpp(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveAndMoveToDemoBtn}>
                  <FontAwesomeIcon icon={faVideo} />
                  <span>Save & move to Demo</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= DEMO OUTCOME MODAL ================= */}
      {recordOutcomeOpp && (
        <div
          className={styles.modalOverlay}
          onClick={() => setRecordOutcomeOpp(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 620 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Demo outcome</h2>
                <p className={styles.modalSubtitle}>
                  {recordOutcomeOpp.oppCode} — {recordOutcomeOpp.customerName} ·{" "}
                  {recordOutcomeOpp.product}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setRecordOutcomeOpp(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form onSubmit={handleSaveOutcome}>
              {/* 3 Outcome Cards */}
              <div className={styles.outcomeCardsRow}>
                <div
                  className={`${styles.outcomeCard} ${
                    selectedOutcome === "ready"
                      ? styles.outcomeCardSelected
                      : ""
                  }`}
                  onClick={() => setSelectedOutcome("ready")}
                >
                  <div className={styles.outcomeCardTitle}>
                    Interested — ready to buy
                  </div>
                  <div className={styles.outcomeCardDesc}>
                    Customer is convinced and wants to proceed to Intent / negotiation.
                  </div>
                </div>

                <div
                  className={`${styles.outcomeCard} ${
                    selectedOutcome === "not"
                      ? styles.outcomeCardSelected
                      : ""
                  }`}
                  onClick={() => setSelectedOutcome("not")}
                >
                  <div className={styles.outcomeCardTitle}>Not interested</div>
                  <div className={styles.outcomeCardDesc}>
                    Customer declines the product — a rejection reason is
                    required.
                  </div>
                </div>

                <div
                  className={`${styles.outcomeCard} ${
                    selectedOutcome === "more"
                      ? styles.outcomeCardSelected
                      : ""
                  }`}
                  onClick={() => setSelectedOutcome("more")}
                >
                  <div className={styles.outcomeCardTitle}>
                    Needs more time
                  </div>
                  <div className={styles.outcomeCardDesc}>
                    Still considering — a follow-up date is required.
                  </div>
                </div>
              </div>

              {/* Customer Feedback */}
              <div className={styles.formField} style={{ marginTop: 16 }}>
                <label className={styles.formLabel}>Customer feedback</label>
                <div className={styles.textareaWrapper}>
                  <textarea
                    className={styles.textareaWithMic}
                    style={{ minHeight: 80 }}
                    placeholder="What did the customer say after the demonstration?"
                    value={customerFeedback}
                    onChange={(e) => setCustomerFeedback(e.target.value)}
                  />
                  <VoiceRecorderButton
                    context="opportunities.notes"
                    fieldKey="opportunities.demo_feedback"
                    className={styles.micIcon}
                    onTranscript={(t) =>
                      setCustomerFeedback((prev) => (prev ? `${prev} ${t}` : t))
                    }
                  />
                </div>
              </div>

              {/* Conditional Fields: NOT INTERESTED */}
              {selectedOutcome === "not" && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                    marginTop: 14,
                  }}
                >
                  <div className={styles.formRow}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>
                        Lost reason <span className={styles.requiredStar}>*</span>
                      </label>
                      <select
                        required
                        className={styles.input}
                        value={outcomeLostReason}
                        onChange={(e) => setOutcomeLostReason(e.target.value)}
                      >
                        <option value="">Select a reason...</option>
                        <option value="Price / Budget constraint">
                          Price / Budget constraint
                        </option>
                        <option value="Chose competitor">Chose competitor</option>
                        <option value="Project postponed / cancelled">
                          Project postponed / cancelled
                        </option>
                        <option value="Technical incompatibility">
                          Technical incompatibility
                        </option>
                        <option value="No response / Lead went cold">
                          No response / Lead went cold
                        </option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Lost date</label>
                      <input
                        type="date"
                        className={styles.input}
                        value={outcomeLostDate}
                        onChange={(e) => setOutcomeLostDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Additional notes</label>
                    <div className={styles.inputWrapper}>
                      <input
                        type="text"
                        className={styles.inputWithMic}
                        placeholder="Context for the lost report..."
                        value={outcomeLostNotes}
                        onChange={(e) => setOutcomeLostNotes(e.target.value)}
                      />
                      <VoiceRecorderButton
                        context="opportunities.notes"
                        fieldKey="opportunities.lost_notes_outcome"
                        className={styles.inputMicIcon}
                        onTranscript={(t) =>
                          setOutcomeLostNotes((prev) => (prev ? `${prev} ${t}` : t))
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Conditional Fields: NEEDS MORE TIME */}
              {selectedOutcome === "more" && (
                <div style={{ marginTop: 14 }}>
                  <div className={styles.formRow}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>
                        Next follow-up date{" "}
                        <span className={styles.requiredStar}>*</span>
                      </label>
                      <input
                        type="date"
                        required
                        className={styles.input}
                        value={outcomeNextFollowUpDate}
                        onChange={(e) =>
                          setOutcomeNextFollowUpDate(e.target.value)
                        }
                      />
                    </div>

                    <div className={styles.formField}>
                      <label className={styles.formLabel}>
                        Keep opportunity in
                      </label>
                      <select
                        className={styles.input}
                        value={outcomeKeepIn}
                        onChange={(e) =>
                          setOutcomeKeepIn(
                            e.target.value === "interest" ? "interest" : "demo"
                          )
                        }
                      >
                        <option value="demo">Keep in Demo</option>
                        <option value="interest">Return to Interest</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className={styles.modalFooter} style={{ marginTop: 20 }}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setRecordOutcomeOpp(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveOutcomeBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>Save outcome</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      
      {/* ================= VIEW INVOICE MODAL (Purchase Stage) ================= */}
      {viewingInvoiceOpp && (
        <div
          className={styles.modalOverlay}
          onClick={() => setViewingInvoiceOpp(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 560 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Invoice Summary</h2>
                <p className={styles.modalSubtitle}>
                  {viewingInvoiceOpp.invoiceCode || viewingInvoiceOpp.oppCode} · Commercial
                  Record
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setViewingInvoiceOpp(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div
              className={styles.purchaseDetailsList}
              style={{ margin: "16px 0" }}
            >
              <div className={styles.purchaseDetailRow}>
                <span className={styles.purchaseDetailLabel}>
                  Customer / Facility
                </span>
                <span className={styles.purchaseDetailValue}>
                  {viewingInvoiceOpp.customerName}
                </span>
              </div>
              <div className={styles.purchaseDetailRow}>
                <span className={styles.purchaseDetailLabel}>Product</span>
                <span className={styles.purchaseDetailValue}>
                  {viewingInvoiceOpp.product}
                </span>
              </div>
              <div className={styles.purchaseDetailRow}>
                <span className={styles.purchaseDetailLabel}>Invoice Number</span>
                <span className={styles.purchaseDetailValue}>
                  {viewingInvoiceOpp.invoiceCode || "—"}
                </span>
              </div>
              <div className={styles.purchaseDetailRow}>
                <span className={styles.purchaseDetailLabel}>Purchase Date</span>
                <span className={styles.purchaseDetailValue}>
                  {viewingInvoiceOpp.purchaseDate || "—"}
                </span>
              </div>
              <div className={styles.purchaseDetailRow}>
                <span className={styles.purchaseDetailLabel}>Total Amount</span>
                <span
                  className={styles.purchaseDetailValue}
                  style={{ color: "#059669" }}
                >
                  {viewingInvoiceOpp.totalAmount || viewingInvoiceOpp.dealValue || "—"}
                </span>
              </div>
              <div className={styles.purchaseDetailRow}>
                <span className={styles.purchaseDetailLabel}>Payment Status</span>
                <span className={styles.purchaseDetailValue}>
                  {viewingInvoiceOpp.paymentStatus === "Paid"
                    ? "Paid in Full"
                    : "Installments (Partial Paid)"}
                </span>
              </div>
              <div className={styles.purchaseDetailRow}>
                <span className={styles.purchaseDetailLabel}>
                  Assigned Engineer
                </span>
                <span className={styles.purchaseDetailValue}>
                  {viewingInvoiceOpp.assignedEngineer}
                </span>
              </div>
            </div>

            <div className={styles.modalFooter} style={{ marginTop: 20 }}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setViewingInvoiceOpp(null)}
              >
                Close
              </button>
              <a
                href="/sales"
                className={styles.saveBtn}
                style={{ textDecoration: "none" }}
              >
                <span>Open in Sales Module</span>
                <FontAwesomeIcon icon={faArrowRight} />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ================= PRODUCT LOST REASONS MODAL ================= */}
      {viewingProductLost && (
        <div
          className={styles.modalOverlay}
          onClick={() => setViewingProductLost(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 580 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>
                  Lost Reasons — {viewingProductLost.product.name}
                </h2>
                <p className={styles.modalSubtitle}>
                  {viewingProductLost.product.brandModel} ·{" "}
                  {viewingProductLost.product.lostCount} lost opportunities
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setViewingProductLost(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            {viewingProductLost.loading && viewingProductLost.items.length === 0 ? (
              <div style={{ padding: "20px 0", textAlign: "center", color: "#64748b" }}>
                Loading lost reasons...
              </div>
            ) : viewingProductLost.items.length === 0 ? (
              <div style={{ padding: "20px 0", textAlign: "center", color: "#64748b", fontSize: 13.5 }}>
                No lost reason entries recorded for this product yet.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: "55vh", overflowY: "auto" }}>
                {viewingProductLost.items.map((item, idx) => (
                  <div
                    key={`${item.opportunityId || idx}`}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 10,
                      border: "1px solid #fecdd3",
                      backgroundColor: "#fff1f2",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 13.5, color: "#9f1239" }}>
                        {item.lostReasonLabel}
                      </strong>
                      {item.lostDate && (
                        <span style={{ fontSize: 11.5, color: "#64748b" }}>
                          {item.lostDate}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: "#334155", fontWeight: 600 }}>
                      {item.leadName}
                      {item.code ? ` (${item.code})` : ""}
                    </div>
                    {item.lostNotes && (
                      <div style={{ fontSize: 12.5, color: "#475569", lineHeight: 1.45 }}>
                        {item.lostNotes}
                      </div>
                    )}
                    {item.writtenByName && (
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        Written by <strong>{item.writtenByName}</strong>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className={styles.modalFooter} style={{ marginTop: 18 }}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setViewingProductLost(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
