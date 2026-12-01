"use client";

import React, { useState, useMemo, useEffect } from "react";
import styles from "./products.module.css";
import {
  ApiRequestError,
  emitToast,
  mapProductFromApi,
  mapProductStatusToApi,
  productsService,
  resolveLookupId,
  syncVoiceTranscriptToSavedRecord,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useVoice } from "@/context/VoiceContext";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagnifyingGlass,
  faChevronDown,
  faPlus,
  faPen,
  faTrashCan,
  faXmark,
  faCheck,
} from "@fortawesome/free-solid-svg-icons";
import VoiceRecorderButton from "../_Components/VoiceRecorderButton/VoiceRecorderButton";

export type ProductStatus =
  | "Available"
  | "Demo unit"
  | "Out of stock"
  | "Archived";

export interface ProductItem {
  id: string;
  name: string;
  brand: string;
  model: string;
  acronym: string;
  bannerColor: string;
  status: ProductStatus;
  imageUrl?: string;
  specializations: string[];
  stockCount: number;
  installedCount: number;
  description?: string;
}

// Initial products matching uploaded Image 1
const INITIAL_PRODUCTS: ProductItem[] = [
  {
    id: "prod-1",
    name: "NovaVision OCT-V8",
    brand: "NovaVision",
    model: "OCT-V8",
    acronym: "NO",
    bannerColor: "#0d9488",
    status: "Available",
    specializations: ["Retina", "Glaucoma"],
    stockCount: 6,
    installedCount: 4,
    description:
      "Next-generation high-resolution spectral domain OCT with integrated angiography capabilities.",
  },
  {
    id: "prod-2",
    name: "PhacoSurg Pro X",
    brand: "NovaVision",
    model: "PSX-2",
    acronym: "PPX",
    bannerColor: "#7c3aed",
    status: "Available",
    specializations: ["Cataract"],
    stockCount: 5,
    installedCount: 3,
    description:
      "Advanced anterior vitrectomy and cold phacoemulsification system for cataract surgery.",
  },
  {
    id: "prod-3",
    name: "RetinaCam Duo",
    brand: "NovaVision",
    model: "RCD-2",
    acronym: "RD",
    bannerColor: "#d97706",
    status: "Available",
    specializations: ["Retina"],
    stockCount: 4,
    installedCount: 2,
    description:
      "Ultra-widefield digital fundus camera for non-mydriatic screening and fluorescence angiography.",
  },
  {
    id: "prod-4",
    name: "UltraScan Biometer",
    brand: "OptoMed",
    model: "USB-11",
    acronym: "UB",
    bannerColor: "#0f766e",
    status: "Available",
    specializations: ["Cataract"],
    stockCount: 3,
    installedCount: 2,
    description:
      "Swept-source optical biometry unit providing precise axial length and corneal curvature measurements.",
  },
  {
    id: "prod-5",
    name: "ClearLine Perimeter",
    brand: "ClearLine",
    model: "CLP-9",
    acronym: "CP",
    bannerColor: "#8b5cf6",
    status: "Available",
    specializations: ["Glaucoma"],
    stockCount: 2,
    installedCount: 1,
    description:
      "Automated static visual field analyzer with kinetic perimetry options and progression analytics.",
  },
  {
    id: "prod-6",
    name: "SlideKerat Topographer",
    brand: "Keratek",
    model: "SK-7",
    acronym: "ST",
    bannerColor: "#d97706",
    status: "Demo unit",
    specializations: ["Refraction"],
    stockCount: 1,
    installedCount: 0,
    description:
      "High-precision corneal topography and Scheimpflug tomography system for refractive evaluation.",
  },
  {
    id: "prod-7",
    name: "Phaco Tips & Cartridges Pack",
    brand: "NovaVision",
    model: "PT-200",
    acronym: "PT&",
    bannerColor: "#334155",
    status: "Available",
    specializations: ["Cataract"],
    stockCount: 40,
    installedCount: 0,
    description:
      "Sterile single-use phaco tips, infusion sleeves, and IOL injector cartridges pack of 200 units.",
  },
  {
    id: "prod-8",
    name: "YAG Laser Vitreolysis Unit",
    brand: "LaserOne",
    model: "YV-5",
    acronym: "YLV",
    bannerColor: "#e11d48",
    status: "Archived",
    specializations: ["Others"],
    stockCount: 0,
    installedCount: 0,
    description:
      "Photodisruptor Nd:YAG laser system for capsulotomy, iridotomy, and vitreolysis treatment.",
  },
];

