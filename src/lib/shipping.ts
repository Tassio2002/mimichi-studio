import type { ShippingOption } from "./types";

export const SHIPPING_ERRORS = [
  "invalid_cep",
  "invalid_origin_cep",
  "not_configured",
  "invalid_token",
  "no_result",
  "superfrete_error",
  "network",
] as const;

export type ShippingErrorCode = (typeof SHIPPING_ERRORS)[number];

export const shippingErrorCode = (error: unknown): ShippingErrorCode | "default" => {
  const code = error instanceof Error ? error.message : "";
  return (SHIPPING_ERRORS as readonly string[]).includes(code)
    ? (code as ShippingErrorCode)
    : "default";
};

// Nome amigável do serviço: "Loggi", "Correios · PAC", "Jadlog Package"...
export function serviceLabel(option: ShippingOption) {
  const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
  const name = option.name.trim();
  const company = option.company.trim();
  if (!company) return name;
  if (name.toUpperCase() === company.toUpperCase()) return cap(company);
  if (name.toUpperCase().startsWith(`${company.toUpperCase()}.`)) {
    return `${cap(company)} ${cap(name.slice(company.length + 1))}`;
  }
  return `${cap(company)} · ${name}`;
}

export function deliveryLabel(
  option: ShippingOption,
  t: (key: string, vars?: Record<string, string | number>) => string,
) {
  const { delivery_min: min, delivery_max: max, delivery_time: time } = option;
  if (min != null && max != null && max > min) {
    return t("products.detail.shippingDaysRange", { min, max });
  }
  const days = min ?? time;
  if (days != null) return t("products.detail.shippingDays", { count: days });
  return "";
}

export const sortByPrice = (options: ShippingOption[]) =>
  [...options].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));

export const formatCep = (cep: string) => cep.replace(/^(\d{5})(\d{3})$/, "$1-$2");
