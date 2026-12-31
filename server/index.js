import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import multer from "multer";

// Carrega variáveis do arquivo .env (se existir), sem dependências externas.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const envFile = path.join(ROOT, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

const PORT = Number(process.env.PORT) || 8787;
const ADMIN_CODE = process.env.ADMIN_CODE || "mimichi123";

// SuperFrete (cálculo de frete). O token fica só no servidor.
const SUPERFRETE_API = {
  sandbox: "https://sandbox.superfrete.com",
  production: "https://api.superfrete.com",
};
const SHIPPING_DEFAULTS = {
  env: "production",
  services: "1,2,17,3,31",
  package: { weight: 0.3, height: 8, width: 12, length: 16 },
  user_agent: "Mi Michi Studio (contato@mimichistudio.com.br)",
};
const DATA_DIR = path.join(ROOT, ".data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const UPLOADS_DIR = path.join(ROOT, "uploads");
const DIST_DIR = path.join(ROOT, "dist");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// ---------- Banco de dados em arquivo JSON ----------
const EMPTY_DB = {
  content: {},
  settings: {},
  leads: [],
  waitlist: [],
  shipping: {},
  payments: {},
  orders: [],
  nextLeadId: 1,
  nextWaitlistId: 1,
  nextOrderId: 1,
};

function loadDb() {
  try {
    return { ...EMPTY_DB, ...JSON.parse(fs.readFileSync(DB_FILE, "utf8")) };
  } catch {
    return structuredClone(EMPTY_DB);
  }
}

let db = loadDb();
function saveDb() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// ---------- Utilidades ----------
const ALLOWED_FOLDERS = ["leads", "catalog", "products"];
const EXT_BY_MIME = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function requireAdmin(req, res, next) {
  const code = req.header("x-admin-code") ?? "";
  if (!safeEqual(code, ADMIN_CODE)) {
    return res.status(401).json({ error: "invalid_code" });
  }
  next();
}

const text = (value, max = 2000) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const onlyDigits = (value) => String(value ?? "").replace(/\D/g, "");

const clampNumber = (value, fallback, min, max) => {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

// Configuração do frete: variáveis de ambiente têm prioridade sobre o que foi salvo no admin.
function getShippingConfig() {
  const saved = db.shipping ?? {};
  const pkg = saved.package ?? {};
  return {
    token: text(process.env.SUPERFRETE_TOKEN || saved.token || "", 400),
    token_from_env: Boolean(process.env.SUPERFRETE_TOKEN),
    env: (process.env.SUPERFRETE_ENV || saved.env) === "production" ? "production" : "sandbox",
    origin_cep: onlyDigits(process.env.SUPERFRETE_ORIGIN_CEP || saved.origin_cep || ""),
    services: normalizeServices(process.env.SUPERFRETE_SERVICES || saved.services || SHIPPING_DEFAULTS.services),
    user_agent: text(
      process.env.SUPERFRETE_USER_AGENT || saved.user_agent || SHIPPING_DEFAULTS.user_agent,
      160,
    ),
    package: {
      weight: clampNumber(pkg.weight, SHIPPING_DEFAULTS.package.weight, 0.001, 120),
      height: clampNumber(pkg.height, SHIPPING_DEFAULTS.package.height, 1, 200),
      width: clampNumber(pkg.width, SHIPPING_DEFAULTS.package.width, 1, 200),
      length: clampNumber(pkg.length, SHIPPING_DEFAULTS.package.length, 1, 200),
    },
  };
}

function normalizeServices(value) {
  const ids = String(value ?? "")
    .split(",")
    .map((item) => onlyDigits(item))
    .filter(Boolean);
  return ids.length > 0 ? ids.join(",") : SHIPPING_DEFAULTS.services;
}

function publicShippingConfig() {
  const cfg = getShippingConfig();
  return {
    configured: Boolean(cfg.token),
    token_from_env: cfg.token_from_env,
    env: cfg.env,
    origin_cep: cfg.origin_cep,
    services: cfg.services,
    user_agent: cfg.user_agent,
    package: cfg.package,
  };
}

// Cotação na SuperFrete usando sempre a configuração atual do admin (token, ambiente,
// CEP de origem, serviços e embalagem). Retorna { quote } ou { error }.
async function fetchSuperfreteQuote(destination, quantity) {
  const cfg = getShippingConfig();
  if (!cfg.token) return { error: "not_configured" };
  if (cfg.origin_cep.length !== 8) return { error: "invalid_origin_cep" };

  const baseUrl =
    (process.env.SUPERFRETE_API_URL || "").replace(/\/+$/, "") || SUPERFRETE_API[cfg.env];
  const payload = {
    from: { postal_code: cfg.origin_cep },
    to: { postal_code: destination },
    services: cfg.services,
    products: [{ quantity, ...cfg.package }],
  };

  let response;
  try {
    response = await fetch(`${baseUrl}/api/v0/calculator`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "User-Agent": cfg.user_agent,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    return { error: "network" };
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      return { error: "invalid_token" };
    }
    const errors = data && typeof data === "object" ? data.errors : null;
    if (errors && typeof errors === "object") {
      const keys = Object.keys(errors);
      if (keys.some((key) => key.endsWith("destination_postcode"))) return { error: "invalid_cep" };
      if (keys.some((key) => key.endsWith("origin_postcode"))) return { error: "invalid_origin_cep" };
      if ("freight.calculator.no_result" in errors) return { error: "no_result" };
    }
    return { error: "superfrete_error" };
  }

  const list = Array.isArray(data) ? data : [];
  const options = list
    .map((item) => {
      const range = item?.delivery_range ?? {};
      return {
        id: Number(item?.id) || 0,
        name: text(item?.name, 80),
        company: text(item?.company?.name, 80),
        price: typeof item?.price === "number" ? item.price : null,
        delivery_time: Number.isFinite(Number(item?.delivery_time)) ? Number(item.delivery_time) : null,
        delivery_min: Number.isFinite(Number(range.min)) ? Number(range.min) : null,
        delivery_max: Number.isFinite(Number(range.max)) ? Number(range.max) : null,
        error: typeof item?.error === "string" ? item.error : null,
      };
    })
    .filter((item) => item.name);

  if (options.length === 0) return { error: "no_result" };

  return {
    quote: {
      cep: destination,
      origin_cep: cfg.origin_cep,
      quoted_at: new Date().toISOString(),
      options,
    },
  };
}

// ---------- Pagamentos (Mercado Pago e InfinitePay) ----------
// O token/chave fica só no servidor. O navegador só recebe se o provedor está configurado.
const PAYMENT_PROVIDERS = {
  pix: "infinitepay",
  credito: "infinitepay",
  boleto: "mercadopago",
  credito_mp: "mercadopago",
  debito_caixa: "mercadopago",
};
const MP_API = "https://api.mercadopago.com";
const INFINITEPAY_API = "https://api.checkout.infinitepay.io";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getPaymentsConfig() {
  const saved = db.payments ?? {};
  const mpToken = text(process.env.MP_ACCESS_TOKEN || saved.mp_access_token || "", 400);
  const ipHandle = text(process.env.INFINITEPAY_HANDLE || saved.infinitepay_handle || "", 120).replace(/^\$/, "");
  const ipKey = text(process.env.INFINITEPAY_API_KEY || saved.infinitepay_api_key || "", 400);
  const publicUrl = text(process.env.PUBLIC_URL || saved.public_url || "", 300).replace(/\/+$/, "");
  return {
    mp_token: mpToken,
    ip_handle: ipHandle,
    ip_key: ipKey,
    public_url: publicUrl,
    mp_from_env: Boolean(process.env.MP_ACCESS_TOKEN),
    ip_handle_from_env: Boolean(process.env.INFINITEPAY_HANDLE),
    ip_key_from_env: Boolean(process.env.INFINITEPAY_API_KEY),
    public_url_from_env: Boolean(process.env.PUBLIC_URL),
  };
}

// Quais formas de pagamento estão prontas para uso agora.
function paymentMethodsAvailability(cfg) {
  const mp = Boolean(cfg.mp_token);
  const ip = Boolean(cfg.ip_handle && cfg.ip_key);
  return {
    pix: ip,
    credito: ip,
    boleto: mp,
    credito_mp: mp,
    debito_caixa: mp,
  };
}

function publicPaymentsConfig() {
  const cfg = getPaymentsConfig();
  return {
    mercadopago: { configured: Boolean(cfg.mp_token), token_from_env: cfg.mp_from_env },
    infinitepay: {
      configured: Boolean(cfg.ip_handle && cfg.ip_key),
      handle: cfg.ip_handle,
      handle_from_env: cfg.ip_handle_from_env,
      api_key_from_env: cfg.ip_key_from_env,
    },
    public_url: cfg.public_url,
    public_url_from_env: cfg.public_url_from_env,
    methods: paymentMethodsAvailability(cfg),
  };
}

// Endereço público do site, usado nos links de retorno e nos webhooks dos provedores.
function publicBaseUrl(req) {
  const cfg = getPaymentsConfig();
  if (cfg.public_url) return cfg.public_url;
  const host = req.get("host");
  const proto = (req.get("x-forwarded-proto") || req.protocol || "https").split(",")[0].trim();
  return `${proto}://${host}`;
}

// Preços: mesma regra do site (src/lib/config.ts), recalculada no servidor para
// que o valor cobrado não dependa do que o navegador envia.
const PRICING_DEFAULTS = {
  products: {
    chaveiro: { price: 59.99, options: ["base", "ring"], singleChoice: true },
    miniatura: { price: 149.99, options: ["base", "nameOnBase", "wings"], singleChoice: false },
    acessorios: {
      price: 179.99,
      options: ["base", "nameOnBase", "wings", "outfit", "extraAccessory"],
      singleChoice: false,
    },
  },
  optionPrices: { base: 4.99, ring: 4.99, nameOnBase: 9.99, wings: 0.99, outfit: 19.99, extraAccessory: 4.99 },
  petDiscounts: [0, 9.99, 19.99, 29.99],
  shipping: { min: 15, max: 30, freeFrom: 350 },
  installments: { count: 12, multiplier: 1.2 },
};
const PRODUCT_SLUGS = Object.keys(PRICING_DEFAULTS.products);

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

function resolvePricing() {
  const raw = db.settings?.pricing ?? {};
  const products = Object.fromEntries(
    PRODUCT_SLUGS.map((slug) => [
      slug,
      {
        ...PRICING_DEFAULTS.products[slug],
        price: clampNumber(raw.products?.[slug]?.price, PRICING_DEFAULTS.products[slug].price, 0, 100000),
      },
    ]),
  );
  const optionPrices = Object.fromEntries(
    Object.keys(PRICING_DEFAULTS.optionPrices).map((key) => [
      key,
      clampNumber(raw.optionPrices?.[key], PRICING_DEFAULTS.optionPrices[key], 0, 100000),
    ]),
  );
  const petDiscounts = PRICING_DEFAULTS.petDiscounts.map((fallback, index) =>
    clampNumber(raw.petDiscounts?.[index], fallback, 0, 100000),
  );
  return { products, optionPrices, petDiscounts };
}

function unitPriceOf(slug, options, pricing) {
  const product = pricing.products[slug];
  if (!product) return 0;
  if (product.singleChoice) return product.price;
  const o = options && typeof options === "object" ? options : {};
  let price = product.price;
  if (o.nameOnBase) price += pricing.optionPrices.nameOnBase;
  else if (o.base) price += pricing.optionPrices.base;
  if (o.ring) price += pricing.optionPrices.ring;
  if (o.wings) price += pricing.optionPrices.wings;
  if (o.outfit) price += pricing.optionPrices.outfit;
  if (o.extraAccessory) price += pricing.optionPrices.extraAccessory;
  return round2(price);
}

// Cria o link de pagamento da InfinitePay (Pix ou cartão de crédito).
async function createInfinitePayLink(order, cfg, baseUrl) {
  const base = (process.env.INFINITEPAY_API_URL || INFINITEPAY_API).replace(/\/+$/, "");
  const discountCents = Math.round(order.discount_per_pet * 100);
  const lines = order.items.map((item) => ({
    quantity: 1,
    price: Math.max(0, Math.round(item.unit_price * 100) - discountCents),
    description: `${item.product_name} - ${item.name}`.slice(0, 200),
  }));
  const totalCents = Math.round(order.total * 100);
  const difference = totalCents - lines.reduce((sum, line) => sum + line.price, 0);
  if (difference > 0) lines.push({ quantity: 1, price: difference, description: "Frete" });

  const res = await fetch(`${base}/links`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": cfg.ip_key },
    body: JSON.stringify({
      handle: cfg.ip_handle,
      order_nsu: order.nsu,
      redirect_url: `${baseUrl}/pedido/${order.token}`,
      webhook_url: `${baseUrl}/api/payments/webhook/infinitepay`,
      items: lines,
      customer: {
        name: order.customer.name,
        email: order.customer.email || undefined,
        phone_number: `+55${onlyDigits(order.customer.phone)}`,
      },
      options: {
        payment_methods_enabled: order.payment_method === "pix" ? ["pix"] : ["credit_card"],
      },
    }),
    signal: AbortSignal.timeout(25000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.url) {
    throw new Error(`infinitepay: ${data?.message || data?.error || res.status}`);
  }
  return { redirect_url: data.url };
}

// Cria a preferência do Mercado Pago (Checkout Pro).
// boleto: só boleto; credito_mp: Linha de Crédito (purpose onboarding_credits);
// debito_caixa: só cartão de débito.
async function createMercadoPagoPreference(order, cfg, baseUrl) {
  const base = (process.env.MP_API_URL || MP_API).replace(/\/+$/, "");
  const method = order.payment_method;
  const discountCents = Math.round(order.discount_per_pet * 100);
  const items = order.items.map((item) => {
    const cents = Math.max(0, Math.round(item.unit_price * 100) - discountCents);
    return {
      title: `${item.product_name} - ${item.name}`.slice(0, 200),
      quantity: 1,
      currency_id: "BRL",
      unit_price: cents / 100,
    };
  });
  const totalCents = Math.round(order.total * 100);
  const linesSum = items.reduce((sum, item) => sum + Math.round(item.unit_price * 100), 0);
  const freightCents = totalCents - linesSum;
  if (freightCents > 0) {
    items.push({ title: "Frete", quantity: 1, currency_id: "BRL", unit_price: freightCents / 100 });
  }

  // O Mercado Pago não deixa excluir "Dinheiro em conta" (account_money):
  // se ele for enviado em excluded_payment_types, a preferência é recusada.
  const paymentMethods = { installments: 12 };
  const exclude = (types) => types.map((id) => ({ id }));
  if (method === "boleto") {
    paymentMethods.excluded_payment_types = exclude([
      "credit_card",
      "debit_card",
      "bank_transfer",
      "prepaid_card",
      "digital_currency",
      "voucher_card",
      "crypto_transfer",
    ]);
  } else if (method === "debito_caixa") {
    paymentMethods.excluded_payment_types = exclude([
      "credit_card",
      "ticket",
      "bank_transfer",
      "prepaid_card",
      "digital_currency",
      "voucher_card",
      "crypto_transfer",
    ]);
  }

  const c = order.customer;
  const body = {
    items,
    external_reference: order.nsu,
    payer: {
      name: c.name,
      email: c.email,
      identification: { type: "CPF", number: c.cpf },
      address: {
        zip_code: c.cep.replace(/^(\d{5})(\d{3})$/, "$1-$2"),
        street_name: c.street,
        street_number: c.number,
        neighborhood: c.neighborhood,
        city: c.city,
        federal_unit: c.state,
      },
    },
    payment_methods: paymentMethods,
    back_urls: {
      success: `${baseUrl}/pedido/${order.token}`,
      pending: `${baseUrl}/pedido/${order.token}`,
      failure: `${baseUrl}/pedido/${order.token}`,
    },
    auto_return: "approved",
    notification_url: `${baseUrl}/api/payments/webhook/mercadopago`,
    statement_descriptor: "MIMICHI STUDIO",
    ...(method === "credito_mp" ? { purpose: "onboarding_credits" } : {}),
  };

  const res = await fetch(`${base}/checkout/preferences`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.mp_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`mercadopago: ${data?.message || res.status}`);
  const isTest = /^TEST-/i.test(cfg.mp_token);
  const url = isTest ? data.sandbox_init_point : data.init_point;
  if (!url) throw new Error("mercadopago: sem init_point");
  return { redirect_url: url, preference_id: data.id || null };
}

async function createPaymentForOrder(order, cfg, baseUrl) {
  if (order.provider === "infinitepay") return createInfinitePayLink(order, cfg, baseUrl);
  return createMercadoPagoPreference(order, cfg, baseUrl);
}

// ---------- Acompanhamento do pedido ----------
// Etapas depois do pagamento. A dona do site muda a etapa na aba "Pedidos online".
const FULFILLMENT_STATUSES = ["paid", "separating", "producing", "packing", "shipped", "delivered"];

const normalizeTrackingCode = (value) => text(value, 60).replace(/\s+/g, "").toUpperCase();

function fulfillmentStage(order) {
  if (FULFILLMENT_STATUSES.includes(order.fulfillment_status)) return order.fulfillment_status;
  return order.status === "paid" ? "paid" : null;
}

function fulfillmentHistory(order) {
  const list = Array.isArray(order.fulfillment_history) ? order.fulfillment_history : [];
  const clean = list
    .filter((item) => item && FULFILLMENT_STATUSES.includes(item.status))
    .map((item) => ({ status: item.status, at: item.at || null }));
  if (clean.length === 0) {
    const stage = fulfillmentStage(order);
    if (stage) clean.push({ status: stage, at: order.paid_at || order.created_at || null });
  }
  return clean;
}

// Rastreio: usa a API pública de rastreamento da SuperFrete (não precisa de chave).
const SUPERFRETE_TRACKING_URL = (process.env.SUPERFRETE_TRACKING_URL || "https://rastreamento.superfrete.com").replace(/\/+$/, "");
const TRACKING_CACHE_MS = 5 * 60 * 1000;
const trackingCache = new Map();

function formatTrackingDate(value) {
  const raw = String(value ?? "").trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}${iso[4] ? ` ${iso[4]}:${iso[5]}` : ""}`;
  return raw;
}

// Códigos no padrão dos Correios (AA999999999BR) também ganham o link do site deles.
function trackingFallbackUrl(code) {
  if (/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(code)) {
    return `https://rastreamento.correios.com.br/app/index.php?objeto=${encodeURIComponent(code)}`;
  }
  return null;
}

async function fetchTracking(code) {
  const cached = trackingCache.get(code);
  if (cached && Date.now() - cached.at < TRACKING_CACHE_MS) return { data: cached.data };

  let response;
  try {
    response = await fetch(`${SUPERFRETE_TRACKING_URL}/public/tracking/${encodeURIComponent(code)}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mi Michi Studio/1.0 (contato@mimichistudio.com.br)",
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return { error: "network" };
  }
  const raw = await response.json().catch(() => null);
  if (!response.ok || !raw) return { error: "tracking_unavailable" };

  const provider = raw.provider_tracking ?? {};
  const events = Array.isArray(provider.tracking?.eventos) ? provider.tracking.eventos : [];
  const status = text(provider.shipmentStatus || provider.tracking?.status || "", 120);
  const data = {
    code,
    found: provider.success === true,
    carrier: text(provider.provider || "", 60),
    status,
    estimated_delivery: provider.previsaoEntrega ? formatTrackingDate(provider.previsaoEntrega) : null,
    delayed: Boolean(raw.is_delayed || provider.show_em_atraso_badge),
    delivered: /entregue|delivered/i.test(status),
    events: events.slice(0, 60).map((event) => ({
      date: formatTrackingDate(event?.data),
      status: text(event?.status, 120),
      description: text(event?.descricao, 240),
      unit: text(event?.unidade, 160),
    })),
    fallback_url: trackingFallbackUrl(code),
    fetched_at: new Date().toISOString(),
  };
  trackingCache.set(code, { at: Date.now(), data });
  return { data };
}

function publicOrder(order) {
  const stage = fulfillmentStage(order);
  const showTracking = stage === "shipped" || stage === "delivered";
  return {
    id: order.id,
    status: order.status,
    payment_method: order.payment_method,
    provider: order.provider,
    created_at: order.created_at,
    paid_at: order.paid_at || null,
    pet_count: order.pet_count,
    subtotal: order.subtotal,
    discount_per_pet: order.discount_per_pet,
    discount_total: order.discount_total,
    items_total: order.items_total,
    shipping_total: order.shipping_total,
    total: order.total,
    items: order.items,
    customer: { name: order.customer?.name || "", cep: order.customer?.cep || "" },
    fulfillment_status: stage,
    fulfillment_history: fulfillmentHistory(order),
    tracking_code: showTracking ? order.tracking_code || null : null,
  };
}

function adminOrder(order) {
  return {
    ...publicOrder(order),
    paid_at: order.paid_at || null,
    tracking_code: order.tracking_code || null,
    items: order.items,
    customer: order.customer ?? {},
  };
}

function markOrderPaid(order, info = {}) {
  if (!order || order.status === "paid") return;
  const paidAt = new Date().toISOString();
  order.status = "paid";
  order.paid_at = paidAt;
  order.payment = { ...(order.payment || {}), ...info, status: "paid", updated_at: paidAt };
  if (!FULFILLMENT_STATUSES.includes(order.fulfillment_status)) {
    order.fulfillment_status = "paid";
    order.fulfillment_history = [
      ...(Array.isArray(order.fulfillment_history) ? order.fulfillment_history : []),
      { status: "paid", at: paidAt },
    ];
  }
  if (order.lead_id) {
    const lead = db.leads.find((item) => item.id === order.lead_id);
    if (lead) lead.status = "paid";
  }
  saveDb();
}

async function fetchMercadoPagoPayment(paymentId, token) {
  const base = (process.env.MP_API_URL || MP_API).replace(/\/+$/, "");
  const res = await fetch(`${base}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

async function applyMercadoPagoPayment(payment) {
  if (!payment) return false;
  const order = db.orders.find((item) => item.nsu === payment.external_reference);
  if (!order) return false;
  order.payment = {
    ...(order.payment || {}),
    payment_id: payment.id || null,
    payment_status: payment.status || null,
    payment_status_detail: payment.status_detail || null,
    updated_at: new Date().toISOString(),
  };
  if (payment.status === "approved") markOrderPaid(order, { payment_id: payment.id || null, payment_status: "approved" });
  else saveDb();
  return true;
}

// Confere na InfinitePay se o pagamento foi mesmo aprovado (o webhook não tem assinatura).
async function checkInfinitePayPayment(cfg, order, transactionNsu, slug) {
  const base = (process.env.INFINITEPAY_API_URL || INFINITEPAY_API).replace(/\/+$/, "");
  const res = await fetch(`${base}/payment_check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      handle: cfg.ip_handle,
      order_nsu: order.nsu,
      transaction_nsu: transactionNsu,
      slug,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => null);
  if (!data || data.success !== true || data.paid !== true) return false;
  if (data.paid_amount != null) {
    const paidCents = Number(data.paid_amount);
    if (Number.isFinite(paidCents) && paidCents + 1 < Math.round(order.total * 100)) return false;
  }
  return true;
}

function orderMessage(order) {
  const lines = [`Pedido online #${order.id}`];
  order.items.forEach((item) => {
    lines.push(
      `• ${item.product_name} — ${item.name} (${item.unit_price.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })})`,
    );
    (item.answers || []).forEach((answer) => lines.push(`  ${answer.label}: ${answer.value}`));
    if (item.shipping) {
      lines.push(
        `  Frete: ${item.shipping.company ? `${item.shipping.company} · ` : ""}${item.shipping.name} — ${item.shipping.price.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`,
      );
    }
  });
  lines.push(`Itens: ${order.items_total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`);
  lines.push(`Frete: ${order.shipping_total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`);
  lines.push(`Total: ${order.total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`);
  lines.push(`Pagamento: ${order.payment_method}`);
  lines.push(`Cliente: ${order.customer.name} · ${order.customer.phone}`);
  lines.push(`Entrega: ${order.customer.street}, ${order.customer.number} — ${order.customer.neighborhood}, ${order.customer.city}/${order.customer.state} — CEP ${order.customer.cep}`);
  return lines.join("\n");
}

// ---------- Upload de fotos ----------
const storage = multer.diskStorage({
  destination(req, _file, cb) {
    const folder = ALLOWED_FOLDERS.includes(req.body?.folder) ? req.body.folder : "leads";
    req.uploadFolder = folder;
    const dir = path.join(UPLOADS_DIR, folder);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename(req, file, cb) {
    const ext = EXT_BY_MIME[file.mimetype] ?? "jpg";
    cb(null, `${crypto.randomUUID()}.${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (EXT_BY_MIME[file.mimetype]) cb(null, true);
    else cb(new Error("type"));
  },
});

// ---------- App ----------
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(UPLOADS_DIR, { maxAge: "30d" }));

// Conteúdo público do site (textos e configurações).
app.get("/api/site", (_req, res) => {
  res.json({ text: db.content, settings: db.settings });
});

// Situação das formas de pagamento (sem expor tokens).
app.get("/api/payments/status", (_req, res) => {
  const cfg = getPaymentsConfig();
  res.json({
    providers: {
      mercadopago: Boolean(cfg.mp_token),
      infinitepay: Boolean(cfg.ip_handle && cfg.ip_key),
    },
    methods: paymentMethodsAvailability(cfg),
  });
});

// Fecha o pedido do carrinho: recalcula preços e fretes no servidor e cria o
// link de pagamento na InfinitePay (Pix/crédito) ou no Mercado Pago (boleto,
// Linha de Crédito, débito).
app.post("/api/orders/checkout", async (req, res) => {
  const body = req.body ?? {};
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length < 1 || rawItems.length > 20) return res.status(400).json({ error: "invalid_items" });

  const method = text(body.paymentMethod, 40);
  const provider = PAYMENT_PROVIDERS[method];
  if (!provider) return res.status(400).json({ error: "invalid_payment_method" });
  const cfg = getPaymentsConfig();
  if (!paymentMethodsAvailability(cfg)[method]) return res.status(400).json({ error: "payment_unavailable" });

  const raw = body.customer ?? {};
  const customer = {
    name: text(raw.name, 120),
    phone: onlyDigits(raw.phone).slice(0, 13),
    email: text(raw.email, 160),
    cpf: onlyDigits(raw.cpf).slice(0, 11),
    cep: onlyDigits(raw.cep).slice(0, 8),
    street: text(raw.street, 160),
    number: text(raw.number, 30),
    complement: text(raw.complement, 80),
    neighborhood: text(raw.neighborhood, 100),
    city: text(raw.city, 100),
    state: text(raw.state, 2).toUpperCase(),
  };
  if (
    !customer.name ||
    customer.phone.length < 10 ||
    customer.cep.length !== 8 ||
    !customer.street ||
    !customer.number ||
    !customer.neighborhood ||
    !customer.city ||
    !/^[A-Z]{2}$/.test(customer.state)
  ) {
    return res.status(400).json({ error: "invalid_customer" });
  }
  if (provider === "mercadopago" && (!EMAIL_RE.test(customer.email) || customer.cpf.length !== 11)) {
    return res.status(400).json({ error: "invalid_customer" });
  }

  const pricing = resolvePricing();
  const items = [];
  for (const rawItem of rawItems) {
    const item = rawItem ?? {};
    const slug = text(item.product, 40);
    if (!PRODUCT_SLUGS.includes(slug)) return res.status(400).json({ error: "invalid_items" });
    const petName = text(item.name, 80);
    if (!petName) return res.status(400).json({ error: "invalid_items" });
    const options = {};
    for (const key of PRICING_DEFAULTS.products[slug].options) options[key] = item.options?.[key] === true;
    if (options.nameOnBase) options.base = true;
    const photos = Array.isArray(item.photos)
      ? item.photos.filter((url) => typeof url === "string" && url.startsWith("/uploads/")).slice(0, 10)
      : [];
    const answers = Array.isArray(item.answers)
      ? item.answers
          .filter(
            (answer) =>
              answer &&
              typeof answer.label === "string" &&
              typeof answer.value === "string" &&
              answer.label.trim() &&
              answer.value.trim(),
          )
          .slice(0, 40)
          .map((answer) => ({ label: text(answer.label, 200), value: text(answer.value, 1000) }))
      : [];
    const choice = item.shipping ?? {};
    items.push({
      product: slug,
      product_name: text(item.productName, 120) || slug,
      type: text(item.type, 20) || "other",
      name: petName,
      options: Object.keys(options).filter((key) => options[key]),
      photos,
      answers,
      unit_price: unitPriceOf(slug, options, pricing),
      shipping_choice: {
        service_id: Number(choice.service_id) || 0,
        name: text(choice.name, 80),
        company: text(choice.company, 80),
      },
    });
  }

  // Upsell: aplica o desconto configurado no admin só se o produto principal
  // indicado pelo cliente estiver no pedido.
  for (let index = 0; index < items.length; index++) {
    const parentIndex = rawItems[index]?.upsellOf;
    if (!Number.isInteger(parentIndex) || parentIndex < 0 || parentIndex >= items.length || parentIndex === index) continue;
    const parentSlug = items[parentIndex].product;
    const configured = db.settings?.product_pages?.[parentSlug]?.upsells;
    if (!Array.isArray(configured)) continue;
    const match = configured.find((u) => u && u.product === items[index].product);
    if (!match) continue;
    const percent = clampNumber(match.discountPercent, 0, 0, 100);
    if (percent <= 0) continue;
    items[index].unit_price = round2(items[index].unit_price * (1 - percent / 100));
    items[index].upsell_of = parentSlug;
    items[index].upsell_discount_percent = percent;
  }

  const count = items.length;
  const discount = pricing.petDiscounts[Math.min(count, pricing.petDiscounts.length) - 1] ?? 0;
  const subtotal = round2(items.reduce((sum, item) => sum + item.unit_price, 0));
  const discountTotal = round2(discount * count);
  const itemsTotal = round2(Math.max(0, subtotal - discountTotal));

  // Frete: cada pet é um envio separado; soma o frete de todos.
  const quotes = await Promise.all(items.map(() => fetchSuperfreteQuote(customer.cep, 1)));
  let shippingTotal = 0;
  for (let index = 0; index < items.length; index++) {
    const result = quotes[index];
    if (!result || result.error) {
      const error = result?.error || "network";
      return res.status(error === "invalid_cep" ? 400 : 503).json({ error });
    }
    const choice = items[index].shipping_choice;
    const option = (result.quote.options || []).find(
      (opt) =>
        opt.price != null &&
        opt.id === choice.service_id &&
        opt.name === choice.name &&
        opt.company === choice.company,
    );
    if (!option) return res.status(400).json({ error: "shipping_changed" });
    items[index].shipping = {
      service_id: option.id,
      name: option.name,
      company: option.company,
      price: option.price,
      delivery_time: option.delivery_time,
      delivery_min: option.delivery_min,
      delivery_max: option.delivery_max,
    };
    delete items[index].shipping_choice;
    shippingTotal = round2(shippingTotal + option.price);
  }
  const total = round2(itemsTotal + shippingTotal);

  const now = new Date().toISOString();
  const id = db.nextOrderId++;
  const token = crypto.randomBytes(16).toString("hex");
  const order = {
    id,
    token,
    nsu: `mimichi-${id}-${crypto.randomBytes(4).toString("hex")}`,
    created_at: now,
    status: "pending",
    payment_method: method,
    provider,
    items,
    pet_count: count,
    subtotal,
    discount_per_pet: discount,
    discount_total: discountTotal,
    items_total: itemsTotal,
    shipping_total: shippingTotal,
    total,
    customer,
    payment: { provider, status: "creating" },
    lead_id: null,
    fulfillment_status: null,
    fulfillment_history: [],
    tracking_code: null,
  };

  // O pedido também aparece na aba Pedidos do admin.
  const lead = {
    id: db.nextLeadId++,
    created_at: now,
    product: count === 1 ? items[0].product_name : "Produtos",
    pet_count: count,
    pets: items.map((item) => ({ product: item.product, type: item.type, name: item.name, options: item.options })),
    options: [...new Set(items.flatMap((item) => item.options))],
    unit_price: count > 0 ? round2(itemsTotal / count) : null,
    total_price: total,
    customer_name: customer.name,
    phone: customer.phone,
    cep: customer.cep,
    email: customer.email || null,
    cpf: customer.cpf || null,
    photo_urls: items.flatMap((item) => item.photos),
    whatsapp_message: orderMessage(order),
    payment: method,
    items: items.map((item) => ({
      product: item.product_name,
      type: item.type,
      name: item.name,
      options: item.options,
      photos: item.photos,
      answers: item.answers,
      unitPrice: item.unit_price,
      shipping: item.shipping,
    })),
    status: null,
    notes: null,
    shipping_quote: null,
    order_id: id,
  };
  order.lead_id = lead.id;
  db.leads.unshift(lead);
  db.orders.unshift(order);
  saveDb();

  try {
    const result = await createPaymentForOrder(order, cfg, publicBaseUrl(req));
    order.payment = { ...order.payment, ...result, status: "awaiting_payment", updated_at: new Date().toISOString() };
    saveDb();
    res.status(201).json({ ok: true, orderId: id, token, redirectUrl: result.redirect_url });
  } catch (error) {
    console.error("Falha ao criar o pagamento:", error?.message || error);
    order.payment = {
      ...order.payment,
      status: "failed",
      error: String(error?.message || "payment_error").slice(0, 200),
      updated_at: new Date().toISOString(),
    };
    saveDb();
    res.status(502).json({ error: "payment_create_failed" });
  }
});

// Consulta pública do pedido (pelo token secreto do link).
app.get("/api/orders/:token", (req, res) => {
  const order = db.orders.find((item) => item.token === req.params.token);
  if (!order) return res.status(404).json({ error: "not_found" });
  res.json(publicOrder(order));
});

// Botão "Verificar pagamento" da página do pedido.
app.post("/api/orders/:token/refresh", async (req, res) => {
  const order = db.orders.find((item) => item.token === req.params.token);
  if (!order) return res.status(404).json({ error: "not_found" });
  if (order.status !== "paid") {
    const cfg = getPaymentsConfig();
    try {
      if (order.provider === "mercadopago" && cfg.mp_token) {
        const base = (process.env.MP_API_URL || MP_API).replace(/\/+$/, "");
        const response = await fetch(
          `${base}/v1/payments/search?external_reference=${encodeURIComponent(order.nsu)}`,
          { headers: { Authorization: `Bearer ${cfg.mp_token}` }, signal: AbortSignal.timeout(15000) },
        );
        const data = await response.json().catch(() => null);
        const results = Array.isArray(data?.results) ? data.results : [];
        const chosen = results.find((payment) => payment.status === "approved") || results[0];
        if (chosen) await applyMercadoPagoPayment(chosen);
      } else if (
        order.provider === "infinitepay" &&
        cfg.ip_handle &&
        order.payment?.transaction_nsu &&
        order.payment?.invoice_slug
      ) {
        const paid = await checkInfinitePayPayment(
          cfg,
          order,
          order.payment.transaction_nsu,
          order.payment.invoice_slug,
        );
        if (paid) markOrderPaid(order, { status: "paid" });
      }
    } catch {
      /* mantém o status atual */
    }
  }
  res.json(publicOrder(order));
});

// Rastreio do pedido enviado (página do pedido e área do cliente).
// O código de rastreio só é consultado quando o pedido já foi marcado como enviado.
app.get("/api/orders/:token/tracking", async (req, res) => {
  const order = db.orders.find((item) => item.token === req.params.token);
  if (!order) return res.status(404).json({ error: "not_found" });
  const stage = fulfillmentStage(order);
  if (order.status !== "paid" || !order.tracking_code || (stage !== "shipped" && stage !== "delivered")) {
    return res.status(400).json({ error: "no_tracking" });
  }
  const result = await fetchTracking(order.tracking_code);
  if (result.error) return res.status(result.error === "network" ? 502 : 503).json({ error: result.error });
  res.json({ ok: true, ...result.data });
});

// Área do cliente: busca os pedidos pelo número + telefone ou e-mail usados na compra.
app.post("/api/orders/lookup", (req, res) => {
  const id = Number.parseInt(onlyDigits(req.body?.orderId), 10);
  const contact = text(req.body?.contact, 160);
  if (!Number.isFinite(id) || id < 1 || !contact) return res.status(400).json({ error: "invalid_lookup" });
  const phone = onlyDigits(contact);
  const email = contact.toLowerCase();
  const orders = db.orders.filter((order) => {
    if (order.id !== id) return false;
    const customer = order.customer ?? {};
    const storedPhone = onlyDigits(customer.phone);
    const phoneMatch = phone.length >= 10 && (storedPhone === phone || storedPhone.endsWith(phone));
    const emailMatch = email.includes("@") && String(customer.email || "").toLowerCase() === email;
    return phoneMatch || emailMatch;
  });
  if (orders.length === 0) return res.status(404).json({ error: "not_found" });
  res.json({ ok: true, orders: orders.map((order) => ({ token: order.token, ...publicOrder(order) })) });
});

// Webhook do Mercado Pago (pagamento ou merchant_order).
app.post("/api/payments/webhook/mercadopago", async (req, res) => {
  const cfg = getPaymentsConfig();
  if (!cfg.mp_token) return res.sendStatus(200);
  const base = (process.env.MP_API_URL || MP_API).replace(/\/+$/, "");
  const topic = String(req.query.type || req.query.topic || req.body?.type || req.body?.action || "");
  const dataId = req.query["data.id"] || req.body?.data?.id;
  try {
    if (topic.includes("payment") && dataId) {
      const payment = await fetchMercadoPagoPayment(dataId, cfg.mp_token);
      await applyMercadoPagoPayment(payment);
    } else if (topic.includes("merchant_order") && dataId) {
      const response = await fetch(`${base}/merchant_orders/${encodeURIComponent(dataId)}`, {
        headers: { Authorization: `Bearer ${cfg.mp_token}` },
        signal: AbortSignal.timeout(15000),
      });
      const merchantOrder = await response.json().catch(() => null);
      for (const payment of Array.isArray(merchantOrder?.payments) ? merchantOrder.payments : []) {
        if (payment.status === "approved" && payment.id) {
          const full = await fetchMercadoPagoPayment(payment.id, cfg.mp_token);
          await applyMercadoPagoPayment(full);
          break;
        }
      }
    }
  } catch {
    /* o Mercado Pago tenta de novo depois */
  }
  res.sendStatus(200);
});

// Webhook da InfinitePay: confere o pagamento no payment_check antes de liberar.
app.post("/api/payments/webhook/infinitepay", async (req, res) => {
  const body = req.body ?? {};
  const nsu = text(body.order_nsu, 120);
  const transactionNsu = text(body.transaction_nsu, 120);
  const slug = text(body.invoice_slug || body.slug, 160);
  const order = db.orders.find((item) => item.nsu === nsu);
  if (!order) return res.sendStatus(400);
  const cfg = getPaymentsConfig();
  let paid = false;
  try {
    paid = cfg.ip_handle && transactionNsu && slug
      ? await checkInfinitePayPayment(cfg, order, transactionNsu, slug)
      : false;
  } catch {
    paid = false;
  }
  order.payment = {
    ...(order.payment || {}),
    transaction_nsu: transactionNsu || order.payment?.transaction_nsu || null,
    invoice_slug: slug || order.payment?.invoice_slug || null,
    capture_method: text(body.capture_method, 40) || order.payment?.capture_method || null,
    installments: Number(body.installments) || order.payment?.installments || null,
    updated_at: new Date().toISOString(),
  };
  if (paid) markOrderPaid(order, { status: "paid" });
  else saveDb();
  res.sendStatus(paid ? 200 : 400);
});

// Cotação pública do frete (página de detalhes do produto).
// Não recebe token nem configuração do navegador: usa sempre o que está salvo no admin.
app.post("/api/shipping/quote", async (req, res) => {
  const destination = onlyDigits(req.body?.cep ?? "");
  if (destination.length !== 8) return res.status(400).json({ error: "invalid_cep" });
  const quantity = Math.min(20, Math.max(1, Number.parseInt(String(req.body?.quantity ?? "1"), 10) || 1));

  const result = await fetchSuperfreteQuote(destination, quantity);
  if (result.error) {
    return res.status(result.error === "invalid_cep" ? 400 : 503).json({ error: result.error });
  }

  const options = result.quote.options.filter((option) => option.price != null);
  if (options.length === 0) return res.status(400).json({ error: "no_result" });

  res.json({
    ok: true,
    cep: result.quote.cep,
    quoted_at: result.quote.quoted_at,
    options,
  });
});

// Upload de foto (usado pelo orçamento e pelo admin).
app.post("/api/upload", (req, res) => {
  upload.single("file")(req, res, (error) => {
    if (error) {
      const code = error.code === "LIMIT_FILE_SIZE" ? "size" : error.message === "type" ? "type" : "upload";
      return res.status(code === "size" ? 413 : 400).json({ error: code });
    }
    if (!req.file) return res.status(400).json({ error: "upload" });
    const relPath = `${req.uploadFolder}/${req.file.filename}`;
    res.json({ url: `/uploads/${relPath}`, path: relPath });
  });
});

// Pedido salvo pelo orçamento.
app.post("/api/leads", (req, res) => {
  const body = req.body ?? {};
  const petCount = Number(body.petCount) || 0;
  if (petCount < 1) return res.status(400).json({ error: "invalid_lead" });
  const lead = {
    id: db.nextLeadId++,
    created_at: new Date().toISOString(),
    product: text(body.product, 120),
    pet_count: petCount,
    pets: Array.isArray(body.pets) ? body.pets : [],
    options: Array.isArray(body.options) ? body.options : [],
    unit_price: typeof body.unitPrice === "number" ? body.unitPrice : null,
    total_price: typeof body.totalPrice === "number" ? body.totalPrice : null,
    customer_name: text(body.customerName, 120) || null,
    phone: text(body.phone, 40) || null,
    cep: text(body.cep, 20) || null,
    photo_urls: Array.isArray(body.photoUrls) ? body.photoUrls.filter((u) => typeof u === "string") : [],
    whatsapp_message: text(body.whatsappMessage, 5000),
    payment: text(body.payment, 40) || null,
    items: Array.isArray(body.items) ? body.items : [],
    status: null,
    notes: null,
    shipping_quote: null,
  };
  db.leads.unshift(lead);
  saveDb();
  res.status(201).json({ ok: true });
});

// Inscrição na lista de espera.
app.post("/api/waitlist", (req, res) => {
  const body = req.body ?? {};
  const petCount = Number(body.petCount) || 0;
  if (petCount < 1) return res.status(400).json({ error: "invalid_lead" });
  const lead = {
    id: db.nextWaitlistId++,
    created_at: new Date().toISOString(),
    pet_count: petCount,
    pets: Array.isArray(body.pets) ? body.pets : [],
    cep: text(body.cep, 20) || null,
    payment: text(body.payment, 40) || null,
    customer_name: text(body.customerName, 120) || null,
    phone: text(body.phone, 40) || null,
    photo_urls: Array.isArray(body.photoUrls) ? body.photoUrls.filter((u) => typeof u === "string") : [],
    whatsapp_message: text(body.whatsappMessage, 5000),
    status: null,
    notes: null,
  };
  db.waitlist.unshift(lead);
  saveDb();
  res.status(201).json({ ok: true });
});

// ---------- Admin ----------
app.post("/api/admin/login", (req, res) => {
  if (!safeEqual(req.body?.code ?? "", ADMIN_CODE)) {
    return res.status(401).json({ error: "invalid_code" });
  }
  res.json({ ok: true });
});

app.use("/api/admin", requireAdmin);

const SETTINGS_KEYS = ["pricing", "catalog", "testimonials", "product_pages", "faq", "howto"];

app.get("/api/admin/leads", (_req, res) => res.json(db.leads));

app.patch("/api/admin/leads/:id", (req, res) => {
  const lead = db.leads.find((item) => item.id === Number(req.params.id));
  if (!lead) return res.status(404).json({ error: "not_found" });
  if ("status" in req.body) lead.status = req.body.status ? text(req.body.status, 40) : null;
  if ("notes" in req.body) lead.notes = req.body.notes ? text(req.body.notes, 4000) : null;
  saveDb();
  res.json(lead);
});

app.delete("/api/admin/leads/:id", (req, res) => {
  const before = db.leads.length;
  db.leads = db.leads.filter((item) => item.id !== Number(req.params.id));
  if (db.leads.length === before) return res.status(404).json({ error: "not_found" });
  saveDb();
  res.json({ ok: true });
});

// Pedidos pagos pelo site: a dona do site atualiza a etapa e coloca o código de rastreio.
app.get("/api/admin/orders", (_req, res) => res.json(db.orders.map(adminOrder)));

app.patch("/api/admin/orders/:id", (req, res) => {
  const order = db.orders.find((item) => item.id === Number(req.params.id));
  if (!order) return res.status(404).json({ error: "not_found" });
  const body = req.body ?? {};

  const nextTracking = "tracking_code" in body ? normalizeTrackingCode(body.tracking_code) : order.tracking_code || null;
  if ("tracking_code" in body && nextTracking && !/^[A-Z0-9-]{4,60}$/.test(nextTracking)) {
    return res.status(400).json({ error: "invalid_tracking_code" });
  }

  let nextStage = null;
  if ("fulfillment_status" in body) {
    nextStage = text(body.fulfillment_status, 20);
    if (!FULFILLMENT_STATUSES.includes(nextStage)) return res.status(400).json({ error: "invalid_status" });
    if (order.status !== "paid") return res.status(400).json({ error: "not_paid" });
    if ((nextStage === "shipped" || nextStage === "delivered") && !nextTracking) {
      return res.status(400).json({ error: "tracking_required" });
    }
  }

  if ("tracking_code" in body) order.tracking_code = nextTracking || null;
  if (nextStage) {
    const history = Array.isArray(order.fulfillment_history) ? order.fulfillment_history : [];
    if (fulfillmentStage(order) !== nextStage || history.length === 0) {
      order.fulfillment_history = [...history, { status: nextStage, at: new Date().toISOString() }];
    }
    order.fulfillment_status = nextStage;
  }
  saveDb();
  res.json(adminOrder(order));
});

// Frete: configuração da SuperFrete (o token nunca é devolvido ao navegador).
app.get("/api/admin/shipping-config", (_req, res) => res.json(publicShippingConfig()));

// Pagamentos: tokens do Mercado Pago e da InfinitePay (nunca devolvidos ao navegador).
app.get("/api/admin/payments-config", (_req, res) => res.json(publicPaymentsConfig()));

app.put("/api/admin/payments-config", (req, res) => {
  const body = req.body ?? {};
  const next = { ...(db.payments ?? {}) };
  if (typeof body.mp_access_token === "string" && body.mp_access_token.trim()) {
    next.mp_access_token = body.mp_access_token.trim().slice(0, 400);
  }
  if (typeof body.infinitepay_handle === "string") {
    next.infinitepay_handle = body.infinitepay_handle.trim().replace(/^\$/, "").slice(0, 120);
  }
  if (typeof body.infinitepay_api_key === "string" && body.infinitepay_api_key.trim()) {
    next.infinitepay_api_key = body.infinitepay_api_key.trim().slice(0, 400);
  }
  if (typeof body.public_url === "string") {
    next.public_url = body.public_url.trim().replace(/\/+$/, "").slice(0, 300);
  }
  db.payments = next;
  saveDb();
  res.json(publicPaymentsConfig());
});

app.put("/api/admin/shipping-config", (req, res) => {
  const body = req.body ?? {};
  const next = { ...(db.shipping ?? {}) };
  if (typeof body.token === "string" && body.token.trim()) {
    next.token = body.token.trim().slice(0, 400);
  }
  if (body.env === "production" || body.env === "sandbox") next.env = body.env;
  if (typeof body.origin_cep === "string") next.origin_cep = onlyDigits(body.origin_cep).slice(0, 8);
  if (typeof body.services === "string") next.services = normalizeServices(body.services);
  if (typeof body.user_agent === "string" && body.user_agent.trim()) {
    next.user_agent = body.user_agent.trim().slice(0, 160);
  }
  if (body.package && typeof body.package === "object") {
    next.package = {
      weight: clampNumber(body.package.weight, SHIPPING_DEFAULTS.package.weight, 0.001, 120),
      height: clampNumber(body.package.height, SHIPPING_DEFAULTS.package.height, 1, 200),
      width: clampNumber(body.package.width, SHIPPING_DEFAULTS.package.width, 1, 200),
      length: clampNumber(body.package.length, SHIPPING_DEFAULTS.package.length, 1, 200),
    };
  }
  db.shipping = next;
  saveDb();
  res.json(publicShippingConfig());
});

// Cotação do frete de um pedido usando o CEP do cliente.
app.post("/api/admin/leads/:id/shipping", async (req, res) => {
  const lead = db.leads.find((item) => item.id === Number(req.params.id));
  if (!lead) return res.status(404).json({ error: "not_found" });
  const destination = onlyDigits(req.body?.cep ?? lead.cep ?? "");
  if (destination.length !== 8) return res.status(400).json({ error: "invalid_cep" });

  const quantity = Math.max(1, Number(lead.pet_count) || 1);
  const result = await fetchSuperfreteQuote(destination, quantity);
  if (result.error) return res.status(400).json({ error: result.error });

  lead.shipping_quote = result.quote;
  saveDb();
  res.json({ ok: true, ...result.quote });
});

app.get("/api/admin/waitlist", (_req, res) => res.json(db.waitlist));

app.patch("/api/admin/waitlist/:id", (req, res) => {
  const lead = db.waitlist.find((item) => item.id === Number(req.params.id));
  if (!lead) return res.status(404).json({ error: "not_found" });
  if ("status" in req.body) lead.status = req.body.status ? text(req.body.status, 40) : null;
  if ("notes" in req.body) lead.notes = req.body.notes ? text(req.body.notes, 4000) : null;
  saveDb();
  res.json(lead);
});

app.delete("/api/admin/waitlist/:id", (req, res) => {
  const before = db.waitlist.length;
  db.waitlist = db.waitlist.filter((item) => item.id !== Number(req.params.id));
  if (db.waitlist.length === before) return res.status(404).json({ error: "not_found" });
  saveDb();
  res.json({ ok: true });
});

// Textos do site: salva apenas os que diferem do padrão.
app.put("/api/admin/content", (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  for (const item of items) {
    if (typeof item?.key === "string" && typeof item?.value === "string") {
      db.content[item.key] = item.value;
    }
  }
  saveDb();
  res.json({ ok: true });
});

app.delete("/api/admin/content", (req, res) => {
  const keys = Array.isArray(req.body?.keys) ? req.body.keys : [];
  for (const key of keys) delete db.content[key];
  saveDb();
  res.json({ ok: true });
});

app.put("/api/admin/settings", (req, res) => {
  const { key, value } = req.body ?? {};
  if (!SETTINGS_KEYS.includes(key)) return res.status(400).json({ error: "invalid_key" });
  db.settings[key] = value;
  saveDb();
  res.json({ ok: true });
});

app.put("/api/admin/slots", (req, res) => {
  const n = Number.parseInt(String(req.body?.slots ?? ""), 10);
  if (Number.isNaN(n)) return res.status(400).json({ error: "invalid_slots" });
  const slots = Math.min(999, Math.max(0, n));
  db.settings.slots_per_month = slots;
  saveDb();
  res.json({ slots });
});

// ---------- Site pronto para produção ----------
if (fs.existsSync(path.join(DIST_DIR, "index.html"))) {
  app.use(express.static(DIST_DIR));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) return next();
    res.sendFile(path.join(DIST_DIR, "index.html"));
  });
}

app.use((req, res) => res.status(404).json({ error: "not_found" }));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Mi Michi Studio — servidor em http://localhost:${PORT}`);
});