const SPECIALIZATIONS_LIST = [
  "Cataract",
  "Glaucoma",
  "Retina",
  "Infection Control",
  "Oculoplasty",
  "Refraction",
  "Others",
];

const BANNER_COLORS = [
  "#0d9488",
  "#7c3aed",
  "#d97706",
  "#0f766e",
  "#8b5cf6",
  "#334155",
  "#e11d48",
  "#2563eb",
];

export default function ProductsPage() {
  const { lookups } = useAuth();
  const { consumePendingForSave, resumePendingForTargetType } = useVoice();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);

  useEffect(() => {
    let active = true;
    productsService
      .list({ per_page: 50 })
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res.data) ? res.data : [];
        setProducts(rows.map((p, idx) => mapProductFromApi(p as Record<string, unknown>, idx)));
      })
      .catch((err) => {
        if (!active) return;
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to load products."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return resumePendingForTargetType(
      "product",
      (targetId) => {
        setProducts((prev) =>
          prev.map((p) =>
            p.id === targetId && !p.description
              ? { ...p, description: "Transcribing voice note..." }
              : p
          )
        );
      },
      async (targetId, transcript) => {
        try {
          const latest = await productsService.get(targetId);
          const freshText =
            String(latest.data?.description ?? "").trim() || transcript;
          setProducts((prev) =>
            prev.map((p) => (p.id === targetId ? { ...p, description: freshText } : p))
          );
        } catch {
          setProducts((prev) =>
            prev.map((p) => (p.id === targetId ? { ...p, description: transcript } : p))
          );
        }
      }
    );
  }, [resumePendingForTargetType]);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSpecialization, setSelectedSpecialization] = useState(
    "All specializations",
  );
  const [selectedStatus] = useState("All statuses");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  // Form Fields
  const [formName, setFormName] = useState("");
  const [formBrand, setFormBrand] = useState("");
  const [formModel, setFormModel] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formSpecializations, setFormSpecializations] = useState<string[]>([]);
  const [formStatus, setFormStatus] = useState<ProductStatus>("Available");
  const [formStockCount, setFormStockCount] = useState<number>(1);
  const [formInstalledCount, setFormInstalledCount] = useState<number>(0);
  const [formBannerColor, setFormBannerColor] = useState("#0d9488");
  const [formImageName, setFormImageName] = useState<string>("");
  const [formImageUrl, setFormImageUrl] = useState<string>("");

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingProductId(null);
    setFormName("");
    setFormBrand("");
    setFormModel("");
    setFormDescription("");
    setFormSpecializations(["Cataract"]);
    setFormStatus("Available");
    setFormStockCount(1);
    setFormInstalledCount(0);
    setFormBannerColor(
      BANNER_COLORS[Math.floor(Math.random() * BANNER_COLORS.length)],
    );
    setFormImageName("");
    setFormImageUrl("");
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (prod: ProductItem) => {
    setEditingProductId(prod.id);
    setFormName(prod.name);
    setFormBrand(prod.brand);
    setFormModel(prod.model);
    setFormDescription(prod.description || "");
    setFormSpecializations(prod.specializations);
    setFormStatus(prod.status || "Available");
    setFormStockCount(prod.stockCount);
    setFormInstalledCount(prod.installedCount);
    setFormBannerColor(prod.bannerColor);
    setFormImageName("");
    setFormImageUrl(prod.imageUrl || "");
    setIsModalOpen(true);
  };

  // Delete Product
  const handleDeleteProduct = async (id: string) => {
    if (confirm("Are you sure you want to delete this product?")) {
      try {
        await productsService.remove(id);
        setProducts((prev) => prev.filter((p) => p.id !== id));
        if (editingProductId === id) setIsModalOpen(false);
        emitToast("success", "Product deleted.");
      } catch (err) {
        emitToast(
          "error",
          err instanceof ApiRequestError ? err.message : "Failed to delete product."
        );
      }
    }
  };

  // Toggle Specialization pill selection in form
  const handleToggleSpecialization = (spec: string) => {
    setFormSpecializations((prev) =>
      prev.includes(spec) ? prev.filter((s) => s !== spec) : [...prev, spec],
    );
  };

  // Handle Image Upload File
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedImageFile(file);
      setFormImageName(file.name);
      const reader = new FileReader();
      reader.onload = () => {
        setFormImageUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Save Product (Create or Edit)
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      alert("Please enter a product name.");
      return;
    }

    const words = formName.trim().split(" ");
    const autoAcronym =
      words.length === 1
        ? words[0].slice(0, 3).toUpperCase()
        : words
            .map((w) => w[0])
            .join("")
            .slice(0, 3)
            .toUpperCase();

    const chosenSpecs =
      formSpecializations.length > 0 ? formSpecializations : ["Others"];
    const specLookup = lookups?.product_specializations as
      | Array<Record<string, unknown>>
      | undefined;
    const specializationIds = Array.from(
      new Set(chosenSpecs.map((sp) => resolveLookupId(specLookup, sp, 1)))
    );
    const skuVal =
      formModel.trim() || `VT-${autoAcronym}-${String(Date.now()).slice(-4)}`;

    const existingDesc = formDescription.trim();
    let savedId = editingProductId || "";

    const { hasPendingVoice, transcriptionId, resolveTargetId, rejectTarget } =
      consumePendingForSave(
        "products.description",
        async (transcript, tid) => {
          if (!savedId) return;
          const merged = existingDesc ? `${existingDesc} ${transcript}` : transcript;
          await syncVoiceTranscriptToSavedRecord({
            recordId: savedId,
            transcript: merged,
            transcriptionId: tid,
            fetchRecord: (id) => productsService.get(id),
            extractText: (data) => String(data.description ?? ""),
            updateRecord: (id, finalText, voiceId) =>
              productsService.update(id, {
                ...apiPayload,
                description: finalText,
                ...(voiceId ? { voice_transcription_id: voiceId } : {}),
              }),
            applyLocalUpdate: (id, finalText) => {
              setProducts((prev) =>
                prev.map((p) => (p.id === id ? { ...p, description: finalText } : p))
              );
            },
          });
        },
        { targetType: "product", targetField: "description" }
      );

    const apiPayload = {
      name: formName.trim(),
      brand: formBrand.trim() || "NovaVision",
      sku: skuVal,
      description: existingDesc || null,
      status: mapProductStatusToApi(formStatus),
      units_in_stock: Number(formStockCount) || 0,
      catalog_price: 0,
      specialization_ids: specializationIds,
      ...(transcriptionId ? { voice_transcription_id: transcriptionId } : {}),
    };

    const initialDisplayDesc =
      existingDesc || (hasPendingVoice ? "Transcribing voice note..." : "");

    try {
      let signedImageUrl = formImageUrl || undefined;

      if (editingProductId) {
        await productsService.update(editingProductId, apiPayload);
        resolveTargetId(editingProductId);
      } else {
        const res = await productsService.create(apiPayload);
        savedId = String(res.data?.id ?? "");
        resolveTargetId(savedId);
      }

      if (selectedImageFile && savedId) {
        const imgRes = await productsService.uploadImage(savedId, selectedImageFile);
        if (imgRes.data?.image_url) {
          signedImageUrl = String(imgRes.data.image_url);
        }
      }

      const savedProduct: ProductItem = {
        id: savedId,
        name: apiPayload.name,
        brand: apiPayload.brand,
        model: skuVal,
        acronym: autoAcronym,
        bannerColor: formBannerColor,
        status: formStatus,
        imageUrl: signedImageUrl,
        specializations: chosenSpecs,
        stockCount: formStockCount,
        installedCount: formInstalledCount,
        description: initialDisplayDesc,
      };

      if (editingProductId) {
        setProducts((prev) =>
          prev.map((p) => (p.id === editingProductId ? savedProduct : p)),
        );
        emitToast("success", "Product updated.");
      } else {
        setProducts((prev) => [savedProduct, ...prev]);
        emitToast("success", "Product created.");
      }

      setSelectedImageFile(null);
      setIsModalOpen(false);
    } catch (err) {
      savedId = "";
      rejectTarget();
      emitToast(
        "error",
        err instanceof ApiRequestError ? err.message : "Failed to save product."
      );
    }
  };

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((prod) => {
      const query = searchQuery.toLowerCase().trim();
      const matchSearch =
        !query ||
        prod.name.toLowerCase().includes(query) ||
        prod.brand.toLowerCase().includes(query) ||
        prod.model.toLowerCase().includes(query) ||
        prod.specializations.some((s) => s.toLowerCase().includes(query));

      const matchSpecialization =
        selectedSpecialization === "All specializations" ||
        prod.specializations.includes(selectedSpecialization);

      const matchStatus =
        selectedStatus === "All statuses" || prod.status === selectedStatus;

      return matchSearch && matchSpecialization && matchStatus;
    });
  }, [products, searchQuery, selectedSpecialization, selectedStatus]);

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerLeft}>
          <h1 className={styles.pageTitle}>Products</h1>
          
        </div>
        <button
          className={styles.addProductBtn}
          onClick={handleOpenCreateModal}
        >
          <FontAwesomeIcon icon={faPlus} />
          <span>Add Product</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className={styles.filterBar}>
        <div className={styles.filterControls}>
          {/* Search Box */}
          <div className={styles.searchBox}>
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className={styles.searchIcon}
            />
            <input
              type="text"
              placeholder="Search products and brands..."
              className={styles.searchInput}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Specialization Filter */}
          <div className={styles.filterSelectWrapper}>
            <select
              className={styles.filterSelect}
              value={selectedSpecialization}
              onChange={(e) => setSelectedSpecialization(e.target.value)}
            >
              <option value="All specializations">All specializations</option>
              {SPECIALIZATIONS_LIST.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
                </option>
              ))}
            </select>
            <FontAwesomeIcon
              icon={faChevronDown}
              className={styles.selectChevron}
            />
          </div>

          {/* Status Filter */}
        </div>

        <div className={styles.countText}>
          {filteredProducts.length} products
        </div>
      </div>

      {/* Products Grid */}
      <div className={styles.productsGrid}>
        {filteredProducts.map((prod) => {
          let statusClass = styles.statusAvailable;
          if (prod.status === "Demo unit") statusClass = styles.statusDemoUnit;
          if (prod.status === "Archived") statusClass = styles.statusArchived;
          if (prod.status === "Out of stock")
            statusClass = styles.statusOutOfStock;

          return (
            <div key={prod.id} className={styles.productCard}>
              {/* Card Banner */}
              <div
                className={styles.cardBanner}
                style={{ backgroundColor: prod.bannerColor }}
              >
                {prod.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={prod.imageUrl}
                    alt={prod.name}
                    className={styles.bannerImage}
                  />
                ) : (
                  <span className={styles.bannerAcronym}>{prod.acronym}</span>
                )}

                {/* Hover Quick Actions */}
                <div className={styles.cardQuickActions}>
                  <button
                    type="button"
                    className={styles.quickActionBtn}
                    title="Edit product"
                    onClick={() => handleOpenEditModal(prod)}
                  >
                    <FontAwesomeIcon icon={faPen} />
                  </button>
                  <button
                    type="button"
                    className={`${styles.quickActionBtn} ${styles.quickActionDelete}`}
                    title="Delete product"
                    onClick={() => handleDeleteProduct(prod.id)}
                  >
                    <FontAwesomeIcon icon={faTrashCan} />
                  </button>
                </div>
              </div>

              {/* Card Body */}
              <div className={styles.cardBody}>
                {/* Title and Status Row */}
                <div className={styles.cardTitleRow}>
                  <h3 className={styles.productName}>{prod.name}</h3>
                  <span className={`${styles.statusBadge} ${statusClass}`}>
                    {prod.status}
                  </span>
                </div>

                {/* Brand & Model */}
                <p className={styles.productBrandModel}>
                  {prod.brand} · {prod.model}
                </p>

                {/* Tags: Specializations, Stock, Installed */}
                <div className={styles.tagsRow}>
                  {prod.specializations.map((spec) => (
                    <span key={spec} className={styles.tagPill}>
                      {spec}
                    </span>
                  ))}
                  <span className={styles.tagPill}>
                    {prod.stockCount} in stock
                  </span>
                  <span className={styles.tagPill}>
                    {prod.installedCount} installed
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ================= ADD / EDIT PRODUCT MODAL (Matching Image 2) ================= */}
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
                  {editingProductId ? "Edit Product" : "Add Product"}
                </h2>
                <p className={styles.modalSubtitle}>
                  Register a product in the company catalog.
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setIsModalOpen(false)}
                aria-label="Close"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveProduct} className={styles.form}>
              {/* Product name * */}
              <div className={styles.formField}>
                <label className={styles.formLabel}>
                  Product name <span className={styles.requiredStar}>*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. NovaVision OCT-V8"
                  className={styles.input}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                />
              </div>

              {/* Image File Input */}
              <div className={styles.formField}>
                <label className={styles.formLabel}>Image</label>
                <div className={styles.fileInputWrapper}>
                  <label
                    htmlFor="product-image-upload"
                    className={styles.fileCustomBtn}
                  >
                    Choose File
                  </label>
                  <input
                    id="product-image-upload"
                    type="file"
                    accept="image/*"
                    className={styles.fileInput}
                    onChange={handleFileChange}
                  />
                  <span className={styles.fileName}>
                    {formImageName ||
                      (formImageUrl
                        ? "Custom image uploaded"
                        : "No file chosen")}
                  </span>
                </div>
              </div>

              {/* Brand & Model Row */}
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Brand</label>
                  <input
                    type="text"
                    placeholder="e.g. NovaVision"
                    className={styles.input}
                    value={formBrand}
                    onChange={(e) => setFormBrand(e.target.value)}
                  />
                </div>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Model Code</label>
                  <input
                    type="text"
                    placeholder="e.g. OCT-V8"
                    className={styles.input}
                    value={formModel}
                    onChange={(e) => setFormModel(e.target.value)}
                  />
                </div>
              </div>

              {/* Description */}
              <div className={styles.formField}>
                <label className={styles.formLabel}>Description</label>
                <div className={styles.textareaWrapper}>
                  <textarea
                    placeholder="Short description of the product..."
                    className={styles.textarea}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                  />
                  <VoiceRecorderButton
                    context="products.description"
                    className={styles.micIcon}
                    onTranscript={(t) =>
                      setFormDescription((prev) => (prev ? `${prev} ${t}` : t))
                    }
                  />
                </div>
              </div>

              {/* Specialization * (Multi-Select Pill Buttons) */}
              <div className={styles.formField}>
                <label className={styles.formLabel}>
                  Specialization <span className={styles.requiredStar}>*</span>
                </label>
                <div className={styles.specializationGroup}>
                  {SPECIALIZATIONS_LIST.map((spec) => {
                    const isSelected = formSpecializations.includes(spec);
                    return (
                      <button
                        key={spec}
                        type="button"
                        className={`${styles.specPillBtn} ${isSelected ? styles.specPillActive : ""}`}
                        onClick={() => handleToggleSpecialization(spec)}
                      >
                        {spec}
                      </button>
                    );
                  })}
                </div>
                <span className={styles.helperText}>
                  Choose one or more specializations.
                </span>
              </div>

              {/* Status, Stock, Installed Row */}
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label className={styles.formLabel}>Status</label>
                  <div className={styles.filterSelectWrapper}>
                    <select
                      className={styles.input}
                      value={formStatus}
                      onChange={(e) =>
                        setFormStatus(e.target.value as ProductStatus)
                      }
                      style={{ width: "100%" }}
                    >
                      <option value="Available">Available</option>
                      <option value="Demo unit">Demo unit</option>
                      <option value="Out of stock">Out of stock</option>
                      <option value="Archived">Archived</option>
                    </select>
                    <FontAwesomeIcon
                      icon={faChevronDown}
                      className={styles.selectChevron}
                    />
                  </div>
                </div>

                <div className={styles.formRow}>
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>In Stock</label>
                    <input
                      type="number"
                      min="0"
                      className={styles.input}
                      value={formStockCount}
                      onChange={(e) =>
                        setFormStockCount(Math.max(0, Number(e.target.value)))
                      }
                    />
                  </div>
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Installed</label>
                    <input
                      type="number"
                      min="0"
                      className={styles.input}
                      value={formInstalledCount}
                      onChange={(e) =>
                        setFormInstalledCount(
                          Math.max(0, Number(e.target.value)),
                        )
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className={styles.modalFooter}>
                {editingProductId && (
                  <button
                    type="button"
                    className={styles.deleteBtn}
                    onClick={() => handleDeleteProduct(editingProductId)}
                  >
                    Delete product
                  </button>
                )}
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.saveBtn}>
                  <FontAwesomeIcon icon={faCheck} />
                  <span>
                    {editingProductId ? "Update Product" : "Add Product"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
