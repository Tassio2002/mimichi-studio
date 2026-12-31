import type { Pricing, ProductSlug } from "./config";

export const OPTION_KEYS = ["base", "ring", "nameOnBase", "wings", "outfit", "extraAccessory"];

export const round2 = (value: number) => Math.round(value * 100) / 100;

// Preço de um pet com as opções marcadas (mesma regra do servidor).
export function unitPriceOf(
  product: ProductSlug,
  options: Record<string, boolean>,
  pricing: Pricing,
): number {
  const data = pricing.products[product];
  if (!data) return 0;
  if (data.singleChoice) return data.price;
  let price = data.price;
  if (options.nameOnBase) price += pricing.optionPrices.nameOnBase;
  else if (options.base) price += pricing.optionPrices.base;
  if (options.ring) price += pricing.optionPrices.ring;
  if (options.wings) price += pricing.optionPrices.wings;
  if (options.outfit) price += pricing.optionPrices.outfit;
  if (options.extraAccessory) price += pricing.optionPrices.extraAccessory;
  return round2(price);
}

export interface PricedItem {
  id?: string | number;
  product: ProductSlug;
  options: Record<string, boolean>;
  upsellOf?: string;
  upsellDiscount?: number;
}

// Preço do item no carrinho. O desconto de upsell só vale enquanto o produto
// principal continuar no carrinho.
export function itemPrice(item: PricedItem, pricing: Pricing, items: PricedItem[] = []): number {
  const base = unitPriceOf(item.product, item.options, pricing);
  const linked = Boolean(item.upsellOf) && items.some((other) => other.id === item.upsellOf);
  if (!linked) return base;
  const percent = Math.min(100, Math.max(0, item.upsellDiscount ?? 0));
  return round2(base * (1 - percent / 100));
}

// Subtotal dos itens com o desconto por quantidade de pets.
export function cartSummary(items: PricedItem[], pricing: Pricing) {
  const count = items.length;
  const subtotal = round2(
    items.reduce((sum, item) => sum + itemPrice(item, pricing, items), 0),
  );
  const discount =
    count > 0 ? (pricing.petDiscounts[Math.min(count, pricing.petDiscounts.length) - 1] ?? 0) : 0;
  const discountTotal = round2(discount * count);
  const itemsTotal = round2(Math.max(0, subtotal - discountTotal));
  return { count, subtotal, discount, discountTotal, itemsTotal };
}
