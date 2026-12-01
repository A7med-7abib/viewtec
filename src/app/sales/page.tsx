"use client";

import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";
import styles from "./sales.module.css";
import {
  ApiRequestError,
  centersService,
  doctorsService,
  emitToast,
  generateIdempotencyKey,
  mapPaymentChannelToApi,
  mapSaleFromApi,
  mapSaleTypeToApi,
  resolveLookupId,
  salesService,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass,
  faChevronDown,
  faPlus,
  faFileExport,
  faPen,
  faTrashCan,
  faXmark,
  faCheck,
  faCircleInfo,
  faWallet,
} from "@fortawesome/free-solid-svg-icons";

// --- TYPES ---
export type SaleType = "Device Sale" | "Consumables" | "Maintenance";
export type CollectionMethod = "Installments" | "Cash" | "Trade-in";
export type SaleStatus = "Active" | "Fully Paid" | "Overdue";
export type PaymentChannel = "Cash" | "Bank Transfer" | "Cheque" | "Vodafone Cash" | "InstaPay";

export interface InstallmentScheduleItem {
  id: number;
  number: number;
  dueDate: string;
  channel: PaymentChannel;
  amount: number;
  status: "Due" | "Paid";
}

export interface SaleDeal {
  id: string;
  date: string;
  center: string;
  location: string;
  doctor: string;
  doctorInitials: string;
  doctorBg: string;
  type: SaleType;
  product: string;
  productSub: string;
  unitPrice: number;
  quantity: number;
  amount: number;
  amountSub?: string;
  collectionType: CollectionMethod;
  collectionSub: string;
  collectedAmount: number;
  progressPercent: number;
  isOverdue?: boolean;
  balance: number;
  status: SaleStatus;
  channel: PaymentChannel;
  engineer: string;
  discount: number;
  tradeIn: number;
  downPayment: number;
  installments?: InstallmentScheduleItem[];
}

// --- INITIAL DATA ---
const INITIAL_DEALS: SaleDeal[] = [
  {
    id: "sale-1",
    date: "Oct 19, 2026",
    center: "Mansoura University Eye Hospital",
    location: "Mansoura · Dakahlia",
    doctor: "Dr. Sherine Abdel Malak",
    doctorInitials: "SA",
    doctorBg: "#d97706",
    type: "Maintenance",
    product: "Annual PM contract",
    productSub: "12-month contract",
    unitPrice: 80000,
    quantity: 1,
    amount: 80000,
    collectionType: "Installments",
    collectionSub: "EGP 40,000 collected · Bank Transfer",
    collectedAmount: 40000,
    progressPercent: 50,
    isOverdue: false,
    balance: 40000,
    status: "Active",
    channel: "Bank Transfer",
    engineer: "Mostafa Elsayed",
    discount: 0,
    tradeIn: 0,
    downPayment: 40000,
    installments: [
      { id: 1, number: 1, dueDate: "Oct 19, 2026", channel: "Bank Transfer", amount: 40000, status: "Paid" },
      { id: 2, number: 2, dueDate: "Jan 19, 2027", channel: "Bank Transfer", amount: 40000, status: "Due" },
    ],
  },
  {
    id: "sale-2",
    date: "Oct 14, 2026",
    center: "Al Watany Eye Hospital",
    location: "Nasr City · Cairo",
    doctor: "Dr. Nourhan Kamal",
    doctorInitials: "NK",
    doctorBg: "#7c3aed",
    type: "Consumables",
    product: "Phaco tips & cartridges",
    productSub: "pack(x200)",
    unitPrice: 46000,
    quantity: 1,
    amount: 46000,
    collectionType: "Cash",
    collectionSub: "Paid in full",
    collectedAmount: 46000,
    progressPercent: 100,
    balance: 0,
    status: "Fully Paid",
    channel: "Cash",
    engineer: "Sara Adel",
    discount: 0,
    tradeIn: 0,
    downPayment: 0,
  },
  {
    id: "sale-3",
    date: "Oct 5, 2026",
    center: "Rod El Farag Eye Hospital",
    location: "Rod El Farag · Cairo",
    doctor: "Dr. Sherine Abdel Malak",
    doctorInitials: "SA",
    doctorBg: "#d97706",
    type: "Device Sale",
    product: "RetinaCam Duo",
    productSub: "",
    unitPrice: 340000,
    quantity: 1,
    amount: 340000,
    collectionType: "Cash",
    collectionSub: "Paid in full",
    collectedAmount: 340000,
    progressPercent: 100,
    balance: 0,
    status: "Fully Paid",
    channel: "Cash",
    engineer: "Ahmed Mahmoud",
    discount: 0,
    tradeIn: 0,
    downPayment: 0,
  },
  {
    id: "sale-4",
    date: "Sep 15, 2026",
    center: "Nour El Horreya Eye Clinic",
    location: "Dokki · Giza",
    doctor: "Dr. Hossam El-Din Tarek",
    doctorInitials: "HT",
    doctorBg: "#059669",
    type: "Device Sale",
    product: "UltraScan Biometer",
    productSub: "",
    unitPrice: 180000,
    quantity: 1,
    amount: 180000,
    amountSub: "Down: EGP 60K",
    collectionType: "Installments",
    collectionSub: "EGP 60,000 collected · Vodafone Cash",
    collectedAmount: 60000,
    progressPercent: 33,
    isOverdue: true,
    balance: 120000,
    status: "Overdue",
    channel: "Vodafone Cash",
    engineer: "Hany Wassef",
    discount: 0,
    tradeIn: 0,
    downPayment: 60000,
    installments: [
      { id: 1, number: 1, dueDate: "Sep 15, 2026", channel: "Vodafone Cash", amount: 60000, status: "Paid" },
      { id: 2, number: 2, dueDate: "Oct 15, 2026", channel: "Vodafone Cash", amount: 60000, status: "Due" },
      { id: 3, number: 3, dueDate: "Nov 15, 2026", channel: "Vodafone Cash", amount: 60000, status: "Due" },
    ],
  },

];

// --- CATALOGS ---
const PRODUCT_CATALOG: Record<string, { type: SaleType; price: number; sub: string }> = {
  "NovaVision OCT-V8": { type: "Device Sale", price: 1200000, sub: "High-res OCT & Angiography" },
  "RetinaCam Duo": { type: "Device Sale", price: 340000, sub: "Digital Fundus Camera" },
  "PhacoSurg Pro X": { type: "Device Sale", price: 600000, sub: "Advanced Anterior Vitrectomy" },
  "UltraScan Biometer": { type: "Device Sale", price: 180000, sub: "High-precision Optical Biometer" },
  "ClearLine Perimeter": { type: "Device Sale", price: 210000, sub: "Automated Visual Field Analyzer" },
  "SlideKerat Topographer": { type: "Device Sale", price: 290000, sub: "Corneal Topography System" },
  "Phaco tips & cartridges pack(x200)": { type: "Consumables", price: 46000, sub: "Pack of 200 sterile kits" },
  "Annual PM contract": { type: "Maintenance", price: 80000, sub: "12-month comprehensive service" },
};

const CENTERS_LIST = [
  { name: "Magrabi Eye Center — Heliopolis", location: "Heliopolis · Cairo" },
  { name: "Dar El Oyoun", location: "Nasr City · Cairo" },
  { name: "Al Watany Eye Hospital", location: "Nasr City · Cairo" },
  { name: "Mansoura University Eye Hospital", location: "Mansoura · Dakahlia" },
  { name: "Rod El Farag Eye Hospital", location: "Rod El Farag · Cairo" },
  { name: "Nour El Horreya Eye Clinic", location: "Dokki · Giza" },
  { name: "Alexandria Eye Hospital", location: "Downtown · Alexandria" },
  { name: "Tanta Eye Care Center", location: "Tanta · Gharbia" },
];

