"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass,
  faChevronDown,
  faPlus,
  faFileExport,
  faLocationDot,
  faPen,
  faTrashCan,
  faChevronRight,
  faChevronLeft,
  faXmark,
  faCheck,
  faTv,
} from "@fortawesome/free-solid-svg-icons";
import styles from "./centers.module.css";
import {
  ApiRequestError,
  centersService,
  emitToast,
  extractEnumOptions,
  extractLookupNames,
  mapCenterFromApi,
  mapCenterTypeToApi,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useVoice } from "@/context/VoiceContext";
import { useAsyncExport } from "@/hooks/useAsyncExport";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { downloadCsvFile } from "@/lib/csvExport";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";
import MapLocationPicker, {
  type ResolvedPlace,
} from "../_Components/MapLocationPicker/MapLocationPicker";
import { canEditModule, canPerformAction } from "@/lib/permissions";
import { getProductDemoAvailability } from "@/lib/demoAvailability";

interface DoctorAtCenter {
  id?: number;
  name: string;
  initials: string;
  bg: string;
  specialization: string;
}

interface StaffMember {
  id: string;
  name: string;
  phone: string;
  countryCode: string;
  position: string;
  email?: string;
}

interface Center {
  id: string;
  name: string;
  type: string;
  address: string;
  governorate: string;
  mapLink: string;
  locationSource: string;
  doctorsCount: number;
  devicesCount: number;
  competitorsCount: number;
  products: string[];
  competitorProducts: string[];
  notes: string;
  doctors: DoctorAtCenter[];
  staff: StaffMember[];
  canUpdate?: boolean;
  canEditStaff?: boolean;
  canRecordDemo?: boolean;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function CentersPage() {
  const router = useRouter();
  const { lookups, user, refreshLookups } = useAuth();
  const canEditCenters = canEditModule(user, "centers");
  const canEditDemos = canEditModule(user, "demos");
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();

  const availableTypes = useMemo(() => {
    const opts = extractEnumOptions(lookups?.enums?.center_types);
    return opts.map((o) => o.label);
  }, [lookups?.enums?.center_types]);

  const availableGovernorates = useMemo(
    () => extractLookupNames(lookups?.governorates),
    [lookups?.governorates],
  );

  const positionOptions = useMemo(
    () => extractEnumOptions(lookups?.enums?.center_staff_positions),
    [lookups?.enums?.center_staff_positions],
  );

  const productRecords = useMemo(
    () => (lookups?.products ?? []) as Array<Record<string, unknown>>,
    [lookups?.products],
  );

  const productSuggestions = useMemo(
    () => extractLookupNames(productRecords),
    [productRecords],
  );

  const [centers, setCenters] = useState<Center[]>([]);
  const [realtimeTick, setRealtimeTick] = useState(0);
  useRealtimeRefresh(["centers", "doctors", "products"], () =>
    setRealtimeTick((t) => t + 1)
  );
  const { exporting, startExport } = useAsyncExport();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedGov, setSelectedGov] = useState("all");
  const [selectedProduct, setSelectedProduct] = useState("all");

  const availableCenterProducts = useMemo(() => {
    const map = new Map<string, string>();
    centers.forEach((center) => {
      center.products.forEach((p) => {
        const clean = p.trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (!map.has(key)) {
          map.set(key, clean);
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [centers]);

  useEffect(() => {
    let active = true;
    centersService
      .list({ per_page: 25 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setCenters(
          rows.map((c) => mapCenterFromApi(c as Record<string, unknown>)),
        );
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError
            ? err.message
            : "Failed to load centers.",
        );
      });
    return () => {
      active = false;
    };
  }, [realtimeTick]);

  useEffect(() => {
    return resumePendingForTargetType(
      "center",
      (targetId) => {
        setCenters((prev) =>
          prev.map((c) =>
            c.id === targetId && !c.notes
              ? { ...c, notes: "Transcribing voice note..." }
              : c,
          ),
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await centersService.get(targetId);
          const freshText =
            String(latest.data?.notes ?? "").trim() || transcript;
          setCenters((prev) =>
            prev.map((c) =>
              c.id === targetId ? { ...c, notes: freshText } : c,
            ),
          );
        } catch {
          setCenters((prev) =>
            prev.map((c) =>
              c.id === targetId ? { ...c, notes: transcript } : c,
            ),
          );
        }
      },
    );
  }, [resumePendingForTargetType]);

  // View Details Drawer State
  const [viewingCenter, setViewingCenter] = useState<Center | null>(null);

  // Multi-Step Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCenterId, setEditingCenterId] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Step 1: Location & Information
  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState("");
  const [formGov, setFormGov] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formMapLink, setFormMapLink] = useState("");
  const [formPlaceId, setFormPlaceId] = useState<string | null>(null);
  const [formLat, setFormLat] = useState<number | null>(null);
  const [formLng, setFormLng] = useState<number | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [formNotes, setFormNotes] = useState("");

  // Step 2: Center Requirements (Tags)
  const [ourProducts, setOurProducts] = useState<string[]>([]);
  const [newOurProductInput, setNewOurProductInput] = useState("");

  const [competitorProducts, setCompetitorProducts] = useState<string[]>([]);
  const [newCompetitorInput, setNewCompetitorInput] = useState("");

  // Step 3: Staff & Team Members
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [editingStepStaffId, setEditingStepStaffId] = useState<string | null>(
    null,
  );
  const [staffFullName, setStaffFullName] = useState("");
  const [staffCountryCode, setStaffCountryCode] = useState("+20 (EG)");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffPosition, setStaffPosition] = useState("");
  const [staffEmail, setStaffEmail] = useState("");

  // Record Demo Modal State (from Center View Details Drawer)
  const [recordDemoCenter, setRecordDemoCenter] = useState<Center | null>(null);
  const [demoProductId, setDemoProductId] = useState("");
  const [demoDoctorId, setDemoDoctorId] = useState("");
  const [demoDate, setDemoDate] = useState(() => getTodayIso());
  const [demoEndDate, setDemoEndDate] = useState(() => getTodayIso());
  const [demoTime, setDemoTime] = useState("10:00");
  const [demoPriority, setDemoPriority] = useState("medium");
  const [demoLocation, setDemoLocation] = useState("");
  const [demoNotes, setDemoNotes] = useState("");
  const [demoProductError, setDemoProductError] = useState<string | null>(null);
  const [demoStartDateError, setDemoStartDateError] = useState<string | null>(
    null,
  );
  const [demoEndDateError, setDemoEndDateError] = useState<string | null>(null);
  const [centerActiveDemoProducts] = useState<Record<string, unknown> | null>(
    null,
  );

  const selectedCenterDemoAvail = useMemo(
    () =>
      getProductDemoAvailability(
        demoProductId ? Number(demoProductId) : null,
        lookups as Record<string, unknown> | null,
        centerActiveDemoProducts,
      ),
    [demoProductId, lookups, centerActiveDemoProducts],
  );

  // Open Drawer
  const handleOpenDrawer = (center: Center) => {
    setViewingCenter(center);
  };

  // Close Drawer
  const handleCloseDrawer = () => {
    setViewingCenter(null);
  };

  // Auto-fill ONLY (name, address, governorate_id) + map coords from resolved place
  const handleMapResolved = (place: ResolvedPlace) => {
    setMapError(null);
    if (place.map_url) setFormMapLink(place.map_url);
    setFormPlaceId(place.google_place_id ?? null);
    setFormLat(typeof place.lat === "number" ? place.lat : null);
    setFormLng(typeof place.lng === "number" ? place.lng : null);
    if (place.name) setFormName(place.name);
    if (place.address) setFormAddress(place.address);
    if (place.governorate_id) {
      const govs = (lookups?.governorates ?? []) as Array<
        Record<string, unknown>
      >;
      const match = govs.find(
        (g) => Number(g.id) === Number(place.governorate_id),
      );
      const govName = match ? extractLookupNames([match])[0] : undefined;
      if (govName) setFormGov(govName);
    }
  };

  // Open Modal for New Center
  const handleOpenAddModal = () => {
    setEditingCenterId(null);
    setCurrentStep(1);
    setFormPlaceId(null);
    setFormLat(null);
    setFormLng(null);
    setMapError(null);
    setFormName("");
    setFormType(availableTypes[0] ?? "");
    setFormGov(availableGovernorates[0] ?? "");
    setFormAddress("");
    setFormMapLink("");
    setFormNotes("");
    setOurProducts([]);
    setCompetitorProducts([]);
    setStaffList([]);
    setEditingStepStaffId(null);
    setStaffFullName("");
    setStaffPhone("");
    setStaffPosition("");
    setStaffEmail("");
    setIsModalOpen(true);
  };

  // Open Modal for Editing Existing Center
  const handleOpenEditModal = (center: Center) => {
    setEditingCenterId(center.id);
    setCurrentStep(1);
    setFormPlaceId(null);
    setFormLat(null);
    setFormLng(null);
    setMapError(null);
    setFormName(center.name);
    setFormType(center.type);
    setFormGov(center.governorate);
    setFormAddress(center.address);
    setFormMapLink(center.mapLink || "");
    setFormNotes(center.notes || "");
    setOurProducts(center.products || []);
    setCompetitorProducts(center.competitorProducts || []);
    setStaffList(center.staff || []);
    setEditingStepStaffId(null);
    setStaffFullName("");
    setStaffPhone("");
    setStaffPosition("");
    setStaffEmail("");
    setIsModalOpen(true);
  };

  // Step 2: Tag Handlers
  const handleAddOurProduct = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && newOurProductInput.trim()) {
      e.preventDefault();
      if (!ourProducts.includes(newOurProductInput.trim())) {
        setOurProducts([...ourProducts, newOurProductInput.trim()]);
      }
      setNewOurProductInput("");
    }
  };

  const handleRemoveOurProduct = (index: number) => {
    setOurProducts(ourProducts.filter((_, i) => i !== index));
  };

  const handleAddCompetitorProduct = (
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Enter" && newCompetitorInput.trim()) {
      e.preventDefault();
      if (!competitorProducts.includes(newCompetitorInput.trim())) {
        setCompetitorProducts([
          ...competitorProducts,
          newCompetitorInput.trim(),
        ]);
      }
      setNewCompetitorInput("");
    }
  };

