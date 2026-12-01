"use client";

import React, { useState, useEffect } from "react";
import styles from "./funnel.module.css";
import {
  ApiRequestError,
  emitToast,
  funnelService,
  generateIdempotencyKey,
  mapFunnelProductFromApi,
  mapLeadFromApi,
  mapLostReasonToApi,
  mapOpportunityFromApi,
  mapTaskPriorityToApi,
  opportunitiesService,
  productsService,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useVoice } from "@/context/VoiceContext";
import VoiceRecorderButton from "./../_Components/VoiceRecorderButton/VoiceRecorderButton";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faFilter,
  faLocationDot,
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
}

export interface LeadItem {
  id: string;
  name: string;
  initials: string;
 
  type: LeadType;
  funnelCount: number;
  location: string;
  phone: string;
  notes?: string;
  doctorsText?: string;
  assignedEngineer: string;
  lastActivity: string;
  history?: HistoryItem[];
}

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
  stage: "interest" | "consideration" | "intent" | "purchase" | "fails";
  note: string;
  createdAt: string;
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

// Initial 14 leads matching CRM database & reference screenshot
const INITIAL_LEADS: LeadItem[] = [
  {
    id: "lead-1",
    name: "Dr. Amira Shawky",
    initials: "AS",
    type: "Doctor",
    funnelCount: 1,
    location: "Magrabi Eye Center — Heliopolis",
    phone: "+20 101 448 9021",
    notes: "Interested in OCT angiography features.",
    assignedEngineer: "Ahmed Mahmoud",
    lastActivity: "Last activity Oct 27",
    history: [
      {
        date: "Oct 27, 2026",
        action: "Phone Call",
        desc: "Discussed OCT-A scan speed and clinical trial data.",
      },
      {
        date: "Oct 20, 2026",
        action: "Center Visit",
        desc: "Met during morning clinic at Magrabi Heliopolis.",
      },
    ],
  },
  {
    id: "lead-2",
    name: "Al Watany Eye Hospital",
    initials: "AW",
    type: "Private Hospital",
    funnelCount: 1,
    location: "31 Gameat El-Dowal, Mohandessin - Giza",
    phone: "+20 23 348 2210",
    doctorsText: "Dr. Nourhan Kamal, Dr. Mona...",
    assignedEngineer: "Ahmed Mahmoud",
    lastActivity: "Last activity Oct 26",
    history: [
      {
        date: "Oct 26, 2026",
        action: "Demo Completed",
        desc: "Completed demonstration for NovaVision OCT-V8.",
      },
    ],
  },
  {
    id: "lead-3",
    name: "Magrabi Eye Center — Heliopolis",
    initials: "ME",
    type: "Private Eye Center",
    funnelCount: 2,
    location: "12 El-Merghany St., Heliopolis - Cairo",
    phone: "+20 22 417 5560",
    doctorsText: "Dr. Hossam El-Din Tarek, ...",
    assignedEngineer: "Ahmed Mahmoud",
    lastActivity: "Last activity Oct 26",
    history: [
      {
        date: "Oct 25, 2026",
        action: "Interest Logged",
        desc: "Biometry suite for cataract clinic.",
      },
    ],
  },
  {
    id: "lead-4",
    name: "Dr. Hossam El-Din Tarek",
    initials: "HT",
    type: "Doctor",
    funnelCount: 1,
    location: "Magrabi Eye Center — Heliopolis",
    phone: "+20 100 771 2345",
    notes: "Key opinion leader. Prefers morning visits.",
    assignedEngineer: "Ahmed Mahmoud",
    lastActivity: "Last activity Oct 24",
    history: [
      {
        date: "Oct 24, 2026",
        action: "Quotation Sent",
        desc: "Sent quotation QT-2026-118 for PhacoSurg Pro X.",
      },
    ],
  },
  {
    id: "lead-5",
    name: "Dr. Tarek Mounir",
    initials: "TM",
    type: "Doctor",
    funnelCount: 1,
    location: "Magrabi Eye Center — Heliopolis",
    phone: "+20 111 208 6473",
    notes: "Also lectures at Cairo University.",
    assignedEngineer: "Ahmed Mahmoud",
    lastActivity: "Last activity Oct 24",
  },
  {
    id: "lead-6",
    name: "Dr. Khaled El-Ansari",
    initials: "KA",
    type: "Doctor",
    funnelCount: 1,
    location: "Dar El Oyoun",
    phone: "+20 102 774 3316",
    notes: "High surgical throughput; values fast service.",
    assignedEngineer: "Ahmed Mahmoud",
    lastActivity: "Last activity Oct 23",
  },
  {
    id: "lead-7",
    name: "Dar El Oyoun Hospital",
    initials: "DO",
    type: "Private Hospital",
    funnelCount: 1,
    location: "Dokki, Giza",
    phone: "+20 23 762 1000",
    assignedEngineer: "Dina Samir",
    lastActivity: "Last activity Oct 22",
  },
  {
    id: "lead-8",
    name: "Dr. Nourhan Kamal",
    initials: "NK",
    type: "Doctor",
    funnelCount: 1,
    location: "Al Watany Eye Hospital",
    phone: "+20 109 883 4421",
    assignedEngineer: "Ahmed Mahmoud",
    lastActivity: "Last activity Oct 21",
  },
  {
    id: "lead-9",
    name: "Cleopatra Hospital Eye Center",
    initials: "CH",
    type: "Private Hospital",
    funnelCount: 1,
    location: "Heliopolis, Cairo",
    phone: "+20 22 414 3931",
    assignedEngineer: "Omar Tarek",
    lastActivity: "Last activity Oct 20",
  },
  {
    id: "lead-10",
    name: "Dr. Mona Abdel-Rahman",
    initials: "MA",
    type: "Doctor",
    funnelCount: 1,
    location: "Cairo University Hospital",
    phone: "+20 106 554 1122",
    assignedEngineer: "Dina Samir",
    lastActivity: "Last activity Oct 19",
  },
  {
    id: "lead-11",
    name: "As-Salam International Hospital",
    initials: "SI",
    type: "Private Hospital",
    funnelCount: 1,
    location: "Maadi, Cairo",
    phone: "+20 22 524 0250",
    assignedEngineer: "Khaled Hassan",
    lastActivity: "Last activity Oct 18",
  },
  {
    id: "lead-12",
    name: "Dr. Sherif Zaki",
    initials: "SZ",
    type: "Doctor",
    funnelCount: 1,
    location: "Eye Consultants Center",
    phone: "+20 100 123 9876",
    assignedEngineer: "Omar Tarek",
    lastActivity: "Last activity Oct 17",
  },
  {
    id: "lead-13",
    name: "Eye Consultants Center",
    initials: "EC",
    type: "Private Eye Center",
    funnelCount: 1,
    location: "New Cairo",
    phone: "+20 22 810 5000",
    assignedEngineer: "Omar Tarek",
    lastActivity: "Last activity Oct 16",
  },
  {
    id: "lead-14",
    name: "Dr. Dina Farouk",
    initials: "DF",
    type: "Doctor",
    funnelCount: 1,
    location: "Al Mashreq Eye Center",
    phone: "+20 101 998 7765",
    assignedEngineer: "Khaled Hassan",
    lastActivity: "Last activity Oct 15",
  },
];