const DOCTORS_LIST = [
  { name: "Not linked to a doctor", initials: "", bg: "#94a3b8" },
  { name: "Dr. Hossam El-Din Tarek", initials: "HT", bg: "#059669" },
  { name: "Dr. Sherine Abdel Malak", initials: "SA", bg: "#d97706" },
  { name: "Dr. Nourhan Kamal", initials: "NK", bg: "#7c3aed" },
  { name: "Dr. Khaled El-Ansari", initials: "KA", bg: "#059669" },
  { name: "Dr. Mona El-Sayed", initials: "ME", bg: "#2563eb" },
  { name: "Dr. Amira Shawky", initials: "AS", bg: "#e11d48" },
  { name: "Dr. Tarek Mounir", initials: "TM", bg: "#475569" },
  { name: "Dr. Yasser Abdel Ghani", initials: "YA", bg: "#059669" },
];

const ENGINEERS_LIST = [
  "Ahmed Mahmoud",
  "Mostafa Elsayed",
  "Sara Adel",
  "Omar Farouk",
  "Dina Samir",
  "Laila Mounib",
  "Hany Wassef",
];

// --- HELPERS ---
function formatDateForDisplay(isoDate: string): string {
  try {
    const d = new Date(isoDate + "T00:00:00");
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return isoDate;
  }
}

function generateSchedule(
  count: number,
  amountToFinance: number,
  frequency: "Monthly" | "Quarterly",
  firstDueDate: string,
  channel: PaymentChannel,
  existingStatuses?: Map<number, "Due" | "Paid">
): InstallmentScheduleItem[] {
  if (count <= 0 || amountToFinance <= 0) return [];
  const perInstallment = Math.floor(amountToFinance / count);
  const items: InstallmentScheduleItem[] = [];

  for (let i = 1; i <= count; i++) {
    const dateObj = new Date((firstDueDate || "2026-12-28") + "T00:00:00");
    const monthOffset = frequency === "Monthly" ? (i - 1) : (i - 1) * 3;
    dateObj.setMonth(dateObj.getMonth() + monthOffset);
    const formattedDate = dateObj.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    // Last installment absorbs any rounding remainder
    const amount = i === count ? amountToFinance - perInstallment * (count - 1) : perInstallment;

    items.push({
      id: i,
      number: i,
      dueDate: formattedDate,
      channel,
      amount,
      // Preserve paid/due status from previous list when only structural params changed
      status: existingStatuses?.get(i) ?? "Due",
    });
  }
  return items;
}

