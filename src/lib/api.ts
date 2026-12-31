import type {
  AdminOrder,
  AdminOrderPatch,
  LookupOrder,
  OrderTracking,
  PaymentsConfigInput,
  PaymentsConfigPublic,
  PaymentsStatus,
  PublicOrder,
  QuoteLead,
  ShippingConfig,
  ShippingQuote,
  SiteData,
  WaitlistLead,
} from "./types";
import type { PaymentMethodId } from "./config";

const ADMIN_KEY = "mimichi_admin_code";

export const adminCode = {
  get: () => (typeof window === "undefined" ? "" : (localStorage.getItem(ADMIN_KEY) ?? "")),
  set: (code: string) => localStorage.setItem(ADMIN_KEY, code),
  clear: () => localStorage.removeItem(ADMIN_KEY),
};

async function request<T>(url: string, init?: RequestInit & { admin?: boolean }): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.admin) headers.set("x-admin-code", adminCode.get());
  if (init?.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    let message = "request_failed";
    try {
      const body = await res.json();
      if (body?.error) message = String(body.error);
    } catch {
      /* ignora corpo inválido */
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

// ---------- Público ----------

export const fetchSite = () => request<SiteData>("/api/site");

export async function uploadPhoto(file: File, folder: "leads" | "catalog" | "products") {
  if (file.size > 10 * 1024 * 1024) throw new Error("size");
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (file.type && !allowed.includes(file.type)) throw new Error("type");
  const form = new FormData();
  form.append("file", file);
  form.append("folder", folder);
  return request<{ url: string; path: string }>("/api/upload", { method: "POST", body: form });
}

export interface QuoteLeadPayload {
  product: string;
  petCount: number;
  pets: unknown[];
  options: string[];
  unitPrice: number | null;
  totalPrice: number;
  customerName: string;
  phone: string;
  cep: string;
  photoUrls: string[];
  whatsappMessage: string;
  payment: string;
  items: unknown[];
}

export interface WaitlistLeadPayload {
  petCount: number;
  pets: unknown[];
  cep: string;
  payment: string;
  customerName: string;
  phone: string;
  photoUrls: string[];
  whatsappMessage: string;
}

export const createLead = (payload: QuoteLeadPayload) =>
  request<{ ok: true }>("/api/leads", { method: "POST", body: JSON.stringify(payload) });

// Frete na página do produto: usa a configuração salva no admin.
export const quoteShipping = (cep: string, quantity = 1) =>
  request<ShippingQuote>("/api/shipping/quote", {
    method: "POST",
    body: JSON.stringify({ cep, quantity }),
  });

export const createWaitlistLead = (payload: WaitlistLeadPayload) =>
  request<{ ok: true }>("/api/waitlist", { method: "POST", body: JSON.stringify(payload) });

// ---------- Carrinho, pagamento e pedidos ----------

export const fetchPaymentsStatus = () => request<PaymentsStatus>("/api/payments/status");

export interface CheckoutItemPayload {
  product: string;
  productName: string;
  type: string;
  name: string;
  options: Record<string, boolean>;
  photos: string[];
  answers: { label: string; value: string }[];
  shipping: { service_id: number; name: string; company: string };
  // Índice do produto principal no array de itens, quando este item é um upsell.
  upsellOf?: number;
}

export interface CheckoutCustomerPayload {
  name: string;
  phone: string;
  email: string;
  cpf: string;
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface CheckoutPayload {
  items: CheckoutItemPayload[];
  customer: CheckoutCustomerPayload;
  paymentMethod: PaymentMethodId;
}

export interface CheckoutResult {
  ok: true;
  orderId: number;
  token: string;
  redirectUrl: string;
}

export const checkoutOrder = (payload: CheckoutPayload) =>
  request<CheckoutResult>("/api/orders/checkout", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchOrder = (token: string) =>
  request<PublicOrder>(`/api/orders/${encodeURIComponent(token)}`);

export const refreshOrder = (token: string) =>
  request<PublicOrder>(`/api/orders/${encodeURIComponent(token)}/refresh`, { method: "POST" });

// Rastreio do pedido enviado (SuperFrete).
export const fetchOrderTracking = (token: string) =>
  request<OrderTracking>(`/api/orders/${encodeURIComponent(token)}/tracking`);

// Área do cliente: busca pedidos pelo número + telefone ou e-mail da compra.
export const lookupOrders = (orderId: string, contact: string) =>
  request<{ ok: true; orders: LookupOrder[] }>("/api/orders/lookup", {
    method: "POST",
    body: JSON.stringify({ orderId, contact }),
  });

// ---------- Admin ----------

export interface AdminApi {
  verify: (code: string) => Promise<{ ok: true }>;
  getLeads: () => Promise<QuoteLead[]>;
  updateLead: (id: number, patch: { status?: string | null; notes?: string | null }) => Promise<QuoteLead>;
  deleteLead: (id: number) => Promise<{ ok: true }>;
  getWaitlist: () => Promise<WaitlistLead[]>;
  updateWaitlist: (
    id: number,
    patch: { status?: string | null; notes?: string | null },
  ) => Promise<WaitlistLead>;
  deleteWaitlist: (id: number) => Promise<{ ok: true }>;
  saveContent: (items: { key: string; value: string }[]) => Promise<{ ok: true }>;
  deleteContent: (keys: string[]) => Promise<{ ok: true }>;
  saveSetting: (key: string, value: unknown) => Promise<{ ok: true }>;
  saveSlots: (slots: number) => Promise<{ slots: number }>;
  getShippingConfig: () => Promise<ShippingConfig>;
  saveShippingConfig: (patch: ShippingConfigInput) => Promise<ShippingConfig>;
  calculateShipping: (leadId: number, cep?: string) => Promise<ShippingQuote & { ok: true }>;
  getPaymentsConfig: () => Promise<PaymentsConfigPublic>;
  savePaymentsConfig: (patch: PaymentsConfigInput) => Promise<PaymentsConfigPublic>;
  getOrders: () => Promise<AdminOrder[]>;
  updateOrder: (id: number, patch: AdminOrderPatch) => Promise<AdminOrder>;
}

export interface ShippingConfigInput {
  token?: string;
  env?: "sandbox" | "production";
  origin_cep?: string;
  services?: string;
  user_agent?: string;
  package?: { weight: number; height: number; width: number; length: number };
}

const admin = <T,>(url: string, init?: RequestInit) =>
  request<T>(url, { ...init, admin: true });

export const adminApi: AdminApi = {
  verify: (code) =>
    request<{ ok: true }>("/api/admin/login", { method: "POST", body: JSON.stringify({ code }) }),
  getLeads: () => admin<QuoteLead[]>("/api/admin/leads"),
  updateLead: (id, patch) =>
    admin<QuoteLead>(`/api/admin/leads/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteLead: (id) => admin<{ ok: true }>(`/api/admin/leads/${id}`, { method: "DELETE" }),
  getWaitlist: () => admin<WaitlistLead[]>("/api/admin/waitlist"),
  updateWaitlist: (id, patch) =>
    admin<WaitlistLead>(`/api/admin/waitlist/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteWaitlist: (id) => admin<{ ok: true }>(`/api/admin/waitlist/${id}`, { method: "DELETE" }),
  saveContent: (items) =>
    admin<{ ok: true }>("/api/admin/content", { method: "PUT", body: JSON.stringify({ items }) }),
  deleteContent: (keys) =>
    admin<{ ok: true }>("/api/admin/content", { method: "DELETE", body: JSON.stringify({ keys }) }),
  saveSetting: (key, value) =>
    admin<{ ok: true }>("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify({ key, value }),
    }),
  saveSlots: (slots) =>
    admin<{ slots: number }>("/api/admin/slots", {
      method: "PUT",
      body: JSON.stringify({ slots }),
    }),
  getShippingConfig: () => admin<ShippingConfig>("/api/admin/shipping-config"),
  saveShippingConfig: (patch) =>
    admin<ShippingConfig>("/api/admin/shipping-config", {
      method: "PUT",
      body: JSON.stringify(patch),
    }),
  calculateShipping: (leadId, cep) =>
    admin<ShippingQuote & { ok: true }>(`/api/admin/leads/${leadId}/shipping`, {
      method: "POST",
      body: JSON.stringify({ cep }),
    }),
  getPaymentsConfig: () => admin<PaymentsConfigPublic>("/api/admin/payments-config"),
  savePaymentsConfig: (patch) =>
    admin<PaymentsConfigPublic>("/api/admin/payments-config", {
      method: "PUT",
      body: JSON.stringify(patch),
    }),
  getOrders: () => admin<AdminOrder[]>("/api/admin/orders"),
  updateOrder: (id, patch) =>
    admin<AdminOrder>(`/api/admin/orders/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
};