// Available company products
const PRODUCT_OPTIONS = [
  "NovaVision OCT-V8",
  "PhacoSurg Pro X",
  "RetinaCam Duo",
  "UltraScan Biometer",
  "ClearLine Perimeter",
  "SlideKerat Topographer",
  "Phaco Tips & Cartridges Pack",
  "YAG Laser Vitreolysis Unit",
];

// Available engineers
const ENGINEER_OPTIONS = [
  "Ahmed Mahmoud (you)",
  "Dina Samir",
  "Omar Tarek",
  "Khaled Hassan",
];

export interface FunnelProductItem {
  id: string;
  name: string;
  brandModel: string;
  acronym: string;
  bannerColor: string;
  status: "Available" | "Demo unit" | "Archived";
  specializations: string[];
  stockCount: number;
  installedCount: number;
  inInterestCount: number;
  lostCount: number;
  purchasedCount: number;
}

const INITIAL_FUNNEL_PRODUCTS: FunnelProductItem[] = [
  {
    id: "prod-1",
    name: "NovaVision OCT-V8",
    brandModel: "NovaVision · OCT-V8",
    acronym: "NO",
    bannerColor: "#0d9488",
    status: "Available",
    specializations: ["Retina", "Glaucoma"],
    stockCount: 6,
    installedCount: 4,
    inInterestCount: 0,
    lostCount: 1,
    purchasedCount: 0,
  },
  {
    id: "prod-2",
    name: "PhacoSurg Pro X",
    brandModel: "NovaVision · PSX-2",
    acronym: "PPX",
    bannerColor: "#7c3aed",
    status: "Available",
    specializations: ["Cataract"],
    stockCount: 5,
    installedCount: 3,
    inInterestCount: 0,
    lostCount: 0,
    purchasedCount: 0,
  },
  {
    id: "prod-3",
    name: "RetinaCam Duo",
    brandModel: "NovaVision · RCD-2",
    acronym: "RD",
    bannerColor: "#d97706",
    status: "Available",
    specializations: ["Retina"],
    stockCount: 4,
    installedCount: 2,
    inInterestCount: 0,
    lostCount: 0,
    purchasedCount: 1,
  },
  {
    id: "prod-4",
    name: "UltraScan Biometer",
    brandModel: "OptoMed · USB-11",
    acronym: "UB",
    bannerColor: "#0f766e",
    status: "Available",
    specializations: ["Cataract"],
    stockCount: 3,
    installedCount: 2,
    inInterestCount: 0,
    lostCount: 0,
    purchasedCount: 1,
  },
  {
    id: "prod-5",
    name: "ClearLine Perimeter",
    brandModel: "ClearLine · CLP-9",
    acronym: "CP",
    bannerColor: "#8b5cf6",
    status: "Available",
    specializations: ["Glaucoma"],
    stockCount: 2,
    installedCount: 1,
    inInterestCount: 0,
    lostCount: 0,
    purchasedCount: 0,
  },
  {
    id: "prod-6",
    name: "SlideKerat Topographer",
    brandModel: "Keratek · SK-7",
    acronym: "ST",
    bannerColor: "#d97706",
    status: "Demo unit",
    specializations: ["Refraction"],
    stockCount: 1,
    installedCount: 0,
    inInterestCount: 0,
    lostCount: 0,
    purchasedCount: 0,
  },
  {
    id: "prod-7",
    name: "Phaco Tips & Cartridges Pack",
    brandModel: "NovaVision · PT-200",
    acronym: "PT&",
    bannerColor: "#334155",
    status: "Available",
    specializations: ["Cataract"],
    stockCount: 40,
    installedCount: 0,
    inInterestCount: 0,
    lostCount: 0,
    purchasedCount: 0,
  },
  {
    id: "prod-8",
    name: "YAG Laser Vitreolysis Unit",
    brandModel: "LaserOne · YV-5",
    acronym: "YLV",
    bannerColor: "#e11d48",
    status: "Archived",
    specializations: ["Others"],
    stockCount: 0,
    installedCount: 0,
    inInterestCount: 0,
    lostCount: 0,
    purchasedCount: 0,
  },
];

interface SalesFunnelPageProps {
  initialStage?: FunnelStage;
}

