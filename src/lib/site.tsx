import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchSite } from "./api";
import { CONFIG, DEFAULT_PRICING, PRODUCT_ORDER, type Pricing, type ProductSlug } from "./config";
import { DEFAULT_FAQ, DEFAULT_HOWTO, DEFAULT_TESTIMONIALS, DEFAULT_TEXT } from "./defaults";
import { interpolate } from "./format";
import type { CatalogPhoto, FaqItem, HowToStep, ProductPageSettings, Settings, Testimonial } from "./types";

type Vars = Record<string, string | number>;

interface SiteContextValue {
  loading: boolean;
  text: Record<string, string>;
  settings: Settings;
  t: (key: string, vars?: Vars) => string;
  pricing: Pricing;
  slots: number;
  faq: FaqItem[];
  howto: HowToStep[];
  catalog: CatalogPhoto[];
  testimonials: Testimonial[];
  productPages: Record<string, ProductPageSettings>;
  productName: (slug: ProductSlug | string) => string;
  productPrice: (slug: ProductSlug) => number;
  waLink: (message?: string) => string;
  cta: { waitlist: boolean; label: string; href: string };
}

const SiteContext = createContext<SiteContextValue | null>(null);

const num = (value: unknown, fallback: number) => {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value));
  return Number.isFinite(n) ? n : fallback;
};

function resolvePricing(raw: Settings["pricing"]): Pricing {
  const p = raw ?? {};
  const products = Object.fromEntries(
    PRODUCT_ORDER.map((slug) => [
      slug,
      {
        options: DEFAULT_PRICING.products[slug].options,
        singleChoice: DEFAULT_PRICING.products[slug].singleChoice,
        price: num(p.products?.[slug]?.price, DEFAULT_PRICING.products[slug].price),
      },
    ]),
  ) as Pricing["products"];
  const optionPrices = Object.fromEntries(
    Object.keys(DEFAULT_PRICING.optionPrices).map((key) => [
      key,
      num(p.optionPrices?.[key], DEFAULT_PRICING.optionPrices[key]),
    ]),
  );
  const petDiscounts = DEFAULT_PRICING.petDiscounts.map((fallback, i) =>
    num(p.petDiscounts?.[i], fallback),
  );
  return {
    products,
    optionPrices,
    petDiscounts,
    shipping: {
      min: num(p.shipping?.min, DEFAULT_PRICING.shipping.min),
      max: num(p.shipping?.max, DEFAULT_PRICING.shipping.max),
      freeFrom: num(p.shipping?.freeFrom, DEFAULT_PRICING.shipping.freeFrom),
    },
    installments: {
      count: num(p.installments?.count, DEFAULT_PRICING.installments.count),
      multiplier: num(p.installments?.multiplier, DEFAULT_PRICING.installments.multiplier),
    },
  };
}

export function SiteProvider({ children }: { children: ReactNode }) {
  const { data, isLoading } = useQuery({
    queryKey: ["site"],
    queryFn: fetchSite,
    staleTime: 5 * 60 * 1000,
  });

  const value = useMemo<SiteContextValue>(() => {
    const overrides = data?.text ?? {};
    const settings = data?.settings ?? {};
    const text = { ...DEFAULT_TEXT, ...overrides };

    const t = (key: string, vars?: Vars) => interpolate(text[key] ?? key, vars);
    const pricing = resolvePricing(settings.pricing);
    const slots = num(settings.slots_per_month, CONFIG.slots.defaultPerMonth);
    const faq = Array.isArray(settings.faq) ? settings.faq : DEFAULT_FAQ;
    const howto = Array.isArray(settings.howto) ? settings.howto : DEFAULT_HOWTO;
    const catalog = Array.isArray(settings.catalog) ? settings.catalog : [];
    const testimonials = Array.isArray(settings.testimonials)
      ? settings.testimonials
      : DEFAULT_TESTIMONIALS;
    const productPages = settings.product_pages ?? {};
    const waLink = (message?: string) =>
      `https://wa.me/${CONFIG.whatsapp.number}?text=${encodeURIComponent(
        message ?? CONFIG.whatsapp.orderMessage,
      )}`;

    const waitlist = slots === 0;
    const cta = waitlist
      ? {
          waitlist: true,
          label: t("common.waitlistCta"),
          href: waLink(t("common.waitlistMessage", { fee: String(CONFIG.waitlist.fee) })),
        }
      : { waitlist: false, label: t("common.whatsappCta"), href: waLink() };

    return {
      loading: isLoading,
      text,
      settings,
      t,
      pricing,
      slots,
      faq,
      howto,
      catalog,
      testimonials,
      productPages,
      productName: (slug) => t(`products.${slug}.name`),
      productPrice: (slug) => pricing.products[slug as ProductSlug]?.price ?? 0,
      waLink,
      cta,
    };
  }, [data, isLoading]);

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSite() {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error("useSite deve ser usado dentro de <SiteProvider>");
  return ctx;
}
