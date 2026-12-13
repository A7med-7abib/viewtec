export interface ProductDemoAvailability {
  hasActiveDemo: boolean;
  activeStatus: string | null;
  nextAvailableDate: string | null;
}

export function getProductDemoAvailability(
  productId: number | null | undefined,
  lookups: Record<string, unknown> | null | undefined,
  activeDemoProductsOverride?: Record<string, unknown> | null
): ProductDemoAvailability {
  if (!productId || productId <= 0) {
    return { hasActiveDemo: false, activeStatus: null, nextAvailableDate: null };
  }
  const key = String(productId);
  const overrideMap = activeDemoProductsOverride ?? undefined;
  const lookupsMap = (lookups?.active_demo_products ?? undefined) as
    | Record<string, unknown>
    | undefined;
  const rawEntry = (overrideMap?.[key] ?? lookupsMap?.[key]) as
    | Record<string, unknown>
    | undefined;

  if (rawEntry) {
    const nextDate =
      rawEntry.next_available_start_date ?? rawEntry.latest_end_date ?? null;
    return {
      hasActiveDemo: true,
      activeStatus: rawEntry.active_status ? String(rawEntry.active_status) : "scheduled",
      nextAvailableDate: nextDate ? String(nextDate).slice(0, 10) : null,
    };
  }

  const products = Array.isArray(lookups?.products)
    ? (lookups.products as Array<Record<string, unknown>>)
    : [];
  const prod = products.find((p) => Number(p.id) === productId);
  if (prod && prod.has_active_demo === true) {
    const nextDate = prod.next_available_demo_date ?? null;
    return {
      hasActiveDemo: true,
      activeStatus: prod.active_demo_status ? String(prod.active_demo_status) : "scheduled",
      nextAvailableDate: nextDate ? String(nextDate).slice(0, 10) : null,
    };
  }

  return { hasActiveDemo: false, activeStatus: null, nextAvailableDate: null };
}