  const handleRemoveCompetitorProduct = (index: number) => {
    setCompetitorProducts(competitorProducts.filter((_, i) => i !== index));
  };

  // Step 3: Staff Handlers
  const handleCancelEditStaff = () => {
    setEditingStepStaffId(null);
    setStaffFullName("");
    setStaffPhone("");
    setStaffPosition("");
    setStaffEmail("");
  };

  const handleEditStaffMember = (member: StaffMember) => {
    setEditingStepStaffId(member.id);
    setStaffFullName(member.name);
    setStaffCountryCode(member.countryCode || "+20 (EG)");
    setStaffPhone(member.phone);
    setStaffPosition(member.position);
    setStaffEmail(member.email || "");
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffFullName.trim()) return;

    if (editingStepStaffId) {
      setStaffList((prev) =>
        prev.map((m) =>
          m.id === editingStepStaffId
            ? {
                ...m,
                name: staffFullName.trim(),
                countryCode: staffCountryCode,
                phone: staffPhone.trim() || "100 000 0000",
                position: staffPosition || positionOptions[0]?.label || "Owner",
                email: staffEmail.trim() || undefined,
              }
            : m,
        ),
      );
      handleCancelEditStaff();
      return;
    }

    const newStaff: StaffMember = {
      id: "staff-" + Date.now(),
      name: staffFullName.trim(),
      countryCode: staffCountryCode,
      phone: staffPhone.trim() || "100 000 0000",
      position: staffPosition || positionOptions[0]?.label || "Owner",
      email: staffEmail.trim() || undefined,
    };

