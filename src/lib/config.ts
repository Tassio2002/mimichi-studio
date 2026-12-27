// Configurações gerais do negócio. Tudo o que costuma mudar fica aqui.
export const CONFIG = {
  brand: {
    name: "Mi Michi Studio",
    logo: "/logo-mimichi.png",
    logoDark: "/logo-mimichi-dark.png",
  },
  whatsapp: {
    number: "5571986925788",
    orderMessage: "Olá! Quero encomendar uma miniatura do meu pet.",
  },
  socials: {
    instagram: { url: "https://instagram.com/mi.michistudio" },
    threads: { url: "https://threads.net/@mi.michistudio" },
  },
  // Prazo estimado: 10 dias corridos + 5 dias úteis.
  delivery: { calendarDays: 10, businessDays: 5 },
  shipping: { min: 15, max: 30, freeFrom: 350 },
  slots: { defaultPerMonth: 4, min: 0, max: 999, iconDisplayCap: 8, ownerQueryParam: "adm" },
  catalog: { placeholderCount: 6 },
  petTypes: ["cat", "dog", "hamster", "rabbit", "bird", "other"],
  paymentMethods: ["pix", "boleto", "credito", "debito", "entrada"],
  maxPhotosPerPet: 10,
  waitlist: { fee: 50 },
  installments: { count: 12, multiplier: 1.2 },
} as const;

export type PaymentMethodId = "pix" | "credito" | "boleto" | "credito_mp" | "debito_caixa";

// Formas de pagamento da loja e qual provedor processa cada uma.
// InfinitePay: Pix e cartão de crédito (até 12x).
// Mercado Pago: boleto, Linha de Crédito e débito.
export const PAYMENT_METHODS: {
  id: PaymentMethodId;
  provider: "infinitepay" | "mercadopago";
  needsDocument: boolean;
}[] = [
  { id: "pix", provider: "infinitepay", needsDocument: false },
  { id: "credito", provider: "infinitepay", needsDocument: false },
  { id: "boleto", provider: "mercadopago", needsDocument: true },
  { id: "credito_mp", provider: "mercadopago", needsDocument: true },
  { id: "debito_caixa", provider: "mercadopago", needsDocument: true },
];

export const PRODUCT_ORDER = ["chaveiro", "miniatura", "acessorios"] as const;
export type ProductSlug = (typeof PRODUCT_ORDER)[number];

export const DEFAULT_PRICING = {
  products: {
    chaveiro: { price: 59.99, options: ["base", "ring"], singleChoice: true },
    miniatura: { price: 149.99, options: ["base", "nameOnBase", "wings"], singleChoice: false },
    acessorios: {
      price: 179.99,
      options: ["base", "nameOnBase", "wings", "outfit", "extraAccessory"],
      singleChoice: false,
    },
  } as Record<ProductSlug, { price: number; options: string[]; singleChoice: boolean }>,
  optionPrices: {
    base: 4.99,
    ring: 4.99,
    nameOnBase: 9.99,
    wings: 0.99,
    outfit: 19.99,
    extraAccessory: 4.99,
  } as Record<string, number>,
  // Desconto por pet conforme a quantidade de pets no carrinho: 1, 2, 3, 4+.
  petDiscounts: [0, 9.99, 19.99, 29.99],
  shipping: { min: 15, max: 30, freeFrom: 350 },
  installments: { count: 12, multiplier: 1.2 },
};

export type Pricing = typeof DEFAULT_PRICING;

// Produto começa selecionado no orçamento.
export const DEFAULT_QUOTE_PRODUCT: ProductSlug = "miniatura";
export const DEFAULT_PET_TYPE = "cat";
