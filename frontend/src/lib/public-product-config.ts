export type PublicProductVariant = "sales-crm" | "roofing";

/** This app is the roofing CRM; the env var exists only for parity with the Sales CRM build. */
export const PUBLIC_PRODUCT_VARIANT: PublicProductVariant =
  import.meta.env.VITE_PUBLIC_PRODUCT_VARIANT === "sales-crm" ? "sales-crm" : "roofing";

export const isRoofingProductVariant = PUBLIC_PRODUCT_VARIANT === "roofing";
export const isRoofingPublicMarketingEnabled = isRoofingProductVariant;