    setStaffList([...staffList, newStaff]);
    handleCancelEditStaff();
  };

  const handleRemoveStaff = (id: string) => {
    setStaffList(staffList.filter((s) => s.id !== id));
    if (editingStepStaffId === id) {
      handleCancelEditStaff();
    }
  };

  // Record Demo Modal Handlers (from Center View Details Drawer)
  const handleSelectCenterDemoProduct = (nextProdId: string) => {
    setDemoProductId(nextProdId);
    setDemoProductError(null);
    setDemoStartDateError(null);
    const avail = getProductDemoAvailability(
      nextProdId ? Number(nextProdId) : null,
      lookups as Record<string, unknown> | null,
      centerActiveDemoProducts,
    );
    if (avail.hasActiveDemo && avail.nextAvailableDate) {
      if (demoDate < avail.nextAvailableDate) {
        setDemoDate(avail.nextAvailableDate);
        if (demoEndDate < avail.nextAvailableDate) {
          setDemoEndDate(avail.nextAvailableDate);
        }
      }
    }
  };

  const handleOpenRecordDemo = (center: Center) => {
    router.push(
      `/demo?action=create&center_id=${encodeURIComponent(center.id)}`,
    );
  };

  const handleSubmitCenterDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordDemoCenter) return;
    if (!demoProductId) {
      setDemoProductError("Please select a product.");
      return;
    }
    setDemoProductError(null);
    setDemoStartDateError(null);
    setDemoEndDateError(null);
    try {
      await centersService.createDemo(recordDemoCenter.id, {
        product_id: Number(demoProductId),
        ...(demoDoctorId ? { doctor_id: Number(demoDoctorId) } : {}),
        start_date: demoDate,
        end_date: demoEndDate || demoDate,
        start_time: demoTime || null,
        priority: demoPriority,
        location: demoLocation.trim() || null,
        notes: demoNotes.trim() || null,
      });
      emitToast(
        "success",
        selectedCenterDemoAvail.hasActiveDemo
          ? "Demo queued as Busy."
          : "Demo scheduled.",
      );
      setRecordDemoCenter(null);
      void refreshLookups();
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 422 && err.errors) {
        if (err.errors.product_id?.[0])
          setDemoProductError(err.errors.product_id[0]);
        if (err.errors.start_date?.[0])
          setDemoStartDateError(err.errors.start_date[0]);
        if (err.errors.end_date?.[0])
          setDemoEndDateError(err.errors.end_date[0]);
      }
      emitToast(
        "error",
        err instanceof ApiRequestError
          ? err.message
          : "Failed to schedule demo.",
      );
    }
  };

  // Step 4: Final Save (Add or Edit)
  const handleFinalSave = async () => {
    if (!formName.trim()) {
      setCurrentStep(1);
      return;
    }

    const mapUrl = formMapLink.trim();
    if (!mapUrl) {
      setMapError("Google Maps link is required.");
      setCurrentStep(1);
      return;
    }

    const govId = resolveLookupId(
      lookups?.governorates as Array<Record<string, unknown>> | undefined,
      formGov,
      1,
    );

    const existingNotes = formNotes.trim();
    let savedId = editingCenterId || "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "centers.notes",
        async (transcript, tid) => {
          if (!savedId) return;
          const mergedNotes = existingNotes
            ? `${existingNotes}\n${transcript}`
            : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: savedId,
            transcript: mergedNotes,
            transcriptionId: tid,
            fetchRecord: (id) => centersService.get(id),
            extractText: (data) => String(data.notes ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              centersService.update(id, {
                ...payload,
                notes: finalText,
                ...(voiceId
                  ? {
                      voice_transcription_id: voiceId,
                      voice_transcription_field: "notes",
                    }
                  : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setCenters((prev) =>
                prev.map((c) => (c.id === id ? { ...c, notes: finalText } : c)),
              );
              setViewingCenter((prev) =>
                prev && prev.id === id ? { ...prev, notes: finalText } : prev,
              );
            },
          });
        },
        { targetType: "center", targetField: "notes" },
      );

    const productItems = lookups?.products as
      | Array<Record<string, unknown>>
      | undefined;
    const installedProductsPayload = ourProducts
      .map((name) => {
        const pid = resolveLookupId(productItems, name, 0);
        return pid > 0 ? { product_id: pid, quantity: 1 } : null;
      })
      .filter((x): x is { product_id: number; quantity: number } => x !== null);

    const competitorsPayload = competitorProducts.map((brandOrName) => ({
      brand: brandOrName,
      product_name: brandOrName,
    }));

    const defaultPos = positionOptions[0]?.value ?? "owner";
    const staffPayload = staffList.map((s) => {
      const posOpt = positionOptions.find(
        (p) =>
          p.label.toLowerCase() === s.position.toLowerCase() ||
          p.value === s.position,
      );
      const numericId = Number(s.id);
      return {
        ...(Number.isInteger(numericId) && numericId > 0
          ? { id: numericId }
          : {}),
        name: s.name,
        phone_cc: s.countryCode.split(" ")[0] || "+20",
        phone: s.phone,
        position: posOpt?.value ?? defaultPos,
        ...(s.email ? { email: s.email } : {}),
      };
    });

    const payload = {
      name: formName.trim(),
      type: mapCenterTypeToApi(formType),
      governorate_id: govId,
      address: formAddress.trim() || null,
      map_url: mapUrl,
      ...(formPlaceId ? { google_place_id: formPlaceId } : {}),
      ...(formLat !== null ? { lat: formLat } : {}),
      ...(formLng !== null ? { lng: formLng } : {}),
      notes: existingNotes || null,
      ...(installedProductsPayload.length > 0
        ? { installed_products: installedProductsPayload }
        : {}),
      ...(competitorsPayload.length > 0
        ? { competitors: competitorsPayload }
        : {}),
      ...(staffPayload.length > 0 || editingCenterId
        ? { staff: staffPayload }
        : {}),
      ...(transcriptionId
        ? {
            voice_transcription_id: transcriptionId,
            voice_transcription_field: "notes",
          }
        : {}),
    };

    const initialDisplayNotes =
      existingNotes || (hasPendingVoice ? "Transcribing voice note..." : "");

    try {
      if (editingCenterId) {
        const res = await centersService.update(editingCenterId, payload);
        resolveTargetId(editingCenterId);
        const mapped = res.data
          ? mapCenterFromApi(res.data as Record<string, unknown>)
          : null;
        setCenters((prev) =>
          prev.map((c) => {
            if (c.id === editingCenterId) {
              const updated: Center = mapped ?? {
                ...c,
                name: formName,
                type: formType,
                governorate: formGov,
                address: formAddress,
                mapLink: mapUrl,
                notes: initialDisplayNotes,
                products: ourProducts,
                devicesCount: ourProducts.length,
                competitorProducts: competitorProducts,
                competitorsCount: competitorProducts.length,
                staff: staffList,
                doctorsCount:
                  staffList.length > 0 ? staffList.length : c.doctorsCount,
              };
              if (viewingCenter && viewingCenter.id === c.id) {
                setViewingCenter(updated);
              }
              return updated;
            }
            return c;
          }),
        );
        emitToast("success", "Center updated.");
      } else {
        const res = await centersService.create(payload);
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
        const newCenter: Center = res.data
          ? mapCenterFromApi(res.data as Record<string, unknown>)
          : {
              id: savedId,
              name: formName,
              type: formType,
              governorate: formGov,
              address: formAddress,
              mapLink: mapUrl,
              locationSource: "Manual entry",
              doctorsCount: staffList.length,
              devicesCount: ourProducts.length,
              competitorsCount: competitorProducts.length,
              products: ourProducts,
              competitorProducts: competitorProducts,
              notes: initialDisplayNotes,
              doctors: [],
              staff: staffList,
            };
        setCenters([newCenter, ...centers]);
        emitToast("success", "Center created.");
      }
      setIsModalOpen(false);
    } catch (err) {
      savedId = "";
      rejectTarget();
      if (err instanceof ApiRequestError && err.status === 422 && err.errors) {
        const dup =
          err.errors.map_url_hash?.[0] ??
          err.errors.google_place_id?.[0] ??
          err.errors.map_url?.[0];
        if (dup) {
          setMapError(
            /unique|taken|already/i.test(dup)
              ? "This location is already registered."
              : dup,
          );
          setCurrentStep(1);
        }
        const staffPhoneEntry = Object.entries(err.errors).find(
          ([k, v]) => /^staff\.\d+\.phone$/.test(k) && Array.isArray(v) && v[0],
        );
        if (staffPhoneEntry?.[1]?.[0]) {
          setCurrentStep(3);
          emitToast("error", staffPhoneEntry[1][0]);
          return;
        }
      }
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save center.",
      );
    }
  };

  const handleDeleteCenter = async (id: string) => {
    if (confirm("Are you sure you want to remove this center?")) {
      try {
        await centersService.remove(id);
        setCenters(centers.filter((c) => c.id !== id));
        if (viewingCenter && viewingCenter.id === id) {
          setViewingCenter(null);
        }
        emitToast("success", "Center removed.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError
            ? err.message
            : "Failed to delete center.",
        );
      }
    }
  };

  // Filtered Centers
  const filteredCenters = useMemo(() => {
    return centers.filter((center) => {
      const search = searchTerm.toLowerCase().trim();
      const matchSearch =
        !search ||
        center.name.toLowerCase().includes(search) ||
        center.address.toLowerCase().includes(search) ||
        center.notes.toLowerCase().includes(search) ||
        center.products.some((p) => p.toLowerCase().includes(search));

      const matchType = selectedType === "all" || center.type === selectedType;

      const matchGov =
        selectedGov === "all" ||
        center.governorate.toLowerCase() === selectedGov.toLowerCase() ||
        center.address.toLowerCase().includes(selectedGov.toLowerCase());

      const matchProduct =
        selectedProduct === "all" ||
        center.products.some(
          (p) =>
            p.trim().toLowerCase() === selectedProduct.trim().toLowerCase(),
        );

      return matchSearch && matchType && matchGov && matchProduct;
    });
  }, [centers, searchTerm, selectedType, selectedGov, selectedProduct]);

  const handleExport = () => {
    if (!exporting) {
      void startExport(
        () => centersService.export(),
        () =>
          downloadCsvFile(
            `ViewTec_Centers_Export_${new Date().toISOString().slice(0, 10)}.csv`,
            [
              "Name",
              "Type",
              "Governorate",
              "Address",
              "Map Link",
              "Our Devices",
              "Competitors",
              "Notes",
            ],
            filteredCenters.map((c) => [
              c.name,
              c.type,
              c.governorate,
              c.address,
              c.mapLink,
              c.products.join(" | "),
              c.competitorProducts.join(" | "),
              c.notes,
            ]),
          ),
      );
    }
  };

  return (
    <div className={styles.container}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Center / Hospital Data</h1>
        </div>

        <div className={styles.headerActions}>
          {canPerformAction(user, "centers", "view") && (
            <button
              type="button"
              className={styles.exportBtn}
              onClick={handleExport}
              disabled={exporting}
            >
              <FontAwesomeIcon icon={faFileExport} />
              <span>{exporting ? "Exporting..." : "Export"}</span>
            </button>
          )}
          {canEditCenters && (
            <button
              type="button"
              className={styles.addBtn}
              onClick={handleOpenAddModal}
            >
              <FontAwesomeIcon icon={faPlus} />
              <span>Add Center</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div className={styles.filterBar}>
        <div className={styles.filterControls}>
          {/* Search box */}
          <div className={styles.searchBox}>
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className={styles.searchIcon}
            />
            <input
              type="text"
              placeholder="Search centers, addresses, products..."
              className={styles.searchInput}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Type Dropdown */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
            >
              <option value="all">All types</option>
              {availableTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>

          {/* Governorate Dropdown */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedGov}
              onChange={(e) => setSelectedGov(e.target.value)}
            >
              <option value="all">All governorates</option>
              {availableGovernorates.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>

          {/* Product Dropdown (based on products installed in centers) */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              aria-label="Filter centers by product"
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
            >
              <option value="all">All products</option>
              {availableCenterProducts.map((product) => (
                <option key={product} value={product}>
                  {product}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>
        </div>

        <div className={styles.countText}>{filteredCenters.length} centers</div>
      </div>

      {/* Cards Grid */}
      <div className={styles.cardGrid}>
        {filteredCenters.map((center) => (
          <div key={center.id} className={styles.card}>
            {/* Top row with Type Badge and Actions */}
            <div className={styles.cardTopRow}>
              <span className={styles.typeBadge}>{center.type}</span>
              <div className={styles.cardActions}>
                {canEditCenters && (
                  <>
                    <button
                      type="button"
                      className={styles.cardActionBtn}
                      title="Edit Center"
                      onClick={() => handleOpenEditModal(center)}
                    >
                      <FontAwesomeIcon icon={faPen} />
                    </button>
                    <button
                      type="button"
                      className={`${styles.cardActionBtn} ${styles.cardDeleteBtn}`}
                      title="Delete Center"
                      onClick={() => handleDeleteCenter(center.id)}
                    >
                      <FontAwesomeIcon icon={faTrashCan} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Center Name */}
            <h3 className={styles.centerName}>{center.name}</h3>

            {/* Location / Address */}
            <div className={styles.addressRow}>
              <FontAwesomeIcon
                icon={faLocationDot}
                className={styles.locationIcon}
              />
              <span>{center.address}</span>
            </div>

            {/* Stats Row */}
            <div className={styles.statsBox}>
              <div className={styles.statItem}>
                <span className={styles.statValue}>{center.doctorsCount}</span>
                <span className={styles.statLabel}>DOCTORS</span>
              </div>
              <div className={styles.statItem}>
                <span className={styles.statValue}>{center.devicesCount}</span>
                <span className={styles.statLabel}>OUR DEVICES</span>
              </div>
              <div className={styles.statItem}>
                <span className={styles.statValue}>
                  {center.competitorsCount}
                </span>
                <span className={styles.statLabel}>COMPETITOR</span>
              </div>
            </div>

            {/* Products Pills */}
            <div className={styles.productsGroup}>
              {center.products.map((product, idx) => (
                <span key={`${product}-${idx}`} className={styles.productPill}>
                  {product}
                </span>
              ))}
            </div>

            {/* Notes */}
            <p className={styles.notesText}>{center.notes}</p>

            {/* Card Bottom: Overlapping Avatars & View Details */}
            <div className={styles.cardBottom}>
              <div className={styles.doctorsAvatarGroup}>
                {center.doctors.map((doc, idx) => (
                  <div
                    key={idx}
                    className={styles.avatarCircle}
                    style={{ backgroundColor: doc.bg }}
                    title={`Doctor ${doc.initials}`}
                  >
                    {doc.initials}
                  </div>
                ))}
              </div>

              {/* View details button opens the side drawer */}
              <button
                type="button"
                className={styles.viewDetailsBtn}
                onClick={() => handleOpenDrawer(center)}
              >
                <span>View details</span>
                <FontAwesomeIcon
                  icon={faChevronRight}
                  style={{ fontSize: "10px" }}
                />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* ================= DETAILS DRAWER (Matching View Details Screenshot) ================= */}
      {viewingCenter && (
        <div className={styles.drawerOverlay} onClick={handleCloseDrawer}>
          <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
            <div className={styles.drawerBody}>
              {/* Type Badge & Close Button */}
              <div className={styles.drawerTopRow}>
                <span className={styles.typeBadge}>{viewingCenter.type}</span>
                <button
                  type="button"
                  className={styles.closeBtn}
                  onClick={handleCloseDrawer}
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>

              {/* Center Name & Address */}
              <div>
                <h2 className={styles.drawerCenterName}>
                  {viewingCenter.name}
                </h2>
                <div className={styles.drawerAddressRow}>
                  <FontAwesomeIcon
                    icon={faLocationDot}
                    className={styles.locationIcon}
                  />
                  <span>{viewingCenter.address}</span>
                </div>
              </div>

              {/* Summary Counts */}
              <div className={styles.drawerCounts}>
                <div className={styles.drawerCountRow}>
                  <span>Our devices installed</span>
                  <span className={styles.drawerCountValue}>
                    {viewingCenter.devicesCount}
                  </span>
                </div>
                <div className={styles.drawerCountRow}>
                  <span>Competitor products</span>
                  <span className={styles.drawerCountValue}>
                    {viewingCenter.competitorsCount}
                  </span>
                </div>
                <div className={styles.drawerCountRow}>
                  <span>Staff members</span>
                  <span className={styles.drawerCountValue}>
                    {viewingCenter.staff.length}
                  </span>
                </div>
              </div>

              {/* DOCTORS AT THIS CENTER */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <span className={styles.drawerSectionHeading}>
                  DOCTORS AT THIS CENTER
                </span>
                <div className={styles.drawerDoctorsList}>
                  {viewingCenter.doctors.map((doc, idx) => (
                    <div key={idx} className={styles.drawerDoctorItem}>
                      <div
                        className={styles.drawerDoctorAvatar}
                        style={{ backgroundColor: doc.bg }}
                      >
                        {doc.initials}
                      </div>
                      <div className={styles.drawerDoctorInfo}>
                        <span className={styles.drawerDoctorName}>
                          {doc.name}
                        </span>
                        <span className={styles.drawerDoctorSpec}>
                          {doc.specialization}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* STAFF & TEAM MEMBERS */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <span className={styles.drawerSectionHeading}>
                  STAFF & TEAM MEMBERS
                </span>

                {viewingCenter.staff.length === 0 ? (
                  <div className={styles.drawerEmptyBox}>
                    No staff recorded yet
                  </div>
                ) : (
                  <div className={styles.staffItemsTable}>
                    {viewingCenter.staff.map((member) => (
                      <div key={member.id} className={styles.staffRow}>
                        <div className={styles.staffRowInfo}>
                          <span className={styles.staffRowName}>
                            {member.name}
                          </span>
                          <span className={styles.staffRowMeta}>
                            {member.position}
                            {member.phone
                              ? ` · ${member.countryCode} ${member.phone}`
                              : ""}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* OUR PRODUCTS INSTALLED */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <span className={styles.drawerSectionHeading}>
                  OUR PRODUCTS INSTALLED
                </span>
                <div className={styles.drawerTagsRow}>
                  {viewingCenter.products.map((p, idx) => (
                    <span key={idx} className={styles.productPill}>
                      {p}
                    </span>
                  ))}
                </div>
              </div>

              {/* COMPETITOR PRODUCTS */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <span className={styles.drawerSectionHeading}>
                  COMPETITOR PRODUCTS
                </span>
                <div className={styles.drawerTagsRow}>
                  {viewingCenter.competitorProducts &&
                  viewingCenter.competitorProducts.length > 0 ? (
                    viewingCenter.competitorProducts.map((p, idx) => (
                      <span key={idx} className={styles.tagCompetitor}>
                        {p}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: "12.5px", color: "#94a3b8" }}>
                      None recorded
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Drawer Fixed Footer */}
            {(canEditCenters || viewingCenter.canRecordDemo) && (
              <div className={styles.drawerFooter}>
                {canEditCenters && (
                  <button
                    type="button"
                    className={styles.drawerEditBtn}
                    onClick={() => {
                      const centerToEdit = viewingCenter;
                      handleCloseDrawer();
                      handleOpenEditModal(centerToEdit);
                    }}
                  >
                    <FontAwesomeIcon icon={faPen} />
                    <span>Edit center</span>
                  </button>
                )}

                {viewingCenter.canRecordDemo !== false && canEditDemos && (
                  <button
                    type="button"
                    className={styles.drawerDemoBtn}
                    onClick={() => handleOpenRecordDemo(viewingCenter)}
                  >
                    <FontAwesomeIcon icon={faTv} />
                    <span>Record demo</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= MULTI-STEP MODAL ================= */}
      {isModalOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>
                  {editingCenterId
                    ? "Edit Center / Hospital"
                    : "Add Center / Hospital"}
                </h2>
                <p className={styles.modalSubtitle}>
                  {editingCenterId
                    ? "Update the account details, requirements and staff — changes save instantly."
                    : "Fill in the center details — or import them from Google Maps with the pin next to the Map link — then requirements and staff."}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setIsModalOpen(false)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            {/* Stepper Navigation Bar */}
            <div className={styles.stepper}>
              <button
                type="button"
                className={`${styles.stepItem} ${
                  currentStep === 1
                    ? styles.stepActive
                    : currentStep > 1
                      ? styles.stepCompleted
                      : ""
                }`}
                onClick={() => setCurrentStep(1)}
              >
                <div className={styles.stepNumber}>
                  {currentStep > 1 ? (
                    <FontAwesomeIcon
                      icon={faCheck}
                      style={{ fontSize: "9px" }}
                    />
                  ) : (
                    "1"
                  )}
                </div>
                <span>Location & Information</span>
              </button>

              <button
                type="button"
                className={`${styles.stepItem} ${
                  currentStep === 2
                    ? styles.stepActive
                    : currentStep > 2
                      ? styles.stepCompleted
                      : ""
                }`}
                onClick={() => {
                  if (formName.trim()) setCurrentStep(2);
                }}
              >
                <div className={styles.stepNumber}>
                  {currentStep > 2 ? (
                    <FontAwesomeIcon
                      icon={faCheck}
                      style={{ fontSize: "9px" }}
                    />
                  ) : (
                    "2"
                  )}
                </div>
                <span>Center Requirements</span>
              </button>

              <button
                type="button"
                className={`${styles.stepItem} ${
                  currentStep === 3
                    ? styles.stepActive
                    : currentStep > 3
                      ? styles.stepCompleted
                      : ""
                }`}
                onClick={() => {
                  if (formName.trim()) setCurrentStep(3);
                }}
              >
                <div className={styles.stepNumber}>
                  {currentStep > 3 ? (
                    <FontAwesomeIcon
                      icon={faCheck}
                      style={{ fontSize: "9px" }}
                    />
                  ) : (
                    "3"
                  )}
                </div>
                <span>Staff & Team Members</span>
              </button>

              <button
                type="button"
                className={`${styles.stepItem} ${
                  currentStep === 4 ? styles.stepActive : ""
                }`}
                onClick={() => {
                  if (formName.trim()) setCurrentStep(4);
                }}
              >
                <div className={styles.stepNumber}>4</div>
                <span>Review & Confirmation</span>
              </button>
            </div>

            {/* ================= STEP 1: Location & Information ================= */}
            {currentStep === 1 && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                }}
              >
                <div className={styles.formGrid}>
                  {/* Map location (primary input - auto-fills the rest) */}
                  <div
                    className={styles.formField}
                    style={{ gridColumn: "1 / -1" }}
                  >
                    <label className={styles.formLabel}>
                      Location (Google Maps){" "}
                      <span className={styles.requiredStar}>*</span>
                    </label>
                    <MapLocationPicker
                      value={formMapLink}
                      onChange={setFormMapLink}
                      onResolved={handleMapResolved}
                      error={mapError}
                      onClearError={() => setMapError(null)}
                      wrapperClassName={styles.mapInputWrapper}
                      inputClassName={styles.input}
                      buttonClassName={styles.mapPinBtn}
                      helperClassName={styles.helperText}
                    />
                  </div>

                  {/* Center name */}
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>
                      Center name <span className={styles.requiredStar}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Nile Eye Hospital"
                      className={styles.input}
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                    />
                  </div>

                  {/* Type */}
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>
                      Type <span className={styles.requiredStar}>*</span>
                    </label>
                    <select
                      className={styles.input}
                      value={formType}
                      onChange={(e) => setFormType(e.target.value)}
                    >
                      {availableTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Governorate */}
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>
                      Governorate <span className={styles.requiredStar}>*</span>
                    </label>
                    <select
                      className={styles.input}
                      value={formGov}
                      onChange={(e) => setFormGov(e.target.value)}
                    >
                      {availableGovernorates.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Address */}
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Address</label>
                    <input
                      type="text"
                      placeholder="Street, district"
                      className={styles.input}
                      value={formAddress}
                      onChange={(e) => setFormAddress(e.target.value)}
                    />
                  </div>
                </div>

                {/* Notes */}
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Notes</label>
                  <div className={styles.notesWrapper}>
                    <textarea
                      placeholder="Anything the team should know..."
                      className={styles.textarea}
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                    />
                    <VoiceRecorderButton
                      context="centers.notes"
                      className={styles.micIcon}
                      onTranscript={(t) =>
                        setFormNotes((prev) => (prev ? `${prev}\n${t}` : t))
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ================= STEP 2: Center Requirements ================= */}
            {currentStep === 2 && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "20px",
                }}
              >
                <div className={styles.formGrid}>
                  {/* Our products installed */}
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>
                      Our products installed
                    </label>
                    <div className={styles.tagInputCard}>
                      {ourProducts.map((p, idx) => (
                        <span key={idx} className={styles.tagOurProduct}>
                          <span>{p}</span>
                          <button
                            type="button"
                            className={styles.tagClose}
                            onClick={() => handleRemoveOurProduct(idx)}
                          >
                            <FontAwesomeIcon icon={faXmark} />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        list="centers-our-products-list"
                        placeholder="Type device and press Enter"
                        className={styles.tagInnerInput}
                        value={newOurProductInput}
                        onChange={(e) => setNewOurProductInput(e.target.value)}
                        onKeyDown={handleAddOurProduct}
                      />
                      <datalist id="centers-our-products-list">
                        {productSuggestions.map((prod) => (
                          <option key={prod} value={prod} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Competitor products */}
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>
                      Competitor products
                    </label>
                    <div className={styles.tagInputCard}>
                      {competitorProducts.map((p, idx) => (
                        <span key={idx} className={styles.tagCompetitor}>
                          <span>{p}</span>
                          <button
                            type="button"
                            className={styles.tagClose}
                            onClick={() => handleRemoveCompetitorProduct(idx)}
                          >
                            <FontAwesomeIcon icon={faXmark} />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        placeholder="Type competitor and press Enter"
                        className={styles.tagInnerInput}
                        value={newCompetitorInput}
                        onChange={(e) => setNewCompetitorInput(e.target.value)}
                        onKeyDown={handleAddCompetitorProduct}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================= STEP 3: Staff & Team Members ================= */}
            {currentStep === 3 && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "20px",
                }}
              >
                {/* Add Staff Member Form Card */}
                <div className={styles.staffCard}>
                  <div className={styles.staffHeader}>
                    <div className={styles.staffHeaderIcon}>
                      <FontAwesomeIcon icon={faPlus} />
                    </div>
                    <div>
                      <div className={styles.staffTitle}>Add staff member</div>
                      <div className={styles.staffSubtitle}>
                        Position and department define the person is role inside
                        this center.
                      </div>
                    </div>
                  </div>

                  <form
                    onSubmit={handleAddStaff}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "14px",
                    }}
                  >
                    <div className={styles.formGrid}>
                      {/* Full Name */}
                      <div className={styles.formField}>
                        <label className={styles.formLabel}>
                          Full name{" "}
                          <span className={styles.requiredStar}>*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Dr. Mostafa Kamel"
                          className={styles.input}
                          value={staffFullName}
                          onChange={(e) => setStaffFullName(e.target.value)}
                        />
                      </div>

                      {/* Phone Number */}
                      <div className={styles.formField}>
                        <label className={styles.formLabel}>
                          Phone number{" "}
                          <span className={styles.requiredStar}>*</span>
                        </label>
                        <div className={styles.phoneInputGroup}>
                          <select
                            className={styles.countryCodeSelect}
                            value={staffCountryCode}
                            onChange={(e) =>
                              setStaffCountryCode(e.target.value)
                            }
                          >
                            <option value="+20 (EG)">+20 (EG)</option>
                            <option value="+966 (SA)">+966 (SA)</option>
                            <option value="+971 (AE)">+971 (AE)</option>
                          </select>
                          <input
                            type="text"
                            required
                            placeholder="100 123 4567"
                            className={styles.input}
                            style={{ flex: 1 }}
                            value={staffPhone}
                            onChange={(e) => setStaffPhone(e.target.value)}
                          />
                        </div>
                      </div>

                      {/* Position / Job Title */}
                      <div className={styles.formField}>
                        <label className={styles.formLabel}>
                          Position / job title{" "}
                          <span className={styles.requiredStar}>*</span>
                        </label>
                        <select
                          required
                          className={styles.input}
                          value={staffPosition}
                          onChange={(e) => setStaffPosition(e.target.value)}
                        >
                          <option value="">Select position...</option>
                          {positionOptions.map((pos) => (
                            <option key={pos.value} value={pos.label}>
                              {pos.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div
                      style={{ display: "flex", alignItems: "center", gap: 8 }}
                    >
                      <button type="submit" className={styles.addStaffBtn}>
                        <FontAwesomeIcon
                          icon={editingStepStaffId ? faCheck : faPlus}
                        />
                        <span>
                          {editingStepStaffId
                            ? "Update staff member"
                            : "Add to staff list"}
                        </span>
                      </button>
                      {editingStepStaffId && (
                        <button
                          type="button"
                          className={styles.cancelBtn}
                          onClick={handleCancelEditStaff}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </div>

                {/* Staff List Review */}
                <div className={styles.staffListSection}>
                  <div className={styles.staffListHeader}>
                    <span>STAFF LIST — REVIEW BEFORE SUBMITTING</span>
                    <span>{staffList.length} staff members</span>
                  </div>

                  {staffList.length === 0 ? (
                    <div className={styles.emptyStaffBox}>
                      No staff members added yet — fill the form above, then
                      press &quot; Add to staff list &quot;.
                    </div>
                  ) : (
                    <div className={styles.staffItemsTable}>
                      {staffList.map((member) => (
                        <div key={member.id} className={styles.staffRow}>
                          <div className={styles.staffRowInfo}>
                            <span className={styles.staffRowName}>
                              {member.name}
                            </span>
                            <span className={styles.staffRowMeta}>
                              {member.position} · {member.countryCode}{" "}
                              {member.phone}
                              {member.email ? ` · ${member.email}` : ""}
                            </span>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <button
                              type="button"
                              className={styles.cardActionBtn}
                              onClick={() => handleEditStaffMember(member)}
                              title="Edit staff member"
                            >
                              <FontAwesomeIcon icon={faPen} />
                            </button>
                            <button
                              type="button"
                              className={styles.cardActionBtn}
                              style={{ color: "#ef4444" }}
                              onClick={() => handleRemoveStaff(member.id)}
                              title="Remove staff member"
                            >
                              <FontAwesomeIcon icon={faTrashCan} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ================= STEP 4: Review & Confirmation ================= */}
            {currentStep === 4 && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                }}
              >
                {/* 1 · LOCATION & INFORMATION */}
                <div className={styles.reviewSection}>
                  <div className={styles.reviewSectionHeader}>
                    <span className={styles.reviewSectionTitle}>
                      1 · LOCATION & INFORMATION
                    </span>
                    <button
                      type="button"
                      className={styles.reviewEditBtn}
                      onClick={() => setCurrentStep(1)}
                    >
                      Edit
                    </button>
                  </div>

                  <div className={styles.reviewGrid}>
                    <span className={styles.reviewLabel}>Center name</span>
                    <span className={styles.reviewValue}>
                      {formName || "—"}
                    </span>

                    <span className={styles.reviewLabel}>Type</span>
                    <span className={styles.reviewValue}>{formType}</span>

                    <span className={styles.reviewLabel}>Governorate</span>
                    <span className={styles.reviewValue}>{formGov}</span>

                    <span className={styles.reviewLabel}>Address</span>
                    <span className={styles.reviewValue}>
                      {formAddress || "—"}
                    </span>

                    <span className={styles.reviewLabel}>Location</span>
                    <span className={styles.reviewValue}>
                      {formMapLink ||
                        `https://maps.google.com/?q=${encodeURIComponent(
                          formName,
                        )}`}
                    </span>

                    <span className={styles.reviewLabel}>Notes</span>
                    <span className={styles.reviewValue}>
                      {formNotes || "—"}
                    </span>

                    <span className={styles.reviewLabel}>Location source</span>
                    <span className={styles.reviewValue}>Manual entry</span>
                  </div>
                </div>

                {/* 2 · CENTER REQUIREMENTS */}
                <div className={styles.reviewSection}>
                  <div className={styles.reviewSectionHeader}>
                    <span className={styles.reviewSectionTitle}>
                      2 · CENTER REQUIREMENTS
                    </span>
                    <button
                      type="button"
                      className={styles.reviewEditBtn}
                      onClick={() => setCurrentStep(2)}
                    >
                      Edit
                    </button>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div style={{ fontSize: "12px", color: "#64748b" }}>
                      Our products installed ({ourProducts.length})
                    </div>
                    <div className={styles.productsGroup}>
                      {ourProducts.length > 0 ? (
                        ourProducts.map((p, idx) => (
                          <span key={idx} className={styles.tagOurProduct}>
                            {p}
                          </span>
                        ))
                      ) : (
                        <span style={{ fontSize: "12.5px", color: "#94a3b8" }}>
                          None
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        fontSize: "12px",
                        color: "#64748b",
                        marginTop: "6px",
                      }}
                    >
                      Competitor products ({competitorProducts.length})
                    </div>
                    <div className={styles.productsGroup}>
                      {competitorProducts.length > 0 ? (
                        competitorProducts.map((p, idx) => (
                          <span key={idx} className={styles.tagCompetitor}>
                            {p}
                          </span>
                        ))
                      ) : (
                        <span style={{ fontSize: "12.5px", color: "#94a3b8" }}>
                          None
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3 · STAFF & TEAM MEMBERS */}
                <div className={styles.reviewSection}>
                  <div className={styles.reviewSectionHeader}>
                    <span className={styles.reviewSectionTitle}>
                      3 · STAFF & TEAM MEMBERS
                    </span>
                    <button
                      type="button"
                      className={styles.reviewEditBtn}
                      onClick={() => setCurrentStep(3)}
                    >
                      Edit
                    </button>
                  </div>

                  {staffList.length > 0 ? (
                    <div className={styles.staffItemsTable}>
                      {staffList.map((member) => (
                        <div key={member.id} className={styles.staffRow}>
                          <div className={styles.staffRowInfo}>
                            <span className={styles.staffRowName}>
                              {member.name}
                            </span>
                            <span className={styles.staffRowMeta}>
                              {member.position} · {member.countryCode}{" "}
                              {member.phone}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span style={{ fontSize: "12.5px", color: "#94a3b8" }}>
                      No staff members assigned.
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Modal Footer */}
            <div className={styles.modalFooter}>
              <span className={styles.footerStepText}>
                Step {currentStep} of 4 ·{" "}
                {currentStep === 1
                  ? "Location & Information"
                  : currentStep === 2
                    ? "Center Requirements"
                    : currentStep === 3
                      ? "Staff & Team Members"
                      : "Review & Confirmation"}
              </span>

              <div className={styles.footerButtons}>
                {currentStep > 1 ? (
                  <button
                    type="button"
                    className={styles.backBtn}
                    onClick={() => setCurrentStep((prev) => prev - 1)}
                  >
                    <FontAwesomeIcon
                      icon={faChevronLeft}
                      style={{ fontSize: "11px" }}
                    />
                    <span>Back</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.cancelBtn}
                    onClick={() => setIsModalOpen(false)}
                  >
                    Cancel
                  </button>
                )}

                {currentStep < 4 ? (
                  <button
                    type="button"
                    className={styles.continueBtn}
                    onClick={() => {
                      if (currentStep === 1) {
                        if (!formMapLink.trim()) {
                          setMapError("Google Maps link is required.");
                          return;
                        }
                        if (!formName.trim()) {
                          alert("Please enter the center name");
                          return;
                        }
                      }
                      setCurrentStep((prev) => prev + 1);
                    }}
                  >
                    <span>Continue</span>
                    <FontAwesomeIcon
                      icon={faChevronRight}
                      style={{ fontSize: "11px" }}
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.saveChangesBtn}
                    onClick={handleFinalSave}
                  >
                    <FontAwesomeIcon icon={faCheck} />
                    <span>Save changes</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= RECORD DEMO MODAL (From Center Details) ================= */}
      {recordDemoCenter && (
        <div
          className={styles.modalOverlay}
          onClick={() => setRecordDemoCenter(null)}
        >
          <div
            className={styles.modalContent}
            style={{ maxWidth: 540 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div>
                <h2 className={styles.modalTitle}>Record Demo</h2>
                <p className={styles.modalSubtitle}>
                  Schedule a live product demonstration for{" "}
                  <strong>{recordDemoCenter.name}</strong>.
                </p>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setRecordDemoCenter(null)}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <form
              onSubmit={handleSubmitCenterDemo}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div className={styles.formField}>
                <label className={styles.formLabel}>Center</label>
                <input
                  type="text"
                  readOnly
                  className={styles.input}
                  style={{ backgroundColor: "#f8fafc", color: "#475569" }}
                  value={recordDemoCenter.name}
                />
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel}>
                  Product <span className={styles.requiredStar}>*</span>
                </label>
                <select
                  required
                  className={styles.input}
                  value={demoProductId}
                  onChange={(e) =>
                    handleSelectCenterDemoProduct(e.target.value)
                  }
                >
                  <option value="">Select product...</option>
                  {productRecords.map((prod) => {
                    const pid = Number(prod.id ?? 0);
                    const pName = String(prod.name ?? "");
                    const avail = getProductDemoAvailability(
                      pid,
                      lookups as Record<string, unknown> | null,
                      centerActiveDemoProducts,
                    );
                    return (
                      <option key={pid || pName} value={String(pid)}>
                        {avail.hasActiveDemo && avail.nextAvailableDate
                          ? `${pName} (Next available: ${avail.nextAvailableDate})`
                          : pName}
                      </option>
                    );
                  })}
                </select>
                {demoProductError && (
                  <span style={{ fontSize: 12, color: "#e11d48" }}>
                    {demoProductError}
                  </span>
                )}
              </div>

              {recordDemoCenter.doctors.length > 0 && (
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Doctor (optional)</label>
                  <select
                    className={styles.input}
                    value={demoDoctorId}
                    onChange={(e) => setDemoDoctorId(e.target.value)}
                  >
                    <option value="">Any doctor at center</option>
                    {recordDemoCenter.doctors
                      .filter((d) => d.id != null)
                      .map((doc) => (
                        <option key={doc.id} value={String(doc.id)}>
                          {doc.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                }}
              >
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    Start date <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    min={
                      selectedCenterDemoAvail.hasActiveDemo &&
                      selectedCenterDemoAvail.nextAvailableDate
                        ? selectedCenterDemoAvail.nextAvailableDate
                        : undefined
                    }
                    className={styles.input}
                    value={demoDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setDemoDate(nextStart);
                      setDemoStartDateError(null);
                      if (demoEndDate < nextStart) {
                        setDemoEndDate(nextStart);
                      }
                    }}
                  />
                  {selectedCenterDemoAvail.hasActiveDemo &&
                    selectedCenterDemoAvail.nextAvailableDate && (
                      <span
                        style={{
                          fontSize: 11.5,
                          color: "#b45309",
                          marginTop: 4,
                        }}
                      >
                        Active demo ends on{" "}
                        {selectedCenterDemoAvail.nextAvailableDate}. Scheduling
                        on or after this date will automatically be set to Busy.
                      </span>
                    )}
                  {demoStartDateError && (
                    <span style={{ fontSize: 12, color: "#e11d48" }}>
                      {demoStartDateError}
                    </span>
                  )}
                </div>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>
                    End date <span className={styles.requiredStar}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    min={demoDate || undefined}
                    className={styles.input}
                    value={demoEndDate}
                    onChange={(e) => {
                      setDemoEndDate(e.target.value);
                      setDemoEndDateError(null);
                    }}
                  />
                  {demoEndDateError && (
                    <span style={{ fontSize: 12, color: "#e11d48" }}>
                      {demoEndDateError}
                    </span>
                  )}
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                }}
              >
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Time</label>
                  <input
                    type="time"
                    className={styles.input}
                    value={demoTime}
                    onChange={(e) => setDemoTime(e.target.value)}
                  />
                </div>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Status</label>
                  <input
                    type="text"
                    readOnly
                    className={styles.input}
                    style={{ backgroundColor: "#f8fafc", color: "#475569" }}
                    value={
                      selectedCenterDemoAvail.hasActiveDemo
                        ? "Busy (auto)"
                        : "Scheduled (auto)"
                    }
                  />
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                }}
              >
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Priority</label>
                  <select
                    className={styles.input}
                    value={demoPriority}
                    onChange={(e) => setDemoPriority(e.target.value)}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Location</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={demoLocation}
                    onChange={(e) => setDemoLocation(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel}>Notes</label>
                <textarea
                  className={styles.textarea}
                  placeholder="Demo goals, requirements..."
                  value={demoNotes}
                  onChange={(e) => setDemoNotes(e.target.value)}
                />
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setRecordDemoCenter(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveChangesBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>Schedule Demo</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
