import type { PaymentMethodId, Pricing, ProductSlug } from "./config";

export type PetType = "cat" | "dog" | "hamster" | "rabbit" | "bird" | "other";

export interface UploadedPhoto {
  url: string;
  path: string;
}

export interface ItemAnswer {
  label: string;
  value: string;
}

export type ProductFormFieldType =
  | "short"
  | "paragraph"
  | "choice"
  | "checkboxes"
  | "dropdown"
  | "date"
  | "file";

export interface ProductFormField {
  id: string;
  label: string;
  type: ProductFormFieldType;
  options?: string[];
  required?: boolean;
}

export interface ProductFormSettings {
  title?: string;
  description?: string;
  fields?: ProductFormField[];
}

export interface QuotePet {
  id: number;
  product: ProductSlug;
  type: PetType;
  name: string;
  options: Record<string, boolean>;
  answers: Record<string, string | string[]>;
  photos: UploadedPhoto[];
  uploading: boolean;
}

export interface PricingSettings extends Pricing {}

export interface Upsell {
  id: string;
  product: ProductSlug;
  discountPercent: number;
}

export interface ProductPageSettings {
  longDesc?: string;
  includes?: string[];
  measures?: { height?: string; weight?: string };
  photos?: string[];
  form?: ProductFormSettings;
  upsells?: Upsell[];
}

export interface CatalogPhoto {
  url: string;
}

export interface Testimonial {
  name: string;
  pet: string;
  text: string;
}

export interface FaqItem {
  title: string;
  answer: string;
}

export interface HowToStep {
  title: string;
  desc: string;
}

export interface Settings {
  pricing?: Partial<PricingSettings>;
  catalog?: CatalogPhoto[];
  testimonials?: Testimonial[];
  product_pages?: Record<string, ProductPageSettings>;
  faq?: FaqItem[];
  howto?: HowToStep[];
  slots_per_month?: number;
}

export interface SiteData {
  text: Record<string, string>;
  settings: Settings;
}

export interface ShippingOption {
  id: number;
  name: string;
  company: string;
  price: number | null;
  delivery_time: number | null;
  delivery_min: number | null;
  delivery_max: number | null;
  error: string | null;
}

export interface ShippingQuote {
  cep: string;
  origin_cep?: string;
  quoted_at: string;
  options: ShippingOption[];
}

export interface ShippingConfig {
  configured: boolean;
  token_from_env: boolean;
  env: "sandbox" | "production";
  origin_cep: string;
  services: string;
  user_agent: string;
  package: { weight: number; height: number; width: number; length: number };
}

export interface QuoteLead {
  id: number;
  created_at: string;
  product: string;
  pet_count: number;
  pets: { product?: string; type: string; name: string; options?: string[] }[];
  options: string[];
  unit_price: number | null;
  total_price: number | null;
  customer_name: string | null;
  phone: string | null;
  cep: string | null;
  photo_urls: string[];
  whatsapp_message: string;
  payment: string | null;
  items: unknown[];
  status?: string | null;
  notes?: string | null;
  shipping_quote?: ShippingQuote | null;
  email?: string | null;
  cpf?: string | null;
  order_id?: number | null;
}

export interface PaymentsStatus {
  providers: { mercadopago: boolean; infinitepay: boolean };
  methods: Record<PaymentMethodId, boolean>;
}

export interface PaymentsConfigPublic {
  mercadopago: { configured: boolean; token_from_env: boolean };
  infinitepay: {
    configured: boolean;
    handle: string;
    handle_from_env: boolean;
    api_key_from_env: boolean;
  };
  public_url: string;
  public_url_from_env: boolean;
  methods: Record<PaymentMethodId, boolean>;
}

export interface PaymentsConfigInput {
  mp_access_token?: string;
  infinitepay_handle?: string;
  infinitepay_api_key?: string;
  public_url?: string;
}

export interface OrderShipping {
  service_id: number;
  name: string;
  company: string;
  price: number;
  delivery_time: number | null;
  delivery_min: number | null;
  delivery_max: number | null;
}

export interface OrderItem {
  product: ProductSlug;
  product_name: string;
  type: string;
  name: string;
  options: string[];
  photos: string[];
  answers?: ItemAnswer[];
  unit_price: number;
  shipping?: OrderShipping;
}

// Etapas do pedido depois do pagamento, na ordem em que aparecem no site.
export type FulfillmentStatus = "paid" | "separating" | "producing" | "packing" | "shipped" | "delivered";

export interface FulfillmentEntry {
  status: FulfillmentStatus;
  at: string | null;
}

export interface PublicOrder {
  id: number;
  status: "pending" | "paid" | "canceled";
  payment_method: PaymentMethodId;
  provider: "infinitepay" | "mercadopago";
  created_at: string;
  paid_at: string | null;
  pet_count: number;
  subtotal: number;
  discount_per_pet: number;
  discount_total: number;
  items_total: number;
  shipping_total: number;
  total: number;
  items: OrderItem[];
  customer: { name: string; cep: string };
  fulfillment_status: FulfillmentStatus | null;
  fulfillment_history: FulfillmentEntry[];
  tracking_code: string | null;
}

export interface OrderTrackingEvent {
  date: string;
  status: string;
  description: string;
  unit: string;
}

export interface OrderTracking {
  ok: true;
  code: string;
  found: boolean;
  carrier: string;
  status: string;
  estimated_delivery: string | null;
  delayed: boolean;
  delivered: boolean;
  events: OrderTrackingEvent[];
  fallback_url: string | null;
  fetched_at: string;
}

export interface LookupOrder extends PublicOrder {
  token: string;
}

export interface AdminOrderCustomer {
  name?: string;
  phone?: string;
  email?: string;
  cpf?: string;
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
}

export interface AdminOrder extends Omit<PublicOrder, "customer"> {
  customer: AdminOrderCustomer;
}

export interface AdminOrderPatch {
  fulfillment_status?: FulfillmentStatus;
  tracking_code?: string;
}

export interface WaitlistLead {
  id: number;
  created_at: string;
  pet_count: number;
  pets: { type: string; name: string }[];
  cep: string | null;
  payment: string | null;
  customer_name: string | null;
  phone: string | null;
  photo_urls: string[];
  whatsapp_message: string;
  status?: string | null;
  notes?: string | null;
}