export default function SalesFunnelPage({
  initialStage = "lead",
}: SalesFunnelPageProps) {
  const { lookups } = useAuth();
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [funnelProducts, setFunnelProducts] = useState<FunnelProductItem[]>([]);
  const [activeStage, setActiveStage] = useState<FunnelStage>(initialStage);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  // Opportunities list (for Interest, Consideration, Intent, Purchase, Fails)
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      funnelService.leads({ per_page: 50 }),
      opportunitiesService.list({ per_page: 50 }),
      productsService.list({ per_page: 50 }),
    ])
      .then(([leadsRes, oppRes, prodRes]) => {
        if (!active) return;
        const leadRows = Array.isArray(leadsRes.data) ? leadsRes.data : [];
        const oppRows = Array.isArray(oppRes.data) ? oppRes.data : [];
        const prodRows = Array.isArray(prodRes.data) ? prodRes.data : [];
        setLeads(leadRows.map((l) => mapLeadFromApi(l as Record<string, unknown>)));
        setOpportunities(
          oppRows.map((o, idx) => mapOpportunityFromApi(o as Record<string, unknown>, idx))
        );
        setFunnelProducts(
          prodRows.map((p, idx) =>
            mapFunnelProductFromApi(p as Record<string, unknown>, idx)
          )
        );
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
    return resumePendingForTargetType(
      "opportunity",
      (targetId) => {
        setOpportunities((prev) =>
          prev.map((o) =>
            o.id === targetId && !o.note
              ? { ...o, note: "Transcribing voice note..." }
              : o
          )
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await opportunitiesService.get(targetId);
          const freshText =
            String(latest.data?.notes ?? latest.data?.lost_notes ?? "").trim() ||
            transcript;
          setOpportunities((prev) =>
            prev.map((o) => (o.id === targetId ? { ...o, note: freshText } : o))
          );
        } catch {
          setOpportunities((prev) =>
            prev.map((o) => (o.id === targetId ? { ...o, note: transcript } : o))
          );
        }
      }
    );
  }, [resumePendingForTargetType]);

  // Stage Counts
  const interestOpportunities = opportunities.filter((o) => o.stage === "interest");
  const interestCount = interestOpportunities.length;
  const considerationOpportunities = opportunities.filter((o) => o.stage === "consideration");
  const considerationCount = considerationOpportunities.length;
  const intentOpportunities = opportunities.filter((o) => o.stage === "intent");
  const intentCount = intentOpportunities.length;
  const purchaseOpportunities = opportunities.filter((o) => o.stage === "purchase");
  const purchaseCount = purchaseOpportunities.length;
  const failsOpportunities = opportunities.filter((o) => o.stage === "fails");
  const failsCount = failsOpportunities.length;
  const productsCount = funnelProducts.length;

  // Modals for Leads
  const [viewingLead, setViewingLead] = useState<LeadItem | null>(null);
  const [historyLead, setHistoryLead] = useState<LeadItem | null>(null);
  const [editingLead, setEditingLead] = useState<LeadItem | null>(null);

  // Add Interest Modal (Image 1)
  const [interestTargetLead, setInterestTargetLead] = useState<LeadItem | null>(
    null
  );
  const [selectedProduct, setSelectedProduct] = useState("");
  const [assignedEngineer, setAssignedEngineer] = useState("Ahmed Mahmoud (you)");
  const [customerContext, setCustomerContext] = useState("");

  // Modals for Interest Opportunities
  const [activeOppNote, setActiveOppNote] = useState<OpportunityItem | null>(null);

  // Schedule Demo Modal (media_1795976069915_e39642d1.png)
  const [schedulingDemoOpp, setSchedulingDemoOpp] =
    useState<OpportunityItem | null>(null);
  const [demoStartDate, setDemoStartDate] = useState("2026-10-27");
  const [demoStartTime, setDemoStartTime] = useState("");
  const [demoEndDate, setDemoEndDate] = useState("");
  const [demoDemonstratedBy, setDemoDemonstratedBy] = useState("Ahmed Mahmoud");
  const [demoLocation, setDemoLocation] = useState("");
  const [demoPriority, setDemoPriority] = useState("Medium");
  const [demoNotes, setDemoNotes] = useState("");

  // Mark as Lost Modal (media_1795976067446_b0a9023a.png)
  const [markAsLostOpp, setMarkAsLostOpp] = useState<OpportunityItem | null>(
    null
  );
  const [lostReason, setLostReason] = useState("");
  const [lostDate, setLostDate] = useState("2026-10-27");
  const [lostNotes, setLostNotes] = useState("");

  // Change Stage Modal (Matching media_1795973813644_75a4a53f.png)
  const [changeStageOpp, setChangeStageOpp] = useState<OpportunityItem | null>(
    null
  );
  const [selectedStageOption, setSelectedStageOption] = useState<
    "demo" | "purchase" | "fail"
  >("purchase");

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
    "interested" | "not_interested" | "needs_time"
  >("interested");
  const [customerFeedback, setCustomerFeedback] = useState("");
  // Additional fields for "Not interested"
  const [outcomeLostReason, setOutcomeLostReason] = useState("");
  const [outcomeLostDate, setOutcomeLostDate] = useState("2026-10-27");
  const [outcomeLostNotes, setOutcomeLostNotes] = useState("");
  // Additional fields for "Needs more time"
  const [outcomeNextFollowUpDate, setOutcomeNextFollowUpDate] = useState("");
  const [outcomeKeepIn, setOutcomeKeepIn] = useState("Keep in Demo");

  // View Invoice Modal (Purchase Stage)
  const [viewingInvoiceOpp, setViewingInvoiceOpp] =
    useState<OpportunityItem | null>(null);

  // Open Lead Edit
  const handleOpenEdit = (lead: LeadItem) => {
    setEditingLead(lead);
    setEditName(lead.name);
    setEditLocation(lead.location);
    setEditPhone(lead.phone);
    setEditNotes(lead.notes || "");
  };

  // Save Lead Edit
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLead) return;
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
  };

  // Open "Add Interest" Modal (Image 1)
  const handleOpenInterestModal = (lead: LeadItem) => {
    setInterestTargetLead(lead);
    setSelectedProduct("");
    setAssignedEngineer("Ahmed Mahmoud (you)");
    setCustomerContext("");
  };

  // Confirm & Create Opportunity in Interest Stage
  const handleConfirmInterest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interestTargetLead) return;

    if (!selectedProduct) {
      alert("Please select a product.");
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
                ...(voiceId ? { voice_transcription_id: voiceId } : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setOpportunities((prev) =>
                prev.map((o) => (o.id === id ? { ...o, note: finalText } : o))
              );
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
      interestTargetLead.id.startsWith("doctor-") ||
      interestTargetLead.type === "Doctor";
    const numericLeadId = Number(interestTargetLead.id.replace(/^(doctor|center|lead)-/, "")) || 1;
    const productId = resolveLookupId(
      lookups?.products as Array<Record<string, unknown>> | undefined,
      selectedProduct,
      1
    );
    const engineerId = resolveLookupId(
      lookups?.engineers as Array<Record<string, unknown>> | undefined,
      cleanEngineer,
      0
    );

    try {
      const res = await opportunitiesService.create({
        lead_type: isDoctorLead ? "doctor" : "center",
        lead_id: numericLeadId,
        product_id: productId,
        engineer_id: engineerId > 0 ? engineerId : undefined,
        notes: existingContext || null,
        ...(transcriptionId ? { voice_transcription_id: transcriptionId } : {}),
      });

      savedId = String(res.data?.id ?? "");
      resolveTargetId(savedId);
      const newOpportunity: OpportunityItem = {
        id: savedId,
        oppCode: String(res.data?.opp_code ?? `OPP-${1050 + opportunities.length}`),
        leadId: interestTargetLead.id,
        customerName: interestTargetLead.name,
        initials: interestTargetLead.initials,
        phone: interestTargetLead.phone,
        product: selectedProduct,
        assignedEngineer: cleanEngineer,
        followUpDate: "—",
        stage: "interest",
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

      setOpportunities((prev) => [newOpportunity, ...prev]);
      setInterestTargetLead(null);
      setActiveStage("interest");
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
    const parentLead = leads.find((l) => l.id === opp.leadId);
    if (parentLead) {
      setHistoryLead(parentLead);
    } else {
      setHistoryLead({
        id: opp.id,
        name: opp.customerName,
        initials: opp.initials,
       
        type: "Doctor",
        funnelCount: 1,
        location: "Clinic",
        phone: opp.phone,
        assignedEngineer: opp.assignedEngineer,
        lastActivity: opp.createdAt,
        history: [
          {
            date: opp.createdAt,
            action: "Lead → Interest",
            desc: opp.note,
          },
        ],
      });
    }
  };

  // Open Change Stage Modal (media_1795973813644_75a4a53f.png)
  const handleOpenChangeStage = (opp: OpportunityItem) => {
    setChangeStageOpp(opp);
    setSelectedStageOption("purchase");
  };

  // Open Schedule Demo Modal (media_1795976069915_e39642d1.png)
  const handleOpenScheduleDemo = (opp: OpportunityItem) => {
    setSchedulingDemoOpp(opp);
    setDemoStartDate("2026-10-27");
    setDemoStartTime("");
    setDemoEndDate("");
    setDemoDemonstratedBy(
      opp.assignedEngineer.includes("(you)")
        ? opp.assignedEngineer.replace(" (you)", "")
        : opp.assignedEngineer || "Ahmed Mahmoud"
    );
    const parentLead = leads.find((l) => l.id === opp.leadId);
    setDemoLocation(parentLead?.location || "Magrabi Eye Center — Heliopolis");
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
                ...(voiceId ? { voice_transcription_id: voiceId } : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setOpportunities((prev) =>
                prev.map((o) => (o.id === id ? { ...o, note: finalText } : o))
              );
            },
          });
        },
        { targetType: "opportunity", targetField: "notes" }
      );

    try {
      const demoEngId = resolveLookupId(
        lookups?.engineers as Array<Record<string, unknown>> | undefined,
        demoDemonstratedBy,
        0
      );
      await opportunitiesService.scheduleDemo(oppId, {
        engineer_id: demoEngId > 0 ? demoEngId : undefined,
        start_date: demoStartDate,
        start_time: demoStartTime || null,
        end_date: demoEndDate || null,
        location: demoLocation || null,
        priority: mapTaskPriorityToApi(demoPriority),
        notes: existingDemoNotes || null,
        move_to_demo: true,
        ...(transcriptionId ? { voice_transcription_id: transcriptionId } : {}),
      });
      resolveTargetId(oppId);

      setOpportunities((prev) =>
        prev.map((o) =>
          o.id === oppId
            ? {
                ...o,
                stage: "consideration",
                followUpDate: demoStartDate,
                ...(hasPendingVoice && !existingDemoNotes
                  ? { note: "Transcribing voice note..." }
                  : {}),
              }
            : o
        )
      );

      setSchedulingDemoOpp(null);
      emitToast("success", "Demo scheduled.");
    } catch (err) {
      rejectTarget();
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to schedule demo."
      );
    }
  };

  // Open Mark as Lost Modal (media_1795976067446_b0a9023a.png)
  const handleOpenMarkAsLost = (opp: OpportunityItem) => {
    setMarkAsLostOpp(opp);
    setLostReason("");
    setLostDate("2026-10-27");
    setLostNotes("");
  };

  // Confirm Mark as Lost
  const handleConfirmMarkAsLost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!markAsLostOpp) return;

    if (!lostReason) {
      alert("Please select a lost reason.");
      return;
    }

    const oppId = markAsLostOpp.id;
    const existingLostNotes = lostNotes.trim();
    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "opportunities.lost_notes",
        async (transcript, tid) => {
          const merged = existingLostNotes ? `${existingLostNotes} ${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: oppId,
            transcript: merged,
            transcriptionId: tid,
            fetchRecord: (id) => opportunitiesService.get(id),
            extractText: (data) => String(data.lost_notes ?? data.notes ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              opportunitiesService.update(id, {
                notes: finalText,
                ...(voiceId ? { voice_transcription_id: voiceId } : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setOpportunities((prev) =>
                prev.map((o) =>
                  o.id === id ? { ...o, note: `Lost: ${lostReason} - ${finalText}` } : o
                )
              );
            },
          });
        },
        { targetType: "opportunity", targetField: "lost_notes" }
      );

    const displayNote = existingLostNotes
      ? `${markAsLostOpp.note ? markAsLostOpp.note + " | " : ""}Lost: ${lostReason} - ${existingLostNotes}`
      : hasPendingVoice
        ? `Lost: ${lostReason} - Transcribing voice note...`
        : `${markAsLostOpp.note ? markAsLostOpp.note + " | " : ""}Lost: ${lostReason}`;

    try {
      await opportunitiesService.markLost(oppId, {
        lost_reason: mapLostReasonToApi(lostReason),
        lost_date: lostDate || null,
        lost_notes: existingLostNotes || null,
        ...(transcriptionId ? { voice_transcription_id: transcriptionId } : {}),
      });
      resolveTargetId(oppId);

      setOpportunities((prev) =>
        prev.map((o) =>
          o.id === oppId
            ? {
                ...o,
                stage: "fails",
                followUpDate: "Closed Lost",
                failStageFrom: o.stage.charAt(0).toUpperCase() + o.stage.slice(1),
                failStatus: "Lost",
                note: displayNote,
              }
            : o
        )
      );

      setMarkAsLostOpp(null);
      emitToast("success", "Opportunity marked as lost.");
    } catch (err) {
      rejectTarget();
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to mark opportunity as lost."
      );
    }
  };

  // Confirm Change Stage
  const handleConfirmChangeStage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeStageOpp) return;

    const opp = changeStageOpp;
    setChangeStageOpp(null);

    if (selectedStageOption === "demo") {
      // Open Schedule Demo modal
      handleOpenScheduleDemo(opp);
    } else if (selectedStageOption === "fail") {
      // Open Mark as Lost modal
      handleOpenMarkAsLost(opp);
    } else if (selectedStageOption === "purchase") {
      const today = new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

      // Move to purchase
      setOpportunities((prev) =>
        prev.map((o) =>
          o.id === opp.id
            ? {
                ...o,
                stage: "purchase",
                followUpDate: "Purchased",
              }
            : o
        )
      );

      // Append to lead history
      setLeads((prev) =>
        prev.map((l) =>
          l.id === opp.leadId
            ? {
                ...l,
                history: [
                  {
                    date: today,
                    action: "Interest → Purchase",
                    desc: `Deal won! Customer confirmed purchase of ${opp.product}`,
                  },
                  ...(l.history || []),
                ],
              }
            : l
        )
      );

      alert(
        `Deal won! Opportunity for ${opp.customerName} moved to Purchase stage.`
      );
    }
  };

  // Open Edit Opportunity Modal
  const handleOpenEditOpp = (opp: OpportunityItem) => {
    setEditingOpp(opp);
    setEditOppProduct(opp.product);
    setEditOppEngineer(
      opp.assignedEngineer.includes("(you)")
        ? opp.assignedEngineer
        : opp.assignedEngineer === "Ahmed Mahmoud"
        ? "Ahmed Mahmoud (you)"
        : opp.assignedEngineer
    );
    setEditOppPhone(opp.phone);
    setEditOppFollowUp(opp.followUpDate === "—" ? "" : opp.followUpDate);
    setEditOppNote(opp.note);
  };

  // Save Edit Opportunity
  const handleSaveEditOpp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOpp) return;

    const cleanEngineer = editOppEngineer.replace(" (you)", "");

    setOpportunities((prev) =>
      prev.map((o) =>
        o.id === editingOpp.id
          ? {
              ...o,
              product: editOppProduct,
              assignedEngineer: cleanEngineer,
              phone: editOppPhone,
              followUpDate: editOppFollowUp.trim() ? editOppFollowUp.trim() : "—",
              note: editOppNote,
            }
          : o
      )
    );

    setEditingOpp(null);
  };

  // Remove Opportunity
  const handleRemoveOpportunity = (opp: OpportunityItem) => {
    if (
      !confirm(
        `Are you sure you want to remove this opportunity for ${opp.customerName} (${opp.product})?`
      )
    ) {
      return;
    }

    setOpportunities((prev) => prev.filter((o) => o.id !== opp.id));

    // Decrement parent lead funnelCount
    setLeads((prev) =>
      prev.map((l) =>
        l.id === opp.leadId
          ? { ...l, funnelCount: Math.max(0, (l.funnelCount || 1) - 1) }
          : l
      )
    );
  };

  // Open Record Outcome Modal (Demo cards)
  const handleOpenRecordOutcome = (opp: OpportunityItem) => {
    setRecordOutcomeOpp(opp);
    setSelectedOutcome("interested");
    setCustomerFeedback("");
    setOutcomeLostReason("");
    setOutcomeLostDate("2026-10-27");
    setOutcomeLostNotes("");
    setOutcomeNextFollowUpDate("");
    setOutcomeKeepIn("Keep in Demo");
  };

  // Save Demo Outcome
  const handleSaveOutcome = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordOutcomeOpp) return;

    const today = new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    if (selectedOutcome === "interested") {
      // Move to purchase stage
      setOpportunities((prev) =>
        prev.map((o) =>
          o.id === recordOutcomeOpp.id
            ? { ...o, stage: "purchase" as const, followUpDate: "Purchased" }
            : o
        )
      );

      setLeads((prev) =>
        prev.map((l) =>
          l.id === recordOutcomeOpp.leadId
            ? {
                ...l,
                history: [
                  {
                    date: today,
                    action: "Demo → Purchase",
                    desc: `Customer ready to buy ${recordOutcomeOpp.product}.${
                      customerFeedback ? ` Feedback: ${customerFeedback}` : ""
                    }`,
                  },
                  ...(l.history || []),
                ],
              }
            : l
        )
      );

      alert(
        `Deal won! ${recordOutcomeOpp.customerName} moved to Purchase stage.`
      );
    } else if (selectedOutcome === "not_interested") {
      if (!outcomeLostReason) {
        alert("Please select a lost reason.");
        return;
      }

      // Move to fails stage
      setOpportunities((prev) =>
        prev.map((o) =>
          o.id === recordOutcomeOpp.id
            ? {
                ...o,
                stage: "fails" as const,
                followUpDate: "Closed Lost",
                failStageFrom: "Consideration",
                failStatus: "Lost",
                note: outcomeLostNotes
                  ? `${customerFeedback ? customerFeedback + " | " : ""}Lost: ${outcomeLostReason} - ${outcomeLostNotes}`
                  : customerFeedback
                  ? `${customerFeedback} | Lost: ${outcomeLostReason}`
                  : `Lost: ${outcomeLostReason}`,
              }
            : o
        )
      );

      setLeads((prev) =>
        prev.map((l) =>
          l.id === recordOutcomeOpp.leadId
            ? {
                ...l,
                history: [
                  {
                    date: outcomeLostDate || today,
                    action: "Demo → Fail",
                    desc: `Lost reason: ${outcomeLostReason}.${
                      outcomeLostNotes ? ` Notes: ${outcomeLostNotes}` : ""
                    }${customerFeedback ? ` Feedback: ${customerFeedback}` : ""}`,
                  },
                  ...(l.history || []),
                ],
              }
            : l
        )
      );

      alert(`${recordOutcomeOpp.customerName} marked as not interested.`);
    } else {
      // Needs more time
      if (!outcomeNextFollowUpDate) {
        alert("Please enter the next follow-up date.");
        return;
      }

      const isKeepInDemo = outcomeKeepIn === "Keep in Demo";

      setOpportunities((prev) =>
        prev.map((o) =>
          o.id === recordOutcomeOpp.id
            ? {
                ...o,
                stage: "consideration" as const,
                followUpDate: outcomeNextFollowUpDate,
                demoDate: isKeepInDemo ? o.demoDate || "Demo scheduled" : undefined,
                note: customerFeedback
                  ? `${o.note ? o.note + " | " : ""}Needs more time: ${customerFeedback}`
                  : o.note,
              }
            : o
        )
      );

      setLeads((prev) =>
        prev.map((l) =>
          l.id === recordOutcomeOpp.leadId
            ? {
                ...l,
                history: [
                  {
                    date: today,
                    action: "Demo — Needs more time",
                    desc: `Customer needs more time for ${recordOutcomeOpp.product}. Follow-up scheduled for ${outcomeNextFollowUpDate} (${outcomeKeepIn}).${
                      customerFeedback ? ` Feedback: ${customerFeedback}` : ""
                    }`,
                  },
                  ...(l.history || []),
                ],
              }
            : l
        )
      );

      alert(`Follow-up noted for ${recordOutcomeOpp.customerName}.`);
    }

    setRecordOutcomeOpp(null);
  };

  // Create Invoice / Complete Purchase (Intent cards)
  const handleOpenCreateInvoice = async (opp: OpportunityItem) => {
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      await opportunitiesService.purchase(
        opp.id,
        {
          sale_date: todayIso,
          type: "device_sale",
          payment_plan: "installments",
          channel: "bank_transfer",
        },
        generateIdempotencyKey()
      );

      setOpportunities((prev) =>
        prev.map((o) =>
          o.id === opp.id
            ? {
                ...o,
                stage: "purchase" as const,
                followUpDate: "Purchased",
                note: o.note
                  ? `${o.note} | Invoice generated`
                  : "Invoice generated",
              }
            : o
        )
      );

      emitToast("success", "Invoice created and opportunity moved to Purchase.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to complete purchase."
      );
    }
  };

  return (
    <div className={styles.container}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Sales Funnel</h1>
          
        </div>
        <div className={styles.autoGenBanner}>
          Leads auto-generated from the CRM database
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
            {leads.length}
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

      {/* ================= STAGE 1: LEAD TAB ================= */}
      {activeStage === "lead" && (
        <>
          {/* Subheader and View Switcher */}
          <div className={styles.subHeaderRow}>
            <span className={styles.leadCountText}>
              {leads.length} lead sources — doctors, centers and hospitals from
              the CRM database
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

          {/* Grid View */}
          {viewMode === "grid" ? (
            <div className={styles.leadsGrid}>
              {leads.map((lead) => {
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
                      {/* Meta Footer: Engineer and Last Activity */}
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
                          onClick={() => setHistoryLead(lead)}
                        >
                          History
                        </button>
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
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => (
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
              {interestOpportunities.length} interest
              {interestOpportunities.length === 1 ? "" : "s"} — one customer can
              have many, each travels its own stages
            </span>
          </div>

          {interestOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {interestOpportunities.map((opp) => (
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

                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faClock}
                          className={styles.metaItemIcon}
                        />
                        <span>Follow-up {opp.followUpDate}</span>
                      </div>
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

                    {/* Delete Button */}
                    <button
                      type="button"
                      className={`${styles.interestIconBtn} ${styles.interestRemoveBtn}`}
                      title="Delete Opportunity"
                      aria-label="Delete Opportunity"
                      onClick={() => handleRemoveOpportunity(opp)}
                    >
                      <FontAwesomeIcon icon={faTrashCan} />
                    </button>

                    <button
                      type="button"
                      className={styles.scheduleDemoBtn}
                      onClick={() => handleOpenScheduleDemo(opp)}
                    >
                      Schedule Demo
                    </button>
                  </div>
                </div>
              ))}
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
                Go to Leads ({leads.length})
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
              {considerationOpportunities.length} interest
              {considerationOpportunities.length === 1 ? "" : "s"} — one customer
              can have many, each travels its own stages
            </span>
          </div>

          {considerationOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {considerationOpportunities.map((opp) => {
                const isDemo = !!opp.demoDate;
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

                      {isDemo ? (
                        <button
                          type="button"
                          className={styles.recordOutcomeBtn}
                          onClick={() => handleOpenRecordOutcome(opp)}
                        >
                          Record outcome
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.scheduleDemoBtn}
                          onClick={() => handleOpenScheduleDemo(opp)}
                        >
                          Schedule Demo
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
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
              {intentOpportunities.length} interest
              {intentOpportunities.length === 1 ? "" : "s"} — one customer can
              have many, each travels its own stages
            </span>
          </div>

          {intentOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {intentOpportunities.map((opp) => (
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
                  </div>
                </div>
              ))}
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
              {purchaseOpportunities.length} interest
              {purchaseOpportunities.length === 1 ? "" : "s"} — one customer
              can have many, each travels its own stages
            </span>
          </div>

          {purchaseOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {purchaseOpportunities.map((opp) => (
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
                          {opp.invoiceCode || "INV-2026-0412"}
                        </span>
                      </div>

                      <div className={styles.purchaseDetailRow}>
                        <span className={styles.purchaseDetailLabel}>Purchase date</span>
                        <span className={styles.purchaseDetailValue}>
                          {opp.purchaseDate || "Oct 12"}
                        </span>
                      </div>

                      <div className={styles.purchaseDetailRow}>
                        <span className={styles.purchaseDetailLabel}>Total amount</span>
                        <span className={styles.purchaseDetailValue}>
                          {opp.totalAmount || "EGP 389,000"}
                        </span>
                      </div>

                      <div className={styles.purchaseDetailRow}>
                        <span className={styles.purchaseDetailLabel}>Engineer</span>
                        <span className={styles.purchaseDetailValue}>
                          {opp.assignedEngineer}
                        </span>
                      </div>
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
                      className={styles.viewInvoiceBtn}
                      onClick={() => setViewingInvoiceOpp(opp)}
                    >
                      View invoice
                    </button>
                  </div>
                </div>
              ))}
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
              {failsOpportunities.length} interest
              {failsOpportunities.length === 1 ? "" : "s"} — one customer can
              have many, each travels its own stages
            </span>
          </div>

          {failsOpportunities.length > 0 ? (
            <div className={styles.leadsGrid}>
              {failsOpportunities.map((opp) => (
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

                      <div className={styles.interestMetaItem}>
                        <FontAwesomeIcon
                          icon={faClock}
                          className={styles.metaItemIcon}
                        />
                        <span>{opp.followUpDate || "Follow-up —"}</span>
                      </div>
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
                      className={styles.createNewInterestBtn}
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
                  </div>
                </div>
              ))}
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
              {funnelProducts.length} products — the catalog behind every
              interest and purchase
            </span>
          </div>

          <div className={styles.leadsGrid}>
            {funnelProducts.map((prod) => (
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
                    {/* Title & Status */}
                    <div className={styles.productTitleRow}>
                      <div>
                        <h4 className={styles.productName}>{prod.name}</h4>
                        <div className={styles.productModelCode}>
                          {prod.brandModel}
                        </div>
                      </div>

                      <span
                        className={
                          prod.status === "Available"
                            ? styles.productStatusAvailable
                            : prod.status === "Demo unit"
                            ? styles.productStatusDemo
                            : styles.productStatusArchived
                        }
                      >
                        {prod.status}
                      </span>
                    </div>

                    {/* Tags: Specializations, Stock, Installed */}
                    <div
                      className={styles.productTagsRow}
                      style={{ marginTop: 12 }}
                    >
                      {prod.specializations.map((spec) => (
                        <span key={spec} className={styles.productTagPill}>
                          {spec}
                        </span>
                      ))}
                      <span className={styles.productTagPill}>
                        {prod.stockCount} in stock
                      </span>
                      <span className={styles.productTagPill}>
                        {prod.installedCount} installed
                      </span>
                    </div>
                  </div>

                  {/* Funnel Pipeline Row */}
                  <div className={styles.productPipelineRow}>
                    <span className={styles.pipelinePillGreen}>
                      {prod.inInterestCount} in Interest
                    </span>
                    <span className={styles.pipelinePillRed}>
                      {prod.lostCount} lost
                    </span>
                    <span className={styles.pipelinePillGreen}>
                      {prod.purchasedCount} purchased
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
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
                  {changeStageOpp.oppCode || "OPP-1050"} —{" "}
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
              {/* Radio options: Demo, Purchase, Fail */}
              <div className={styles.stageOptionsList}>
                {/* 1. Demo */}
                <div
                  className={`${styles.stageOptionCard} ${
                    selectedStageOption === "demo"
                      ? styles.stageOptionCardSelected
                      : ""
                  }`}
                  onClick={() => setSelectedStageOption("demo")}
                >
                  <div
                    className={`${styles.stageRadioCircle} ${
                      selectedStageOption === "demo"
                        ? styles.stageRadioCircleSelected
                        : ""
                    }`}
                  >
                    {selectedStageOption === "demo" && (
                      <div className={styles.stageRadioInnerDot} />
                    )}
                  </div>
                  <div className={styles.stageOptionText}>
                    <span className={styles.stageOptionTitle}>Demo</span>
                    <span className={styles.stageOptionDesc}>
                      Optional — schedule a demonstration
                    </span>
                  </div>
                </div>

                {/* 2. Purchase (Replaced Consideration) */}
                <div
                  className={`${styles.stageOptionCard} ${
                    selectedStageOption === "purchase"
                      ? styles.stageOptionCardSelected
                      : ""
                  }`}
                  onClick={() => setSelectedStageOption("purchase")}
                >
                  <div
                    className={`${styles.stageRadioCircle} ${
                      selectedStageOption === "purchase"
                        ? styles.stageRadioCircleSelected
                        : ""
                    }`}
                  >
                    {selectedStageOption === "purchase" && (
                      <div className={styles.stageRadioInnerDot} />
                    )}
                  </div>
                  <div className={styles.stageOptionText}>
                    <span className={styles.stageOptionTitle}>Purchase</span>
                    <span className={styles.stageOptionDesc}>
                      Won deal — customer accepted quotation and finalized
                      purchase
                    </span>
                  </div>
                </div>

                {/* 3. Fail */}
                <div
                  className={`${styles.stageOptionCard} ${
                    selectedStageOption === "fail"
                      ? styles.stageOptionCardSelected
                      : ""
                  }`}
                  onClick={() => setSelectedStageOption("fail")}
                >
                  <div
                    className={`${styles.stageRadioCircle} ${
                      selectedStageOption === "fail"
                        ? styles.stageRadioCircleSelected
                        : ""
                    }`}
                  >
                    {selectedStageOption === "fail" && (
                      <div className={styles.stageRadioInnerDot} />
                    )}
                  </div>
                  <div className={styles.stageOptionText}>
                    <span className={styles.stageOptionTitle}>Fail</span>
                    <span className={styles.stageOptionDesc}>
                      Closed lost — record the lost reason
                    </span>
                  </div>
                </div>
              </div>

              {/* Helper text */}
              <p className={styles.changeStageHelperText}>
                Every stage change is confirmed and recorded in the interest
                history. Demo is optional — Interest can move straight to
                Purchase.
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
                  <span>Continue</span>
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
                  <select
                    className={styles.input}
                    value={editOppEngineer}
                    onChange={(e) => setEditOppEngineer(e.target.value)}
                  >
                    {ENGINEER_OPTIONS.map((eng) => (
                      <option key={eng} value={eng}>
                        {eng}
                      </option>
                    ))}
                  </select>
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
                      onChange={(e) => setSelectedProduct(e.target.value)}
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
                    <select
                      className={styles.input}
                      value={assignedEngineer}
                      onChange={(e) => setAssignedEngineer(e.target.value)}
                    >
                      {ENGINEER_OPTIONS.map((eng) => (
                        <option key={eng} value={eng}>
                          {eng}
                        </option>
                      ))}
                    </select>
                  </div>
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
                      context="opportunities.interest_notes"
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
                      <div className={styles.timelineDate}>{h.date}</div>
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
                  {schedulingDemoOpp.oppCode || "OPP-1050"} —{" "}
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
              {/* Row 1: Start date & Start time */}
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Start date <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    className={styles.input}
                    value={demoStartDate}
                    onChange={(e) => setDemoStartDate(e.target.value)}
                  />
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
                  <label className={styles.formLabel}>End date</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={demoEndDate}
                    onChange={(e) => setDemoEndDate(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.formLabel}>Demonstrated by</label>
                  <select
                    className={styles.input}
                    value={demoDemonstratedBy}
                    onChange={(e) => setDemoDemonstratedBy(e.target.value)}
                  >
                    {ENGINEER_OPTIONS.map((eng) => {
                      const clean = eng.replace(" (you)", "");
                      return (
                        <option key={eng} value={clean}>
                          {clean}
                        </option>
                      );
                    })}
                  </select>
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
                    context="opportunities.demo_notes"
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
                    selectedOutcome === "interested"
                      ? styles.outcomeCardSelected
                      : ""
                  }`}
                  onClick={() => setSelectedOutcome("interested")}
                >
                  <div className={styles.outcomeCardTitle}>
                    Interested — ready to buy
                  </div>
                  <div className={styles.outcomeCardDesc}>
                    Customer is convinced and wants to proceed with purchasing.
                  </div>
                </div>

                <div
                  className={`${styles.outcomeCard} ${
                    selectedOutcome === "not_interested"
                      ? styles.outcomeCardSelected
                      : ""
                  }`}
                  onClick={() => setSelectedOutcome("not_interested")}
                >
                  <div className={styles.outcomeCardTitle}>Not interested</div>
                  <div className={styles.outcomeCardDesc}>
                    Customer declines the product — a rejection reason is
                    required.
                  </div>
                </div>

                <div
                  className={`${styles.outcomeCard} ${
                    selectedOutcome === "needs_time"
                      ? styles.outcomeCardSelected
                      : ""
                  }`}
                  onClick={() => setSelectedOutcome("needs_time")}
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
                    context="opportunities.demo_feedback"
                    className={styles.micIcon}
                    onTranscript={(t) =>
                      setCustomerFeedback((prev) => (prev ? `${prev} ${t}` : t))
                    }
                  />
                </div>
              </div>

              {/* Conditional Fields: NOT INTERESTED */}
              {selectedOutcome === "not_interested" && (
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
                        context="opportunities.lost_notes"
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
              {selectedOutcome === "needs_time" && (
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
                        onChange={(e) => setOutcomeKeepIn(e.target.value)}
                      >
                        <option value="Keep in Demo">Keep in Demo</option>
                        <option value="Move to Consideration">
                          Move to Consideration
                        </option>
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
                  {viewingInvoiceOpp.invoiceCode || "INV-2026-0412"} · Commercial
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
                  {viewingInvoiceOpp.invoiceCode || "INV-2026-0412"}
                </span>
              </div>
              <div className={styles.purchaseDetailRow}>
                <span className={styles.purchaseDetailLabel}>Purchase Date</span>
                <span className={styles.purchaseDetailValue}>
                  {viewingInvoiceOpp.purchaseDate || "Oct 12, 2026"}
                </span>
              </div>
              <div className={styles.purchaseDetailRow}>
                <span className={styles.purchaseDetailLabel}>Total Amount</span>
                <span
                  className={styles.purchaseDetailValue}
                  style={{ color: "#059669" }}
                >
                  {viewingInvoiceOpp.totalAmount || "EGP 389,000"}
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

      {/* ================= MARK AS LOST MODAL (media_1795976067446_b0a9023a.png) ================= */}
      {markAsLostOpp && (
        <div
          className={styles.modalOverlay}
          onClick={() => setMarkAsLostOpp(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 540 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Mark as lost</h2>
                <p className={styles.modalSubtitle}>
                  {markAsLostOpp.oppCode || "OPP-1050"} —{" "}
                  {markAsLostOpp.customerName} · currently in{" "}
                  {markAsLostOpp.stage.charAt(0).toUpperCase() +
                    markAsLostOpp.stage.slice(1)}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setMarkAsLostOpp(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form
              onSubmit={handleConfirmMarkAsLost}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div className={styles.formField}>
                <label className={styles.formLabel}>
                  Lost reason <span className={styles.requiredStar}>*</span>
                </label>
                <select
                  required
                  className={styles.input}
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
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
                  value={lostDate}
                  onChange={(e) => setLostDate(e.target.value)}
                />
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel}>Additional notes</label>
                <div className={styles.textareaWrapper}>
                  <textarea
                    className={styles.textareaWithMic}
                    placeholder="What happened?"
                    value={lostNotes}
                    onChange={(e) => setLostNotes(e.target.value)}
                  />
                  <VoiceRecorderButton
                    context="opportunities.lost_notes"
                    className={styles.micIcon}
                    onTranscript={(t) =>
                      setLostNotes((prev) => (prev ? `${prev} ${t}` : t))
                    }
                  />
                </div>
              </div>

              <p className={styles.changeStageHelperText}>
                Lost opportunities are never deleted — they stay available for
                reporting and can be reopened later.
              </p>

              <div className={styles.modalFooter} style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setMarkAsLostOpp(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.markAsLostBtn}>
                  <FontAwesomeIcon icon={faXmark} />
                  <span>Mark as lost</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
