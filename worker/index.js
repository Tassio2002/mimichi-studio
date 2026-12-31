// Mi Michi Studio — API e servidor em Cloudflare Workers (Freebuff Sites).
// Dados: D1 (binding DB, tabela "state" com um JSON). Fotos: R2 (binding FILES).
// Arquivos estáticos: binding ASSETS (dist/ do Vite).

// ---------- Constantes ----------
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

const ALLOWED_FOLDERS = ["leads", "catalog", "products"];
const EXT_BY_MIME = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

// ---------- Utilidades ----------
function text(value, max = 2000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

const onlyDigits = (value) => String(value ?? "").replace(/\D/g, "");

function clampNumber(value, fallback, min, max) {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function safeEqual(a, b) {
  const left = new TextEncoder().encode(String(a));
  const right = new TextEncoder().encode(String(b));
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

function randomHex(bytes) {
  const arr = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function adminCode(env) {
  return env.ADMIN_CODE || "mimichi123";
}

// ---------- Banco (D1: um JSON na tabela "state") ----------
let schemaReady = null;
function ensureSchema(env) {
  if (!schemaReady) {
    schemaReady = env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL)",
    )
      .run()
      .catch((error) => {
        schemaReady = null;
        throw error;
      });
  }
  return schemaReady;
}

async function loadDb(env) {
  await ensureSchema(env);
  const row = await env.DB.prepare("SELECT data FROM state WHERE id = 1").first();
  if (!row || !row.data) return structuredClone(EMPTY_DB);
  try {
    return { ...structuredClone(EMPTY_DB), ...JSON.parse(row.data) };
  } catch {
    return structuredClone(EMPTY_DB);
  }
}

async function writeDb(env, db) {
  await env.DB.prepare(
    "INSERT INTO state (id, data) VALUES (1, ?1) ON CONFLICT(id) DO UPDATE SET data = excluded.data",
  )
    .bind(JSON.stringify(db))
    .run();
}

// Serializa as requisições que alteram dados neste isolate.
let lock = Promise.resolve();
function withLock(task) {
  const run = lock.then(task, task);
  lock = run.then(
    () => {},
    () => {},
  );
  return run;
}

// ---------- Frete (SuperFrete) ----------
function normalizeServices(value) {
  const ids = String(value ?? "")
    .split(",")
    .map((item) => onlyDigits(item))
    .filter(Boolean);
  return ids.length > 0 ? ids.join(",") : SHIPPING_DEFAULTS.services;
}

function getShippingConfig(env, db) {
  const saved = db.shipping ?? {};
  const pkg = saved.package ?? {};
  return {
    token: text(env.SUPERFRETE_TOKEN || saved.token || "", 400),
    token_from_env: Boolean(env.SUPERFRETE_TOKEN),
    env: (env.SUPERFRETE_ENV || saved.env) === "production" ? "production" : "sandbox",
    origin_cep: onlyDigits(env.SUPERFRETE_ORIGIN_CEP || saved.origin_cep || ""),
    services: normalizeServices(env.SUPERFRETE_SERVICES || saved.services || SHIPPING_DEFAULTS.services),
    user_agent: text(
      env.SUPERFRETE_USER_AGENT || saved.user_agent || SHIPPING_DEFAULTS.user_agent,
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

function publicShippingConfig(env, db) {
  const cfg = getShippingConfig(env, db);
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

async function fetchSuperfreteQuote(env, db, destination, quantity) {
  const cfg = getShippingConfig(env, db);
  if (!cfg.token) return { error: "not_configured" };
  if (cfg.origin_cep.length !== 8) return { error: "invalid_origin_cep" };

  const baseUrl =
    (env.SUPERFRETE_API_URL || "").replace(/\/+$/, "") || SUPERFRETE_API[cfg.env];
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

function getPaymentsConfig(env, db) {
  const saved = db.payments ?? {};
  const mpToken = text(env.MP_ACCESS_TOKEN || saved.mp_access_token || "", 400);
  const ipHandle = text(env.INFINITEPAY_HANDLE || saved.infinitepay_handle || "", 120).replace(/^\$/, "");
  const ipKey = text(env.INFINITEPAY_API_KEY || saved.infinitepay_api_key || "", 400);
  const publicUrl = text(env.PUBLIC_URL || saved.public_url || "", 300).replace(/\/+$/, "");
  return {
    mp_token: mpToken,
    ip_handle: ipHandle,
    ip_key: ipKey,
    public_url: publicUrl,
    mp_from_env: Boolean(env.MP_ACCESS_TOKEN),
    ip_handle_from_env: Boolean(env.INFINITEPAY_HANDLE),
    ip_key_from_env: Boolean(env.INFINITEPAY_API_KEY),
    public_url_from_env: Boolean(env.PUBLIC_URL),
  };
}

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

function publicPaymentsConfig(env, db) {
  const cfg = getPaymentsConfig(env, db);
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

function publicBaseUrl(c) {
  const cfg = getPaymentsConfig(c.env, c.db);
  if (cfg.public_url) return cfg.public_url;
  const proto = (c.request.headers.get("x-forwarded-proto") || c.url.protocol.replace(":", "") || "https")
    .split(",")[0]
    .trim();
  return `${proto}://${c.url.host}`;
}

// ---------- Preços (recalculados no servidor) ----------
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

function resolvePricing(db) {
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

async function createInfinitePayLink(env, order, cfg, baseUrl) {
  const base = (env.INFINITEPAY_API_URL || INFINITEPAY_API).replace(/\/+$/, "");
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

async function createMercadoPagoPreference(env, order, cfg, baseUrl) {
  const base = (env.MP_API_URL || MP_API).replace(/\/+$/, "");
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

function createPaymentForOrder(env, order, cfg, baseUrl) {
  if (order.provider === "infinitepay") return createInfinitePayLink(env, order, cfg, baseUrl);
  return createMercadoPagoPreference(env, order, cfg, baseUrl);
}

// ---------- Acompanhamento do pedido ----------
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

const SUPERFRETE_TRACKING_URL = "https://rastreamento.superfrete.com";
const TRACKING_CACHE_MS = 5 * 60 * 1000;
const trackingCache = new Map();

function formatTrackingDate(value) {
  const raw = String(value ?? "").trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}${iso[4] ? ` ${iso[4]}:${iso[5]}` : ""}`;
  return raw;
}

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

function markOrderPaid(db, order, info = {}) {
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
}

async function fetchMercadoPagoPayment(env, paymentId, token) {
  const base = (env.MP_API_URL || MP_API).replace(/\/+$/, "");
  const res = await fetch(`${base}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

async function applyMercadoPagoPayment(db, payment) {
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
  if (payment.status === "approved") {
    markOrderPaid(db, order, { payment_id: payment.id || null, payment_status: "approved" });
  }
  return true;
}

async function checkInfinitePayPayment(env, cfg, order, transactionNsu, slug) {
  const base = (env.INFINITEPAY_API_URL || INFINITEPAY_API).replace(/\/+$/, "");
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

// ---------- Handlers públicos ----------
async function handleCheckout(c) {
  const { db, request } = c;
  const body = await request.json().catch(() => ({}));
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length < 1 || rawItems.length > 20) return json({ error: "invalid_items" }, 400);

  const method = text(body.paymentMethod, 40);
  const provider = PAYMENT_PROVIDERS[method];
  if (!provider) return json({ error: "invalid_payment_method" }, 400);
  const cfg = getPaymentsConfig(c.env, db);
  if (!paymentMethodsAvailability(cfg)[method]) return json({ error: "payment_unavailable" }, 400);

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
    return json({ error: "invalid_customer" }, 400);
  }
  if (provider === "mercadopago" && (!EMAIL_RE.test(customer.email) || customer.cpf.length !== 11)) {
    return json({ error: "invalid_customer" }, 400);
  }

  const pricing = resolvePricing(db);
  const items = [];
  for (const rawItem of rawItems) {
    const item = rawItem ?? {};
    const slug = text(item.product, 40);
    if (!PRODUCT_SLUGS.includes(slug)) return json({ error: "invalid_items" }, 400);
    const petName = text(item.name, 80);
    if (!petName) return json({ error: "invalid_items" }, 400);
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

  const quotes = await Promise.all(items.map(() => fetchSuperfreteQuote(c.env, db, customer.cep, 1)));
  let shippingTotal = 0;
  for (let index = 0; index < items.length; index++) {
    const result = quotes[index];
    if (!result || result.error) {
      const error = result?.error || "network";
      return json({ error }, error === "invalid_cep" ? 400 : 503);
    }
    const choice = items[index].shipping_choice;
    const option = (result.quote.options || []).find(
      (opt) =>
        opt.price != null &&
        opt.id === choice.service_id &&
        opt.name === choice.name &&
        opt.company === choice.company,
    );
    if (!option) return json({ error: "shipping_changed" }, 400);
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
  const token = randomHex(16);
  const order = {
    id,
    token,
    nsu: `mimichi-${id}-${randomHex(4)}`,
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
  c.touch();

  try {
    const result = await createPaymentForOrder(c.env, order, cfg, publicBaseUrl(c));
    order.payment = { ...order.payment, ...result, status: "awaiting_payment", updated_at: new Date().toISOString() };
    c.touch();
    return json({ ok: true, orderId: id, token, redirectUrl: result.redirect_url }, 201);
  } catch (error) {
    console.error("Falha ao criar o pagamento:", error?.message || error);
    order.payment = {
      ...order.payment,
      status: "failed",
      error: String(error?.message || "payment_error").slice(0, 200),
      updated_at: new Date().toISOString(),
    };
    c.touch();
    return json({ error: "payment_create_failed" }, 502);
  }
}

async function handleOrderRefresh(c) {
  const { db, token, env } = c;
  const order = db.orders.find((item) => item.token === token);
  if (!order) return json({ error: "not_found" }, 404);
  if (order.status !== "paid") {
    const cfg = getPaymentsConfig(env, db);
    try {
      if (order.provider === "mercadopago" && cfg.mp_token) {
        const base = (env.MP_API_URL || MP_API).replace(/\/+$/, "");
        const response = await fetch(
          `${base}/v1/payments/search?external_reference=${encodeURIComponent(order.nsu)}`,
          { headers: { Authorization: `Bearer ${cfg.mp_token}` }, signal: AbortSignal.timeout(15000) },
        );
        const data = await response.json().catch(() => null);
        const results = Array.isArray(data?.results) ? data.results : [];
        const chosen = results.find((payment) => payment.status === "approved") || results[0];
        if (chosen && (await applyMercadoPagoPayment(db, chosen))) c.touch();
      } else if (
        order.provider === "infinitepay" &&
        cfg.ip_handle &&
        order.payment?.transaction_nsu &&
        order.payment?.invoice_slug
      ) {
        const paid = await checkInfinitePayPayment(
          env,
          cfg,
          order,
          order.payment.transaction_nsu,
          order.payment.invoice_slug,
        );
        if (paid) {
          markOrderPaid(db, order, { status: "paid" });
          c.touch();
        }
      }
    } catch {
      /* mantém o status atual */
    }
  }
  return json(publicOrder(order));
}

async function handleMercadoPagoWebhook(c) {
  const { db, request, url, env } = c;
  const cfg = getPaymentsConfig(env, db);
  if (!cfg.mp_token) return new Response("", { status: 200 });
  const body = await request.json().catch(() => ({}));
  const base = (env.MP_API_URL || MP_API).replace(/\/+$/, "");
  const topic = String(url.searchParams.get("type") || url.searchParams.get("topic") || body?.type || body?.action || "");
  const dataId = url.searchParams.get("data.id") || body?.data?.id;
  try {
    if (topic.includes("payment") && dataId) {
      const payment = await fetchMercadoPagoPayment(env, dataId, cfg.mp_token);
      if (await applyMercadoPagoPayment(db, payment)) c.touch();
    } else if (topic.includes("merchant_order") && dataId) {
      const response = await fetch(`${base}/merchant_orders/${encodeURIComponent(dataId)}`, {
        headers: { Authorization: `Bearer ${cfg.mp_token}` },
        signal: AbortSignal.timeout(15000),
      });
      const merchantOrder = await response.json().catch(() => null);
      for (const payment of Array.isArray(merchantOrder?.payments) ? merchantOrder.payments : []) {
        if (payment.status === "approved" && payment.id) {
          const full = await fetchMercadoPagoPayment(env, payment.id, cfg.mp_token);
          if (await applyMercadoPagoPayment(db, full)) c.touch();
          break;
        }
      }
    }
  } catch {
    /* o Mercado Pago tenta de novo depois */
  }
  return new Response("", { status: 200 });
}

async function handleInfinitePayWebhook(c) {
  const { db, request, env } = c;
  const body = await request.json().catch(() => ({}));
  const nsu = text(body.order_nsu, 120);
  const transactionNsu = text(body.transaction_nsu, 120);
  const slug = text(body.invoice_slug || body.slug, 160);
  const order = db.orders.find((item) => item.nsu === nsu);
  if (!order) return new Response("", { status: 400 });
  const cfg = getPaymentsConfig(env, db);
  let paid = false;
  try {
    paid =
      cfg.ip_handle && transactionNsu && slug
        ? await checkInfinitePayPayment(env, cfg, order, transactionNsu, slug)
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
  if (paid) markOrderPaid(db, order, { status: "paid" });
  c.touch();
  return new Response("", { status: paid ? 200 : 400 });
}

async function handleUpload(c) {
  const { request, env } = c;
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) return json({ error: "upload" }, 400);
  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "upload" }, 400);
  }
  const file = form.get("file");
  if (!file || typeof file === "string") return json({ error: "upload" }, 400);
  if (file.size > 10 * 1024 * 1024) return json({ error: "size" }, 413);
  const ext = EXT_BY_MIME[file.type];
  if (!ext) return json({ error: "type" }, 400);
  const folderRaw = String(form.get("folder") || "");
  const folder = ALLOWED_FOLDERS.includes(folderRaw) ? folderRaw : "leads";
  const key = `${folder}/${crypto.randomUUID()}.${ext}`;
  await env.FILES.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type },
  });
  return json({ url: `/uploads/${key}`, path: key });
}

// ---------- Admin ----------
const SETTINGS_KEYS = ["pricing", "catalog", "testimonials", "product_pages", "faq", "howto"];

async function handleAdmin(c, method, pathname, match) {
  const { db, request, env } = c;

  if (method === "POST" && pathname === "/api/admin/login") {
    const body = await request.json().catch(() => ({}));
    if (!safeEqual(body?.code ?? "", adminCode(env))) return json({ error: "invalid_code" }, 401);
    return json({ ok: true });
  }

  const code = request.headers.get("x-admin-code") ?? "";
  if (!safeEqual(code, adminCode(env))) return json({ error: "invalid_code" }, 401);

  if (method === "GET" && pathname === "/api/admin/leads") return json(db.leads);

  if (match("/api/admin/leads/:id/shipping", method, "POST")) {
    const lead = db.leads.find((item) => item.id === Number(match.id));
    if (!lead) return json({ error: "not_found" }, 404);
    const body = await request.json().catch(() => ({}));
    const destination = onlyDigits(body?.cep ?? lead.cep ?? "");
    if (destination.length !== 8) return json({ error: "invalid_cep" }, 400);
    const quantity = Math.max(1, Number(lead.pet_count) || 1);
    const result = await fetchSuperfreteQuote(env, db, destination, quantity);
    if (result.error) return json({ error: result.error }, 400);
    lead.shipping_quote = result.quote;
    c.touch();
    return json({ ok: true, ...result.quote });
  }

  if (match("/api/admin/leads/:id", method, "PATCH")) {
    const lead = db.leads.find((item) => item.id === Number(match.id));
    if (!lead) return json({ error: "not_found" }, 404);
    const body = await request.json().catch(() => ({}));
    if ("status" in body) lead.status = body.status ? text(body.status, 40) : null;
    if ("notes" in body) lead.notes = body.notes ? text(body.notes, 4000) : null;
    c.touch();
    return json(lead);
  }

  if (match("/api/admin/leads/:id", method, "DELETE")) {
    const before = db.leads.length;
    db.leads = db.leads.filter((item) => item.id !== Number(match.id));
    if (db.leads.length === before) return json({ error: "not_found" }, 404);
    c.touch();
    return json({ ok: true });
  }

  if (method === "GET" && pathname === "/api/admin/orders") return json(db.orders.map(adminOrder));

  if (match("/api/admin/orders/:id", method, "PATCH")) {
    const order = db.orders.find((item) => item.id === Number(match.id));
    if (!order) return json({ error: "not_found" }, 404);
    const body = (await request.json().catch(() => ({}))) ?? {};

    const nextTracking =
      "tracking_code" in body ? normalizeTrackingCode(body.tracking_code) : order.tracking_code || null;
    if ("tracking_code" in body && nextTracking && !/^[A-Z0-9-]{4,60}$/.test(nextTracking)) {
      return json({ error: "invalid_tracking_code" }, 400);
    }

    let nextStage = null;
    if ("fulfillment_status" in body) {
      nextStage = text(body.fulfillment_status, 20);
      if (!FULFILLMENT_STATUSES.includes(nextStage)) return json({ error: "invalid_status" }, 400);
      if (order.status !== "paid") return json({ error: "not_paid" }, 400);
      if ((nextStage === "shipped" || nextStage === "delivered") && !nextTracking) {
        return json({ error: "tracking_required" }, 400);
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
    c.touch();
    return json(adminOrder(order));
  }

  if (method === "GET" && pathname === "/api/admin/shipping-config") {
    return json(publicShippingConfig(env, db));
  }

  if (method === "GET" && pathname === "/api/admin/payments-config") {
    return json(publicPaymentsConfig(env, db));
  }

  if (method === "PUT" && pathname === "/api/admin/payments-config") {
    const body = (await request.json().catch(() => ({}))) ?? {};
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
    c.touch();
    return json(publicPaymentsConfig(env, db));
  }

  if (method === "PUT" && pathname === "/api/admin/shipping-config") {
    const body = (await request.json().catch(() => ({}))) ?? {};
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
    c.touch();
    return json(publicShippingConfig(env, db));
  }

  if (method === "GET" && pathname === "/api/admin/waitlist") return json(db.waitlist);

  if (match("/api/admin/waitlist/:id", method, "PATCH")) {
    const lead = db.waitlist.find((item) => item.id === Number(match.id));
    if (!lead) return json({ error: "not_found" }, 404);
    const body = await request.json().catch(() => ({}));
    if ("status" in body) lead.status = body.status ? text(body.status, 40) : null;
    if ("notes" in body) lead.notes = body.notes ? text(body.notes, 4000) : null;
    c.touch();
    return json(lead);
  }

  if (match("/api/admin/waitlist/:id", method, "DELETE")) {
    const before = db.waitlist.length;
    db.waitlist = db.waitlist.filter((item) => item.id !== Number(match.id));
    if (db.waitlist.length === before) return json({ error: "not_found" }, 404);
    c.touch();
    return json({ ok: true });
  }

  if (method === "PUT" && pathname === "/api/admin/content") {
    const body = (await request.json().catch(() => ({}))) ?? {};
    const items = Array.isArray(body?.items) ? body.items : [];
    for (const item of items) {
      if (typeof item?.key === "string" && typeof item?.value === "string") {
        db.content[item.key] = item.value;
      }
    }
    c.touch();
    return json({ ok: true });
  }

  if (method === "DELETE" && pathname === "/api/admin/content") {
    const body = (await request.json().catch(() => ({}))) ?? {};
    const keys = Array.isArray(body?.keys) ? body.keys : [];
    for (const key of keys) delete db.content[key];
    c.touch();
    return json({ ok: true });
  }

  if (method === "PUT" && pathname === "/api/admin/settings") {
    const body = (await request.json().catch(() => ({}))) ?? {};
    const { key, value } = body;
    if (!SETTINGS_KEYS.includes(key)) return json({ error: "invalid_key" }, 400);
    db.settings[key] = value;
    c.touch();
    return json({ ok: true });
  }

  if (method === "PUT" && pathname === "/api/admin/slots") {
    const body = (await request.json().catch(() => ({}))) ?? {};
    const n = Number.parseInt(String(body?.slots ?? ""), 10);
    if (Number.isNaN(n)) return json({ error: "invalid_slots" }, 400);
    const slots = Math.min(999, Math.max(0, n));
    db.settings.slots_per_month = slots;
    c.touch();
    return json({ slots });
  }

  return json({ error: "not_found" }, 404);
}

// ---------- Roteador ----------
function makeMatcher() {
  // match("/api/admin/leads/:id", method, "PATCH") usa match.id.
  const patterns = [];
  function match(pattern, methodWanted, method) {
    if (method !== methodWanted) return false;
    let regex = patterns.find((p) => p.pattern === pattern);
    if (!regex) {
      const source =
        "^" +
        pattern
          .split("/")
          .map((part) => (part.startsWith(":") ? "([^/]+)" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
          .join("/") +
        "$";
      regex = { pattern, re: new RegExp(source) };
      patterns.push(regex);
    }
    const result = regex.re.exec(match.pathname);
    if (!result) return false;
    match.id = decodeURIComponent(result[1] ?? "");
    return true;
  }
  return match;
}

async function routeApi(c) {
  const { request, env, url, db } = c;
  const method = request.method.toUpperCase();
  const pathname = url.pathname;

  // ---- Público ----
  if (method === "GET" && pathname === "/api/site") {
    return json({ text: db.content, settings: db.settings });
  }

  if (method === "GET" && pathname === "/api/payments/status") {
    const cfg = getPaymentsConfig(env, db);
    return json({
      providers: {
        mercadopago: Boolean(cfg.mp_token),
        infinitepay: Boolean(cfg.ip_handle && cfg.ip_key),
      },
      methods: paymentMethodsAvailability(cfg),
    });
  }

  if (method === "POST" && pathname === "/api/orders/checkout") return handleCheckout(c);

  let m = pathname.match(/^\/api\/orders\/([^/]+)$/);
  if (method === "GET" && m) {
    const order = db.orders.find((item) => item.token === decodeURIComponent(m[1]));
    if (!order) return json({ error: "not_found" }, 404);
    return json(publicOrder(order));
  }

  m = pathname.match(/^\/api\/orders\/([^/]+)\/refresh$/);
  if (method === "POST" && m) {
    return handleOrderRefresh({ ...c, token: decodeURIComponent(m[1]) });
  }

  m = pathname.match(/^\/api\/orders\/([^/]+)\/tracking$/);
  if (method === "GET" && m) {
    const order = db.orders.find((item) => item.token === decodeURIComponent(m[1]));
    if (!order) return json({ error: "not_found" }, 404);
    const stage = fulfillmentStage(order);
    if (order.status !== "paid" || !order.tracking_code || (stage !== "shipped" && stage !== "delivered")) {
      return json({ error: "no_tracking" }, 400);
    }
    const result = await fetchTracking(order.tracking_code);
    if (result.error) return json({ error: result.error }, result.error === "network" ? 502 : 503);
    return json({ ok: true, ...result.data });
  }

  if (method === "POST" && pathname === "/api/orders/lookup") {
    const body = await request.json().catch(() => ({}));
    const id = Number.parseInt(onlyDigits(body?.orderId), 10);
    const contact = text(body?.contact, 160);
    if (!Number.isFinite(id) || id < 1 || !contact) return json({ error: "invalid_lookup" }, 400);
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
    if (orders.length === 0) return json({ error: "not_found" }, 404);
    return json({ ok: true, orders: orders.map((order) => ({ token: order.token, ...publicOrder(order) })) });
  }

  if (method === "POST" && pathname === "/api/payments/webhook/mercadopago") {
    return handleMercadoPagoWebhook(c);
  }

  if (method === "POST" && pathname === "/api/payments/webhook/infinitepay") {
    return handleInfinitePayWebhook(c);
  }

  if (method === "POST" && pathname === "/api/shipping/quote") {
    const body = await request.json().catch(() => ({}));
    const destination = onlyDigits(body?.cep ?? "");
    if (destination.length !== 8) return json({ error: "invalid_cep" }, 400);
    const quantity = Math.min(20, Math.max(1, Number.parseInt(String(body?.quantity ?? "1"), 10) || 1));
    const result = await fetchSuperfreteQuote(env, db, destination, quantity);
    if (result.error) {
      return json({ error: result.error }, result.error === "invalid_cep" ? 400 : 503);
    }
    const options = result.quote.options.filter((option) => option.price != null);
    if (options.length === 0) return json({ error: "no_result" }, 400);
    return json({ ok: true, cep: result.quote.cep, quoted_at: result.quote.quoted_at, options });
  }

  if (method === "POST" && pathname === "/api/upload") return handleUpload(c);

  if (method === "POST" && pathname === "/api/leads") {
    const body = await request.json().catch(() => ({}));
    const petCount = Number(body?.petCount) || 0;
    if (petCount < 1) return json({ error: "invalid_lead" }, 400);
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
    c.touch();
    return json({ ok: true }, 201);
  }

  if (method === "POST" && pathname === "/api/waitlist") {
    const body = await request.json().catch(() => ({}));
    const petCount = Number(body?.petCount) || 0;
    if (petCount < 1) return json({ error: "invalid_lead" }, 400);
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
    c.touch();
    return json({ ok: true }, 201);
  }

  // ---- Admin ----
  if (pathname === "/api/admin" || pathname.startsWith("/api/admin/")) {
    const match = makeMatcher();
    match.pathname = pathname;
    return handleAdmin(c, method, pathname, match);
  }

  return json({ error: "not_found" }, 404);
}

async function serveUpload(env, url) {
  let key;
  try {
    key = decodeURIComponent(url.pathname.slice("/uploads/".length));
  } catch {
    return new Response("Not found", { status: 404 });
  }
  if (!key || key.includes("..")) return new Response("Not found", { status: 404 });
  const object = await env.FILES.get(key);
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("Cache-Control", "public, max-age=2592000");
  return new Response(object.body, { headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();

    if (url.pathname.startsWith("/uploads/")) {
      if (method !== "GET" && method !== "HEAD") return new Response("Method not allowed", { status: 405 });
      return serveUpload(env, url);
    }

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const run = async () => {
        const db = await loadDb(env);
        let dirty = false;
        const c = {
          request,
          env,
          url,
          db,
          touch() {
            dirty = true;
          },
        };
        const response = await routeApi(c);
        if (dirty) await writeDb(env, db);
        return response;
      };
      return method === "GET" ? run().catch((error) => errorResponse(error)) : withLock(run).catch((error) => errorResponse(error));
    }

    // Arquivos estáticos (dist/). O SPA fallback vem do manifest (spa: true).
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not found", { status: 404 });
  },
};

function errorResponse(error) {
  console.error("Erro na API:", error?.message || error);
  return json({ error: "server_error" }, 500);
}