// ===================== COMPONENT =====================
export default function SalesPage() {
  const { lookups } = useAuth();
  const [deals, setDeals] = useState<SaleDeal[]>([]);
  const [centerRecords, setCenterRecords] = useState<Array<Record<string, unknown>>>([]);
  const [doctorRecords, setDoctorRecords] = useState<Array<Record<string, unknown>>>([]);
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      salesService.list({ per_page: 50 }),
      centersService.list({ per_page: 100 }).catch(() => ({ data: [] })),
      doctorsService.list({ per_page: 100 }).catch(() => ({ data: [] })),
    ])
      .then(([res, centersRes, doctorsRes]) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setDeals(rows.map((s, idx) => mapSaleFromApi(s as Record<string, unknown>, idx)));
        if (Array.isArray(centersRes.data)) {
          setCenterRecords(centersRes.data as Array<Record<string, unknown>>);
        }
        if (Array.isArray(doctorsRes.data)) {
          setDoctorRecords(doctorsRes.data as Array<Record<string, unknown>>);
        }
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load sales."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  // --- Filters ---
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("All types");
  const [selectedCollection, setSelectedCollection] = useState("All collection");
  const [selectedStatus, setSelectedStatus] = useState("All statuses");
  const [selectedEngineer, setSelectedEngineer] = useState("All engineers");

  // --- Create / Edit Modal ---
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDealId, setEditingDealId] = useState<string | null>(null);

  // --- View Detail Modal ---
  const [viewingDeal, setViewingDeal] = useState<SaleDeal | null>(null);

  // --- View Installments Modal ---
  const [viewingInstallmentsDeal, setViewingInstallmentsDeal] = useState<SaleDeal | null>(null);

  // --- Form Fields (Step 1) ---
  const [formCenter, setFormCenter] = useState("");
  const [formDate, setFormDate] = useState("2026-11-28");
  const [formSaleType, setFormSaleType] = useState<SaleType>("Device Sale");
  const [formDoctor, setFormDoctor] = useState("Not linked to a doctor");
  const [formProduct, setFormProduct] = useState("NovaVision OCT-V8");
  const [formUnitPrice, setFormUnitPrice] = useState(1200000);
  const [formQuantity, setFormQuantity] = useState(1);
  const [formEngineer, setFormEngineer] = useState("Ahmed Mahmoud");

  // --- Form Fields (Step 2) ---
  const [formDiscount, setFormDiscount] = useState(0);
  const [formTradeIn, setFormTradeIn] = useState(0);

  // --- Form Fields (Step 3 & 4) ---
  const [formPaymentPlan, setFormPaymentPlan] = useState<"Full Payment" | "Installments">("Full Payment");
  const [formChannel, setFormChannel] = useState<PaymentChannel>("Cash");
  const [formAmountReceivedNow, setFormAmountReceivedNow] = useState(1200000);
  const [formPaymentDate, setFormPaymentDate] = useState("2026-11-28");
  const [formDownPayment, setFormDownPayment] = useState(0);
  const [formNumInstallments, setFormNumInstallments] = useState(3);
  const [formFrequency, setFormFrequency] = useState<"Monthly" | "Quarterly">("Monthly");
  const [formFirstDueDate, setFormFirstDueDate] = useState("2026-12-28");
  const [formInstallmentsList, setFormInstallmentsList] = useState<InstallmentScheduleItem[]>([]);

  // --- Derived Calculations (Step 1 & 2) ---
  const subtotal = formUnitPrice * formQuantity;
  const finalSaleAmount = Math.max(0, subtotal - formDiscount - formTradeIn);
  const amountToFinance = formPaymentPlan === "Installments" ? Math.max(0, finalSaleAmount - formDownPayment) : 0;

  // --- Derived Calculations (Summary) ---
  const totalReceived = useMemo(() => {
    if (formPaymentPlan === "Full Payment") return formAmountReceivedNow;
    const paidSum = formInstallmentsList
      .filter((it) => it.status === "Paid")
      .reduce((sum, it) => sum + it.amount, 0);
    return formDownPayment + paidSum;
  }, [formPaymentPlan, formAmountReceivedNow, formDownPayment, formInstallmentsList]);

  const remainingBalance = Math.max(0, finalSaleAmount - totalReceived);

  const summaryProgressPct = finalSaleAmount === 0
    ? 100
    : Math.min(100, Math.max(0, Math.round((totalReceived / finalSaleAmount) * 100)));

  // --- Regenerate schedule when structural parameters change, preserving paid statuses ---
  const regenerateSchedule = useCallback(() => {
    setFormInstallmentsList((prev) => {
      // Preserve existing paid/due statuses by installment number
      const statusMap = new Map<number, "Due" | "Paid">();
      prev.forEach((it) => statusMap.set(it.number, it.status));

      return generateSchedule(
        formNumInstallments,
        amountToFinance,
        formFrequency,
        formFirstDueDate,
        formChannel,
        statusMap
      );
    });
  }, [formNumInstallments, amountToFinance, formFrequency, formFirstDueDate, formChannel]);

  // Track whether we need to regenerate (avoid infinite loops)
  const prevScheduleParamsRef = useRef("");
  const scheduleParamsKey = `${formPaymentPlan}|${formNumInstallments}|${amountToFinance}|${formFrequency}|${formFirstDueDate}|${formChannel}`;

  React.useEffect(() => {
    if (formPaymentPlan === "Installments" && scheduleParamsKey !== prevScheduleParamsRef.current) {
      prevScheduleParamsRef.current = scheduleParamsKey;
      regenerateSchedule();
    }
  }, [formPaymentPlan, scheduleParamsKey, regenerateSchedule]);

  // --- Filtered Deals ---
  const filteredDeals = useMemo(() => {
    return deals.filter((deal) => {
      const search = searchQuery.toLowerCase();
      const matchSearch =
        !searchQuery ||
        deal.center.toLowerCase().includes(search) ||
        deal.doctor.toLowerCase().includes(search) ||
        deal.product.toLowerCase().includes(search) ||
        deal.location.toLowerCase().includes(search);
      const matchType = selectedType === "All types" || deal.type === selectedType;
      const matchCollection = selectedCollection === "All collection" || deal.collectionType === selectedCollection;
      const matchStatus = selectedStatus === "All statuses" || deal.status === selectedStatus;
      const matchEngineer = selectedEngineer === "All engineers" || deal.engineer === selectedEngineer;
      return matchSearch && matchType && matchCollection && matchStatus && matchEngineer;
    });
  }, [deals, searchQuery, selectedType, selectedCollection, selectedStatus, selectedEngineer]);

  // --- Product selection auto-fills price & type ---
  const handleProductChange = (prodName: string) => {
    setFormProduct(prodName);
    const cat = PRODUCT_CATALOG[prodName];
    if (cat) {
      setFormUnitPrice(cat.price);
      setFormSaleType(cat.type);
    }
  };

  // --- Open Create ---
  const openCreateModal = () => {
    setEditingDealId(null);
    setFormCenter(CENTERS_LIST[0].name);
    setFormDate("2026-11-28");
    setFormSaleType("Device Sale");
    setFormDoctor("Not linked to a doctor");
    setFormProduct("NovaVision OCT-V8");
    setFormUnitPrice(1200000);
    setFormQuantity(1);
    setFormEngineer("Ahmed Mahmoud");
    setFormDiscount(0);
    setFormTradeIn(0);
    setFormPaymentPlan("Full Payment");
    setFormChannel("Cash");
    setFormAmountReceivedNow(1200000);
    setFormPaymentDate("2026-11-28");
    setFormDownPayment(0);
    setFormNumInstallments(3);
    setFormFrequency("Monthly");
    setFormFirstDueDate("2026-12-28");
    setFormInstallmentsList([]);
    prevScheduleParamsRef.current = "";
    setIsModalOpen(true);
  };

  // --- Open Edit ---
  const openEditModal = (deal: SaleDeal) => {
    setEditingDealId(deal.id);
    setFormCenter(deal.center);
    setFormDate("2026-11-28");
    setFormSaleType(deal.type);
    setFormDoctor(deal.doctor || "Not linked to a doctor");
    setFormProduct(deal.product);
    setFormUnitPrice(deal.unitPrice);
    setFormQuantity(deal.quantity);
    setFormEngineer(deal.engineer);
    setFormDiscount(deal.discount);
    setFormTradeIn(deal.tradeIn);
    setFormChannel(deal.channel);

    if (deal.collectionType === "Installments") {
      setFormPaymentPlan("Installments");
      setFormDownPayment(deal.downPayment);
      setFormNumInstallments(deal.installments?.length ?? 3);
      setFormInstallmentsList(deal.installments ?? []);
      setFormAmountReceivedNow(0);
    } else {
      setFormPaymentPlan("Full Payment");
      setFormAmountReceivedNow(deal.collectedAmount);
      setFormDownPayment(0);
      setFormInstallmentsList([]);
    }

    prevScheduleParamsRef.current = "";
    setIsModalOpen(true);
  };

  // --- Delete ---
  const handleDeleteDeal = async (id: string) => {
    if (confirm("Are you sure you want to delete this sale deal?")) {
      try {
        await salesService.remove(id);
        setDeals((prev) => prev.filter((d) => d.id !== id));
        emitToast("success", "Sale deleted.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to delete sale."
        );
      }
    }
  };

  // --- Mark installment paid in Payment Plan Modal ---
  const handleMarkInstallmentPaid = async (dealId: string, installmentId: number) => {
    const dealObj = deals.find((d) => d.id === dealId);
    const instObj = dealObj?.installments?.find((it) => it.id === installmentId);
    const paymentAmount = instObj?.amount ?? dealObj?.balance ?? 0;
    try {
      await salesService.recordPayment(dealId, {
        amount: paymentAmount,
        channel: mapPaymentChannelToApi(instObj?.channel ?? dealObj?.channel),
      });
      emitToast("success", "Payment recorded.");
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to record payment."
      );
      return;
    }
    setDeals((prev) =>
      prev.map((d) => {
        if (d.id !== dealId || !d.installments) return d;
        const updatedInst = d.installments.map((inst) =>
          inst.id === installmentId ? { ...inst, status: "Paid" as const } : inst
        );
        const newCollected =
          updatedInst
            .filter((it) => it.status === "Paid")
            .reduce((sum, it) => sum + it.amount, 0) + (d.downPayment || 0);
        const newBalance = Math.max(0, d.amount - newCollected);
        const newProgress = Math.min(100, Math.round((newCollected / d.amount) * 100));
        const newStatus: SaleStatus = newBalance === 0 ? "Fully Paid" : d.status;
        const newSub =
          newBalance === 0
            ? "Paid in full"
            : `EGP ${newCollected.toLocaleString()} collected · ${d.channel}`;

        const updatedDeal: SaleDeal = {
          ...d,
          installments: updatedInst,
          collectedAmount: newCollected,
          balance: newBalance,
          progressPercent: newProgress,
          status: newStatus,
          collectionSub: newSub,
          isOverdue: false,
        };

        setViewingInstallmentsDeal(updatedDeal);
        return updatedDeal;
      })
    );
  };

  // --- Quick record payment (marks next pending installment paid) ---
  const handleQuickRecordPayment = () => {
    if (!viewingInstallmentsDeal || !viewingInstallmentsDeal.installments) return;
    const nextPending = viewingInstallmentsDeal.installments.find((it) => it.status !== "Paid");
    if (!nextPending) {
      alert("All installments for this deal have already been marked as paid.");
      return;
    }
    handleMarkInstallmentPaid(viewingInstallmentsDeal.id, nextPending.id);
  };

  // --- Save (Create or Update) ---
  const handleSaveSale = async () => {
    if (!formCenter) {
      alert("Please select a customer / center.");
      return;
    }

    const centerObj = CENTERS_LIST.find((c) => c.name === formCenter) || { name: formCenter, location: "Cairo" };
    const doctorObj = DOCTORS_LIST.find((d) => d.name === formDoctor) || {
      name: formDoctor,
      initials: formDoctor.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "DR",
      bg: "#059669",
    };

    // Determine collection method
    let collectionMethod: CollectionMethod = "Cash";
    let collectionSub = "Paid in full";
    let amountSub = "";

    if (formPaymentPlan === "Installments") {
      collectionMethod = "Installments";
      collectionSub = `EGP ${totalReceived.toLocaleString()} collected · ${formChannel}`;
      if (formDownPayment > 0) {
        amountSub = `Down: EGP ${Math.round(formDownPayment / 1000)}K`;
      }
    } else if (formTradeIn > 0) {
      collectionMethod = "Trade-in";
      collectionSub = remainingBalance === 0 ? "Difference paid in full" : `EGP ${totalReceived.toLocaleString()} paid`;
      amountSub = `Trade-in: EGP ${Math.round(formTradeIn / 1000)}K`;
    } else {
      collectionMethod = "Cash";
      collectionSub = remainingBalance === 0 ? "Paid in full" : `EGP ${totalReceived.toLocaleString()} received`;
    }

    // Compute status
    let computedStatus: SaleStatus = "Fully Paid";
    if (remainingBalance > 0) {
      // Check if any installment is overdue (past due date and unpaid)
      const now = new Date();
      const hasOverdue = formPaymentPlan === "Installments" && formInstallmentsList.some((inst) => {
        if (inst.status === "Paid") return false;
        const dueDate = new Date(inst.dueDate);
        return dueDate < now;
      });
      computedStatus = hasOverdue ? "Overdue" : "Active";
    }

    const newDeal: SaleDeal = {
      id: editingDealId || `sale-${Date.now()}`,
      date: formatDateForDisplay(formDate),
      center: centerObj.name,
      location: centerObj.location,
      doctor: doctorObj.name !== "Not linked to a doctor" ? doctorObj.name : "",
      doctorInitials: doctorObj.initials || "",
      doctorBg: doctorObj.bg || "#059669",
      type: formSaleType,
      product: formProduct,
      productSub: PRODUCT_CATALOG[formProduct]?.sub || "",
      unitPrice: formUnitPrice,
      quantity: formQuantity,
      amount: finalSaleAmount,
      amountSub,
      collectionType: collectionMethod,
      collectionSub,
      collectedAmount: totalReceived,
      progressPercent: summaryProgressPct,
      isOverdue: computedStatus === "Overdue",
      balance: remainingBalance,
      status: computedStatus,
      channel: formChannel,
      engineer: formEngineer,
      discount: formDiscount,
      tradeIn: formTradeIn,
      downPayment: formPaymentPlan === "Installments" ? formDownPayment : 0,
      installments: formPaymentPlan === "Installments" ? [...formInstallmentsList] : undefined,
    };

    const centerId = resolveLookupId(
      centerRecords,
      formCenter.split(" — ")[0].trim(),
      1
    );
    const doctorId =
      formDoctor && formDoctor !== "Not linked to a doctor"
        ? resolveLookupId(doctorRecords, formDoctor, 0)
        : 0;
    const engineerId = resolveLookupId(
      lookups?.engineers as Array<Record<string, unknown>> | undefined,
      formEngineer,
      0
    );
    const productId = resolveLookupId(
      lookups?.products as Array<Record<string, unknown>> | undefined,
      formProduct,
      1
    );

    const apiSalePayload: Record<string, unknown> = {
      center_id: centerId,
      doctor_id: doctorId > 0 ? doctorId : null,
      engineer_id: engineerId > 0 ? engineerId : undefined,
      product_id: productId,
      sale_date: formDate,
      type: mapSaleTypeToApi(formSaleType),
      unit_price: formUnitPrice,
      quantity: formQuantity,
      discount: formDiscount || 0,
      trade_in: formTradeIn || 0,
      payment_plan: formPaymentPlan === "Installments" ? "installments" : "full",
      channel: mapPaymentChannelToApi(formChannel),
      amount_received:
        formPaymentPlan === "Installments" ? formDownPayment : formAmountReceivedNow,
      payment_date: formPaymentDate || formDate,
      down_payment: formPaymentPlan === "Installments" ? formDownPayment : null,
      installments_count:
        formPaymentPlan === "Installments" ? formNumInstallments : null,
      frequency: formPaymentPlan === "Installments" ? "monthly" : null,
      first_due_date:
        formPaymentPlan === "Installments" ? formFirstDueDate : null,
    };

    try {
      if (editingDealId) {
        await salesService.update(editingDealId, apiSalePayload);
        setDeals((prev) => prev.map((d) => (d.id === editingDealId ? newDeal : d)));
        emitToast("success", "Sale updated.");
      } else {
        if (!idempotencyKeyRef.current) {
          idempotencyKeyRef.current = generateIdempotencyKey();
        }
        const res = await salesService.create(
          apiSalePayload,
          idempotencyKeyRef.current
        );
        newDeal.id = String(res.data?.id ?? "");
        idempotencyKeyRef.current = generateIdempotencyKey();
        setDeals((prev) => [newDeal, ...prev]);
        emitToast("success", "Sale created.");
      }
      setIsModalOpen(false);
    } catch (err) {
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save sale."
      );
    }
  };

  // --- Export CSV ---
  const handleExportCSV = () => {
    const headers = ["Date", "Center", "Location", "Doctor", "Type", "Product", "Amount (EGP)", "Collection", "Balance (EGP)", "Status", "Engineer"];
    const rows = filteredDeals.map((deal) => [
      `"${deal.date}"`,
      `"${deal.center}"`,
      `"${deal.location}"`,
      `"${deal.doctor}"`,
      `"${deal.type}"`,
      `"${deal.product}"`,
      deal.amount,
      `"${deal.collectionType}"`,
      deal.balance,
      `"${deal.status}"`,
      `"${deal.engineer}"`,
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `ViewTec_Sales_Export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ===================== RENDER =====================
  return (
    <div className={styles.container}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Sales &amp; Payments</h1>
          
        </div>
        <div className={styles.headerActions}>
          <button className={styles.exportBtn} onClick={handleExportCSV}>
            <FontAwesomeIcon icon={faFileExport} />
            <span>Export</span>
          </button>
          <button className={styles.newSaleBtn} onClick={openCreateModal}>
            <FontAwesomeIcon icon={faPlus} />
            <span>New Sale</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className={styles.filterBar}>
        <div className={styles.filterControls}>
          <div className={styles.searchBox}>
            <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search center, doctor or product..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className={styles.filterSelectWrapper}>
            <select className={styles.filterSelect} value={selectedType} onChange={(e) => setSelectedType(e.target.value)}>
              <option value="All types">All types</option>
              <option value="Device Sale">Device Sale</option>
              <option value="Consumables">Consumables</option>
              <option value="Maintenance">Maintenance</option>
            </select>
            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
          </div>

          <div className={styles.filterSelectWrapper}>
            <select className={styles.filterSelect} value={selectedCollection} onChange={(e) => setSelectedCollection(e.target.value)}>
              <option value="All collection">All collection</option>
              <option value="Installments">Installments</option>
              <option value="Cash">Cash</option>
              <option value="Trade-in">Trade-in</option>
            </select>
            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
          </div>

          <div className={styles.filterSelectWrapper}>
            <select className={styles.filterSelect} value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
              <option value="All statuses">All statuses</option>
              <option value="Active">Active</option>
              <option value="Fully Paid">Fully Paid</option>
              <option value="Overdue">Overdue</option>
            </select>
            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
          </div>

          <div className={styles.filterSelectWrapper}>
            <select className={styles.filterSelect} value={selectedEngineer} onChange={(e) => setSelectedEngineer(e.target.value)}>
              <option value="All engineers">All engineers</option>
              {ENGINEERS_LIST.map((eng) => (
                <option key={eng} value={eng}>{eng}</option>
              ))}
            </select>
            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
          </div>
        </div>
        <div className={styles.countText}>{filteredDeals.length} deals</div>
      </div>

      {/* Main Deals Table */}
      <div className={styles.tableCard}>
        <table className={styles.table}>
          <thead className={styles.thead}>
            <tr>
              <th className={styles.th}>DATE</th>
              <th className={styles.th}>CENTER</th>
              <th className={styles.th}>DOCTOR</th>
              <th className={styles.th}>TYPE</th>
              <th className={styles.th}>PRODUCT</th>
              <th className={styles.th}>AMOUNT</th>
              <th className={styles.th}>COLLECTION</th>
              <th className={styles.th}>BALANCE</th>
              <th className={styles.th}>STATUS</th>
              <th className={`${styles.th} ${styles.thAction}`}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filteredDeals.map((deal) => {
              let typeClass = styles.typeDeviceSale;
              if (deal.type === "Consumables") typeClass = styles.typeConsumables;
              if (deal.type === "Maintenance") typeClass = styles.typeMaintenance;

              let statusClass = styles.statusActive;
              if (deal.status === "Fully Paid") statusClass = styles.statusFullyPaid;
              if (deal.status === "Overdue") statusClass = styles.statusOverdue;

              return (
                <tr key={deal.id} className={styles.tr}>
                  <td className={styles.td}>
                    <span className={styles.dateBold}>{deal.date}</span>
                  </td>

                  <td className={styles.td}>
                    <div className={styles.centerMeta}>
                      <span className={styles.centerName}>{deal.center}</span>
                      <span className={styles.centerLocation}>{deal.location}</span>
                    </div>
                  </td>

                  <td className={styles.td}>
                    <div className={styles.doctorCell}>
                      
                      <span className={styles.doctorName}>{deal.doctor || "—"}</span>
                    </div>
                  </td>

                  <td className={styles.td}>
                    <span className={`${styles.typeBadge} ${typeClass}`}>{deal.type}</span>
                  </td>

                  <td className={styles.td}>
                    <div className={styles.productMeta}>
                      <span className={styles.productName}>{deal.product}</span>
                      {deal.productSub && <span className={styles.productSub}>{deal.productSub}</span>}
                    </div>
                  </td>

                  <td className={styles.td}>
                    <div className={styles.amountMeta}>
                      <span className={styles.amountBold}>EGP {deal.amount.toLocaleString()}</span>
                      {deal.amountSub && <span className={styles.amountSub}>{deal.amountSub}</span>}
                    </div>
                  </td>

                  <td className={styles.td}>
                    <div className={styles.collectionCell}>
                      <div className={styles.collectionTopRow}>
                        <span
                          className={`${styles.collectionBadge} ${deal.collectionType === "Trade-in" ? styles.collectionBadgeTradeIn : ""}`}
                        >
                          {deal.collectionType}
                        </span>
                      </div>
                      {deal.collectionType === "Installments" && (
                        <div className={styles.progressContainer}>
                          <div className={styles.progressBar}>
                            <div
                              className={`${styles.progressFill} ${deal.isOverdue ? styles.progressFillOverdue : ""}`}
                              style={{ width: `${deal.progressPercent}%` }}
                            />
                          </div>
                          <span className={styles.progressText}>{deal.progressPercent}%</span>
                        </div>
                      )}
                      <span className={styles.collectionSubtext}>{deal.collectionSub}</span>
                    </div>
                  </td>

                  <td className={styles.td}>
                    <span className={styles.balanceBold}>EGP {deal.balance.toLocaleString()}</span>
                  </td>

                  <td className={styles.td}>
                    <span className={`${styles.statusBadge} ${statusClass}`}>{deal.status}</span>
                  </td>

                  <td className={styles.td}>
                    <div className={styles.actionsCell}>
                      {deal.collectionType === "Installments" && (
                        <button className={styles.installmentsActionBtn} onClick={() => setViewingInstallmentsDeal(deal)}>
                          Installments
                        </button>
                      )}
                     
                      <button className={styles.actionBtn} title="Edit sale" onClick={() => openEditModal(deal)}>
                        <FontAwesomeIcon icon={faPen} />
                      </button>
                      <button className={`${styles.actionBtn} ${styles.deleteBtn}`} title="Delete sale" onClick={() => handleDeleteDeal(deal.id)}>
                        <FontAwesomeIcon icon={faTrashCan} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* =============== VIEW DETAIL MODAL =============== */}
      {viewingDeal && (
        <div className={styles.modalOverlay} onClick={() => setViewingDeal(null)}>
          <div className={styles.modalContent} style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Sale Details</h2>
                <p className={styles.modalSubtitle}>{viewingDeal.center} — {viewingDeal.product}</p>
              </div>
              <button className={styles.cancelTopBtn} onClick={() => setViewingDeal(null)}>
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className={styles.summaryAmountBox}>
                <span className={styles.summaryAmountLabel}>Final sale amount</span>
                <span className={styles.summaryAmountValue}>EGP {viewingDeal.amount.toLocaleString()}</span>
              </div>

              <div className={styles.summaryList}>
                <div className={styles.summaryListRow}>
                  <span>Date</span>
                  <span className={styles.summaryListVal}>{viewingDeal.date}</span>
                </div>
                <div className={styles.summaryListRow}>
                  <span>Center</span>
                  <span className={styles.summaryListVal}>{viewingDeal.center}</span>
                </div>
                <div className={styles.summaryListRow}>
                  <span>Doctor</span>
                  <span className={styles.summaryListVal}>{viewingDeal.doctor || "—"}</span>
                </div>
                <div className={styles.summaryListRow}>
                  <span>Type</span>
                  <span className={styles.summaryListVal}>{viewingDeal.type}</span>
                </div>
                <div className={styles.summaryListRow}>
                  <span>Product</span>
                  <span className={styles.summaryListVal}>{viewingDeal.product}</span>
                </div>
                <div className={styles.summaryListRow}>
                  <span>Collection</span>
                  <span className={styles.summaryListVal}>{viewingDeal.collectionType}</span>
                </div>
                <div className={styles.summaryListRow}>
                  <span>Collected</span>
                  <span className={styles.summaryListVal} style={{ color: "#059669" }}>
                    EGP {viewingDeal.collectedAmount.toLocaleString()}
                  </span>
                </div>
                <div className={styles.summaryListRow}>
                  <span>Balance</span>
                  <span className={styles.summaryListVal}>EGP {viewingDeal.balance.toLocaleString()}</span>
                </div>
                <div className={styles.summaryListRow}>
                  <span>Status</span>
                  <span className={styles.summaryListVal}>{viewingDeal.status}</span>
                </div>
                <div className={styles.summaryListRow}>
                  <span>Engineer</span>
                  <span className={styles.summaryListVal}>{viewingDeal.engineer}</span>
                </div>
                {viewingDeal.discount > 0 && (
                  <div className={styles.summaryListRow}>
                    <span>Discount</span>
                    <span className={styles.summaryListVal}>EGP {viewingDeal.discount.toLocaleString()}</span>
                  </div>
                )}
                {viewingDeal.tradeIn > 0 && (
                  <div className={styles.summaryListRow}>
                    <span>Trade-in</span>
                    <span className={styles.summaryListVal}>EGP {viewingDeal.tradeIn.toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>

            <div className={styles.modalFooter} style={{ justifyContent: "flex-end" }}>
              <div className={styles.footerButtons}>
                <button className={styles.cancelBtn} onClick={() => { setViewingDeal(null); openEditModal(viewingDeal); }}>
                  <FontAwesomeIcon icon={faPen} style={{ marginRight: 6 }} /> Edit
                </button>
                <button className={styles.saveBtn} onClick={() => setViewingDeal(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =============== CREATE / EDIT SALE MODAL =============== */}
      {isModalOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsModalOpen(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>{editingDealId ? "Edit Sale" : "Create Sale"}</h2>
                <p className={styles.modalSubtitle}>
                  Register a device, consumables or maintenance deal — pricing, trade-in and the collection plan in one guided form.
                </p>
              </div>
              <div className={styles.modalHeaderActions}>
                <button className={styles.cancelTopBtn} onClick={() => setIsModalOpen(false)}>
                  <FontAwesomeIcon icon={faXmark} style={{ marginRight: 6 }} /> Cancel
                </button>
                <button className={styles.createSaleTopBtn} onClick={handleSaveSale}>
                  <FontAwesomeIcon icon={faCheck} /> {editingDealId ? "Update Sale" : "Create Sale"}
                </button>
              </div>
            </div>

            {/* Two-Column Layout */}
            <div className={styles.guidedFormLayout}>
              {/* Left Column */}
              <div className={styles.formLeftSections}>
                {/* STEP 1 */}
                <div className={styles.stepCard}>
                  <div className={styles.stepHeader}>
                    <div className={styles.stepNumber}>1</div>
                    <div className={styles.stepTitleInfo}>
                      <span className={styles.stepTitle}>Sale information</span>
                      <span className={styles.stepSubtitle}>Who bought what, and when.</span>
                    </div>
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Customer / Center <span className={styles.requiredStar}>*</span></label>
                    <div className={styles.filterSelectWrapper}>
                      <select className={styles.input} value={formCenter} onChange={(e) => setFormCenter(e.target.value)} style={{ width: "100%" }}>
                        <option value="">Select a center or hospital...</option>
                        {CENTERS_LIST.map((c) => (
                          <option key={c.name} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                      <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
                    </div>
                  </div>

                  <div className={styles.formGrid}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Sale date <span className={styles.requiredStar}>*</span></label>
                      <input type="date" className={styles.input} value={formDate} onChange={(e) => setFormDate(e.target.value)} />
                    </div>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Sale type <span className={styles.requiredStar}>*</span></label>
                      <div className={styles.pillToggleGroup}>
                        {(["Device Sale", "Consumables", "Maintenance"] as SaleType[]).map((type) => (
                          <button
                            key={type}
                            type="button"
                            className={`${styles.pillToggleBtn} ${formSaleType === type ? styles.pillToggleActive : ""}`}
                            onClick={() => setFormSaleType(type)}
                          >
                            {formSaleType === type && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 11 }} />}
                            {type}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className={styles.formGrid}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Doctor</label>
                      <div className={styles.filterSelectWrapper}>
                        <select className={styles.input} value={formDoctor} onChange={(e) => setFormDoctor(e.target.value)} style={{ width: "100%" }}>
                          {DOCTORS_LIST.map((doc) => (
                            <option key={doc.name} value={doc.name}>{doc.name}</option>
                          ))}
                        </select>
                        <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
                      </div>
                      <span className={styles.helperText}>Optional — the doctor who operates the device or uses the product at this center.</span>
                    </div>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Product <span className={styles.requiredStar}>*</span></label>
                      <div className={styles.filterSelectWrapper}>
                        <select className={styles.input} value={formProduct} onChange={(e) => handleProductChange(e.target.value)} style={{ width: "100%" }}>
                          {Object.keys(PRODUCT_CATALOG).map((prod) => (
                            <option key={prod} value={prod}>{prod}</option>
                          ))}
                        </select>
                        <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
                      </div>
                    </div>
                  </div>

                  <div className={styles.formGrid}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Unit price - EGP <span className={styles.requiredStar}>*</span></label>
                      <input type="number" className={styles.input} value={formUnitPrice} onChange={(e) => setFormUnitPrice(Number(e.target.value) || 0)} />
                      <span className={styles.helperText}>Auto-filled from the catalog — authorized users can adjust it; changes are logged.</span>
                    </div>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Quantity <span className={styles.requiredStar}>*</span></label>
                      <input type="number" min="1" className={styles.input} value={formQuantity} onChange={(e) => setFormQuantity(Math.max(1, Number(e.target.value) || 1))} />
                    </div>
                  </div>

                  <div className={styles.formGrid}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Assigned engineer</label>
                      <div className={styles.filterSelectWrapper}>
                        <select className={styles.input} value={formEngineer} onChange={(e) => setFormEngineer(e.target.value)} style={{ width: "100%" }}>
                          {ENGINEERS_LIST.map((eng) => (
                            <option key={eng} value={eng}>{eng}</option>
                          ))}
                        </select>
                        <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
                      </div>
                    </div>
                    <div className={styles.formField} style={{ display: "flex", alignItems: "flex-end" }}>
                      <div className={styles.autoTotalBadge}>
                        Total amount (auto): <strong>EGP {subtotal.toLocaleString()}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* STEP 2 */}
                <div className={styles.stepCard}>
                  <div className={styles.stepHeader}>
                    <div className={styles.stepNumber}>2</div>
                    <div className={styles.stepTitleInfo}>
                      <span className={styles.stepTitle}>Pricing &amp; trade-in</span>
                      <span className={styles.stepSubtitle}>Subtotal, discounts and trade-in valuation.</span>
                    </div>
                  </div>

                  <div className={styles.pricingRow}>
                    <span>Subtotal</span>
                    <span className={styles.pricingValue}>EGP {subtotal.toLocaleString()}</span>
                  </div>

                  <div className={styles.formGrid}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Discount (EGP)</label>
                      <div className={styles.inputWithSuffix}>
                        <input type="number" min="0" className={styles.input} value={formDiscount} onChange={(e) => setFormDiscount(Number(e.target.value) || 0)} />
                        <span className={styles.suffixText}>EGP</span>
                      </div>
                    </div>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Trade-in value (EGP)</label>
                      <div className={styles.inputWithSuffix}>
                        <input type="number" min="0" className={styles.input} value={formTradeIn} onChange={(e) => setFormTradeIn(Number(e.target.value) || 0)} />
                        <span className={styles.suffixText}>EGP</span>
                      </div>
                      <span className={styles.helperText}>If the customer is trading in older equipment.</span>
                    </div>
                  </div>

                  <div className={styles.finalSaleBanner}>
                    <span className={styles.finalSaleLabel}>Final sale amount (subtotal - discount - trade-in)</span>
                    <span className={styles.finalSaleAmount}>EGP {finalSaleAmount.toLocaleString()}</span>
                  </div>
                </div>

                {/* STEP 3 */}
                <div className={styles.stepCard}>
                  <div className={styles.stepHeader}>
                    <div className={styles.stepNumber}>3</div>
                    <div className={styles.stepTitleInfo}>
                      <span className={styles.stepTitle}>Payment plan &amp; channel</span>
                      <span className={styles.stepSubtitle}>How the customer pays and the agreed collection schedule.</span>
                    </div>
                  </div>

                  <div className={styles.formGrid}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Payment plan <span className={styles.requiredStar}>*</span></label>
                      <div className={styles.pillToggleGroup}>
                        <button
                          type="button"
                          className={`${styles.pillToggleBtn} ${formPaymentPlan === "Full Payment" ? styles.pillToggleActive : ""}`}
                          onClick={() => setFormPaymentPlan("Full Payment")}
                        >
                          {formPaymentPlan === "Full Payment" && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 11 }} />}
                          Full Payment
                        </button>
                        <button
                          type="button"
                          className={`${styles.pillToggleBtn} ${formPaymentPlan === "Installments" ? styles.pillToggleActive : ""}`}
                          onClick={() => setFormPaymentPlan("Installments")}
                        >
                          {formPaymentPlan === "Installments" && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 11 }} />}
                          Installments
                        </button>
                      </div>
                    </div>
                    <div className={styles.formField}>
                      <label className={styles.formLabel}>Payment channel <span className={styles.requiredStar}>*</span></label>
                      <div className={styles.filterSelectWrapper}>
                        <select className={styles.input} value={formChannel} onChange={(e) => setFormChannel(e.target.value as PaymentChannel)} style={{ width: "100%" }}>
                          <option value="Cash">Cash</option>
                          <option value="Bank Transfer">Bank Transfer</option>
                          <option value="Cheque">Cheque</option>
                          <option value="Vodafone Cash">Vodafone Cash</option>
                          <option value="InstaPay">InstaPay</option>
                        </select>
                        <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
                      </div>
                    </div>
                  </div>

                  {formPaymentPlan === "Full Payment" ? (
                    <div className={styles.formGrid}>
                      <div className={styles.formField}>
                        <label className={styles.formLabel}>Amount received now (EGP) *</label>
                        <input type="number" className={styles.input} value={formAmountReceivedNow} onChange={(e) => setFormAmountReceivedNow(Number(e.target.value) || 0)} />
                      </div>
                      <div className={styles.formField}>
                        <label className={styles.formLabel}>Payment date *</label>
                        <input type="date" className={styles.input} value={formPaymentDate} onChange={(e) => setFormPaymentDate(e.target.value)} />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className={styles.formGrid}>
                        <div className={styles.formField}>
                          <label className={styles.formLabel}>Down payment (EGP) *</label>
                          <input type="number" min="0" className={styles.input} value={formDownPayment} onChange={(e) => setFormDownPayment(Number(e.target.value) || 0)} />
                        </div>
                        <div className={styles.formField}>
                          <label className={styles.formLabel}>Number of installments *</label>
                          <div className={styles.filterSelectWrapper}>
                            <select className={styles.input} value={formNumInstallments} onChange={(e) => setFormNumInstallments(Number(e.target.value))} style={{ width: "100%" }}>
                              <option value="2">2 installments</option>
                              <option value="3">3 installments</option>
                              <option value="4">4 installments</option>
                              <option value="6">6 installments</option>
                              <option value="12">12 installments</option>
                            </select>
                            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
                          </div>
                        </div>
                      </div>

                      <div className={styles.formGrid}>
                        <div className={styles.formField}>
                          <label className={styles.formLabel}>Frequency *</label>
                          <div className={styles.filterSelectWrapper}>
                            <select className={styles.input} value={formFrequency} onChange={(e) => setFormFrequency(e.target.value as "Monthly" | "Quarterly")} style={{ width: "100%" }}>
                              <option value="Monthly">Monthly</option>
                              <option value="Quarterly">Quarterly</option>
                            </select>
                            <FontAwesomeIcon icon={faChevronDown} className={styles.selectChevron} />
                          </div>
                        </div>
                        <div className={styles.formField}>
                          <label className={styles.formLabel}>First installment due date *</label>
                          <input type="date" className={styles.input} value={formFirstDueDate} onChange={(e) => setFormFirstDueDate(e.target.value)} />
                        </div>
                      </div>

                      <div className={styles.financeSummaryBanner}>
                        <span>Amount to finance:</span>
                        <strong>EGP {amountToFinance.toLocaleString()}</strong>
                      </div>
                    </>
                  )}
                </div>

                {/* STEP 4 */}
                {formPaymentPlan === "Installments" && (
                  <div className={styles.stepCard}>
                    <div className={styles.stepHeader}>
                      <div className={styles.stepNumber}>4</div>
                      <div className={styles.stepTitleInfo}>
                        <span className={styles.stepTitle}>Payment schedule</span>
                        <span className={styles.stepSubtitle}>Generated installments with due dates and channels.</span>
                      </div>
                    </div>

                    <div className={styles.scheduleList}>
                      {formInstallmentsList.map((inst) => (
                        <div key={inst.id} className={styles.scheduleItem}>
                          <div className={styles.scheduleItemLeft}>
                            <div className={styles.scheduleIndexBadge}>{inst.number}</div>
                            <div className={styles.scheduleMeta}>
                              <span className={styles.scheduleTitle}>Installment #{inst.number}</span>
                              <span className={styles.scheduleDue}>Due: {inst.dueDate}</span>
                            </div>
                          </div>
                          <div className={styles.scheduleItemRight}>
                            <select
                              className={styles.scheduleChannelSelect}
                              value={inst.channel}
                              onChange={(e) => {
                                const ch = e.target.value as PaymentChannel;
                                setFormInstallmentsList((prev) =>
                                  prev.map((it) => (it.id === inst.id ? { ...it, channel: ch } : it))
                                );
                              }}
                            >
                              <option value="Bank Transfer">Bank Transfer</option>
                              <option value="Cash">Cash</option>
                              <option value="Cheque">Cheque</option>
                              <option value="Vodafone Cash">Vodafone Cash</option>
                              <option value="InstaPay">InstaPay</option>
                            </select>
                            <span className={styles.scheduleAmount}>EGP {inst.amount.toLocaleString()}</span>
                            <button
                              type="button"
                              className={`${styles.scheduleStatusBadge} ${inst.status === "Paid" ? styles.scheduleStatusPaid : ""}`}
                              style={{ cursor: "pointer", border: "none" }}
                              onClick={() => {
                                setFormInstallmentsList((prev) =>
                                  prev.map((it) =>
                                    it.id === inst.id ? { ...it, status: it.status === "Paid" ? "Due" : "Paid" } : it
                                  )
                                );
                              }}
                              title="Click to toggle Paid/Due"
                            >
                              {inst.status === "Paid" ? "✓ Paid" : "Due"}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Payment Summary */}
              <div className={styles.summarySidebar}>
                <div className={styles.summaryHeader}>
                  <div className={styles.stepNumber}>5</div>
                  <div>
                    <div className={styles.summaryTitle}>Payment summary</div>
                    <div className={styles.stepSubtitle}>Live — updates as you type.</div>
                  </div>
                </div>

                <div className={styles.summaryStatusPill}>
                  {remainingBalance === 0
                    ? "Paid in Full"
                    : formPaymentPlan === "Installments"
                      ? "Installments Active"
                      : "Partial Payment"}
                </div>

                <div className={styles.summaryAmountBox}>
                  <span className={styles.summaryAmountLabel}>Final sale amount</span>
                  <span className={styles.summaryAmountValue}>EGP {finalSaleAmount.toLocaleString()}</span>
                </div>

                <div className={styles.summaryList}>
                  <div className={styles.summaryListRow}>
                    <span>Subtotal</span>
                    <span className={styles.summaryListVal}>EGP {subtotal.toLocaleString()}</span>
                  </div>
                  <div className={styles.summaryListRow}>
                    <span>Discount + trade-in</span>
                    <span className={styles.summaryListVal}>
                      {formDiscount + formTradeIn > 0 ? `- EGP ${(formDiscount + formTradeIn).toLocaleString()}` : "- EGP 0"}
                    </span>
                  </div>
                  <div className={styles.summaryListRow}>
                    <span>Down payment</span>
                    <span className={styles.summaryListVal}>
                      {formPaymentPlan === "Installments" && formDownPayment > 0 ? `EGP ${formDownPayment.toLocaleString()}` : "—"}
                    </span>
                  </div>
                  <div className={styles.summaryListRow}>
                    <span>Total received</span>
                    <span className={styles.summaryListVal} style={{ color: "#059669" }}>EGP {totalReceived.toLocaleString()}</span>
                  </div>
                  <div className={styles.summaryListRow}>
                    <span>Remaining balance</span>
                    <span className={styles.summaryListVal}>EGP {remainingBalance.toLocaleString()}</span>
                  </div>
                  <div className={styles.summaryListRow}>
                    <span>Amount to finance</span>
                    <span className={styles.summaryListVal}>
                      {formPaymentPlan === "Installments" ? `EGP ${amountToFinance.toLocaleString()}` : "—"}
                    </span>
                  </div>
                  <div className={styles.summaryListRow}>
                    <span>Next due date</span>
                    <span className={styles.summaryListVal}>
                      {formPaymentPlan === "Installments" && formInstallmentsList.length > 0
                        ? formInstallmentsList.find((i) => i.status === "Due")?.dueDate || "All paid"
                        : "—"}
                    </span>
                  </div>
                  <div className={styles.summaryListRow}>
                    <span>Overdue amount</span>
                    <span className={styles.summaryListVal}>
                      {formPaymentPlan === "Installments"
                        ? (() => {
                            const now = new Date();
                            const overdueSum = formInstallmentsList
                              .filter((it) => it.status === "Due" && new Date(it.dueDate) < now)
                              .reduce((sum, it) => sum + it.amount, 0);
                            return overdueSum > 0 ? `EGP ${overdueSum.toLocaleString()}` : "None";
                          })()
                        : "None"}
                    </span>
                  </div>
                </div>

                <div className={styles.summaryProgressGroup}>
                  <div className={styles.summaryProgressRow}>
                    <div className={styles.summaryProgressBar}>
                      <div className={styles.summaryProgressFill} style={{ width: `${summaryProgressPct}%` }} />
                    </div>
                    <span className={styles.summaryPercent}>{summaryProgressPct}%</span>
                  </div>
                  <span className={styles.helperText}>
                    EGP {totalReceived.toLocaleString()} recorded as received at creation
                  </span>
                </div>

                <div className={styles.summaryNotice}>
                  <FontAwesomeIcon icon={faCircleInfo} className={styles.infoIcon} />
                  <span>
                    Status is computed: Paid in Full only when no balance remains. Overdue if any installment passes its due date unpaid.
                  </span>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className={styles.modalFooter}>
              <span className={styles.footerNote}>All financial transactions are audited. Receipts can be printed after creation.</span>
              <div className={styles.footerButtons}>
                <button className={styles.cancelBtn} onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button className={styles.saveBtn} onClick={handleSaveSale}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>{editingDealId ? "Update Sale" : "Create Sale"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =============== PAYMENT PLAN MODAL (Installments) =============== */}
      {viewingInstallmentsDeal && (
        <div className={styles.modalOverlay} onClick={() => setViewingInstallmentsDeal(null)}>
          <div className={styles.planModalContent} onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className={styles.planHeader}>
              <div>
                <h2 className={styles.planTitle}>Payment plan</h2>
                <p className={styles.planSubtitle}>
                  {viewingInstallmentsDeal.product} — {viewingInstallmentsDeal.center} · Contract {viewingInstallmentsDeal.date}
                </p>
              </div>
              <button
                className={styles.closeIconBtn}
                onClick={() => setViewingInstallmentsDeal(null)}
                aria-label="Close"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            {/* 4 Stat Cards Row */}
            <div className={styles.planStatGrid}>
              <div className={styles.planStatCard}>
                <span className={styles.planStatVal}>EGP {viewingInstallmentsDeal.amount.toLocaleString()}</span>
                <span className={styles.planStatLabel}>CONTRACT</span>
              </div>
              <div className={styles.planStatCard}>
                <span className={`${styles.planStatVal} ${styles.planStatValGreen}`}>
                  EGP {viewingInstallmentsDeal.collectedAmount.toLocaleString()}
                </span>
                <span className={styles.planStatLabel}>COLLECTED</span>
              </div>
              <div className={styles.planStatCard}>
                <span className={`${styles.planStatVal} ${styles.planStatValGreen}`}>
                  EGP {viewingInstallmentsDeal.balance.toLocaleString()}
                </span>
                <span className={styles.planStatLabel}>BALANCE</span>
              </div>
              <div className={styles.planStatCard}>
                <span className={styles.planStatVal}>{viewingInstallmentsDeal.progressPercent}%</span>
                <span className={styles.planStatLabel}>COLLECTION RATE</span>
              </div>
            </div>

            {/* Progress Bar Row */}
            <div className={styles.planProgressRow}>
              <div className={styles.planProgressBar}>
                <div
                  className={styles.planProgressFill}
                  style={{ width: `${viewingInstallmentsDeal.progressPercent}%` }}
                />
              </div>
              <span className={styles.planProgressText}>{viewingInstallmentsDeal.progressPercent}%</span>
            </div>

            {/* Installments List */}
            <div className={styles.planItemsList}>
              {viewingInstallmentsDeal.installments && viewingInstallmentsDeal.installments.length > 0 ? (
                viewingInstallmentsDeal.installments.map((inst) => {
                  const isDown = inst.number === 1 && (viewingInstallmentsDeal.downPayment || 0) > 0;
                  const isFinal = inst.number === viewingInstallmentsDeal.installments!.length;
                  const title = isDown ? "Down payment" : isFinal ? "Final installment" : `Installment #${inst.number}`;
                  const isPaid = inst.status === "Paid";
                  const sub = isPaid ? `Paid ${inst.dueDate} · ${inst.channel}` : `Due ${inst.dueDate}`;

                  return (
                    <div key={inst.id} className={styles.planItemCard}>
                      <div className={styles.planItemLeft}>
                        <div className={styles.planItemBadge}>{String(inst.number).padStart(2, "0")}</div>
                        <div className={styles.planItemMeta}>
                          <span className={styles.planItemTitle}>{title}</span>
                          <span className={styles.planItemSub}>{sub}</span>
                        </div>
                      </div>

                      <div className={styles.planItemRight}>
                        <span className={styles.planItemAmount}>EGP {inst.amount.toLocaleString()}</span>
                        {isPaid ? (
                          <span className={styles.planStatusPaid}>Paid</span>
                        ) : (
                          <>
                            <span className={styles.planStatusPending}>Pending</span>
                            <button
                              className={styles.planMarkPaidBtn}
                              onClick={() => handleMarkInstallmentPaid(viewingInstallmentsDeal.id, inst.id)}
                            >
                              Mark paid
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p style={{ color: "#64748b", fontSize: 13, margin: "8px 0" }}>
                  No installments recorded for this deal.
                </p>
              )}
            </div>

            {/* Next Collection Box */}
            {(() => {
              const nextUnpaid = viewingInstallmentsDeal.installments?.find((it) => it.status !== "Paid");
              if (!nextUnpaid) {
                return (
                  <div className={styles.planNextBox}>
                    <FontAwesomeIcon icon={faCircleInfo} className={styles.planNextIcon} />
                    <div className={styles.planNextContent}>
                      <span className={styles.planNextTitle}>All payments collected</span>
                      <span className={styles.planNextText}>
                        All installments for {viewingInstallmentsDeal.center} have been collected and paid in full.
                      </span>
                    </div>
                  </div>
                );
              }
              const isFinal = nextUnpaid.number === viewingInstallmentsDeal.installments!.length;
              const title = isFinal ? "Final installment" : `Installment #${nextUnpaid.number}`;
              return (
                <div className={styles.planNextBox}>
                  <FontAwesomeIcon icon={faCircleInfo} className={styles.planNextIcon} />
                  <div className={styles.planNextContent}>
                    <span className={styles.planNextTitle}>Next collection</span>
                    <span className={styles.planNextText}>
                      EGP {nextUnpaid.amount.toLocaleString()} — {title} (Due {nextUnpaid.dueDate}) · {viewingInstallmentsDeal.center}.
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Footer */}
            <div className={styles.planFooter}>
              <button
                className={styles.planCloseBtn}
                onClick={() => setViewingInstallmentsDeal(null)}
              >
                Close
              </button>
              <button
                className={styles.planRecordBtn}
                onClick={handleQuickRecordPayment}
              >
                <FontAwesomeIcon icon={faWallet} />
                <span>Record payment</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
