import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CreditCard,
  MapPin,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
  User,
} from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import SectionHeading from "../components/SectionHeading";
import Reveal from "../components/Reveal";
import { useSite } from "../lib/site";
import { useCart } from "../lib/cart";
import { checkoutOrder, fetchPaymentsStatus, quoteShipping, type CheckoutPayload } from "../lib/api";
import { PAYMENT_METHODS, PRODUCT_ORDER, type PaymentMethodId } from "../lib/config";
import { brl } from "../lib/format";
import { cartSummary, itemPrice, unitPriceOf } from "../lib/pricing";
import { useToast } from "../lib/toast";
import {
  deliveryLabel,
  formatCep,
  serviceLabel,
  shippingErrorCode,
  sortByPrice,
} from "../lib/shipping";
import type { ShippingOption, ShippingQuote, Upsell } from "../lib/types";

const CHECKOUT_ERRORS = [
  "payment_unavailable",
  "invalid_customer",
  "invalid_items",
  "invalid_cep",
  "invalid_origin_cep",
  "not_configured",
  "invalid_token",
  "no_result",
  "network",
  "shipping_changed",
  "payment_create_failed",
];

const optionValue = (option: ShippingOption) => `${option.id}::${option.company}::${option.name}`;

export default function CartPage() {
  const { t, pricing, productPages } = useSite();
  const { items, removeItem, clear, addItems } = useCart();
  const toast = useToast();

  const [cep, setCep] = useState(() =>
    typeof window === "undefined" ? "" : (localStorage.getItem("mimichi_cep") ?? ""),
  );
  const [quotes, setQuotes] = useState<Record<string, ShippingQuote>>({});
  const [selected, setSelected] = useState<Record<string, ShippingOption>>({});
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentMethodId | "">("");
  const [customer, setCustomer] = useState({
    name: "",
    phone: "",
    email: "",
    cpf: "",
    street: "",
    number: "",
    complement: "",
    neighborhood: "",
    city: "",
    state: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data: paymentsStatus, isLoading: loadingPayments } = useQuery({
    queryKey: ["payments-status"],
    queryFn: fetchPaymentsStatus,
    staleTime: 30_000,
  });

  const itemsKey = items.map((item) => item.id).join(",");
  useEffect(() => {
    setQuotes({});
    setSelected({});
    setShippingError(null);
  }, [itemsKey]);

  const summary = cartSummary(items, pricing);

  // Upsells do produto mais caro do carrinho (itens ligados a um principal não contam).
  const mainItem = (() => {
    let best: (typeof items)[number] | null = null;
    let bestPrice = -1;
    items.forEach((item) => {
      if (item.upsellOf && items.some((other) => other.id === item.upsellOf)) return;
      const price = unitPriceOf(item.product, item.options, pricing);
      if (price > bestPrice) {
        best = item;
        bestPrice = price;
      }
    });
    return best as (typeof items)[number] | null;
  })();
  const upsellOffers: Upsell[] = mainItem
    ? (productPages[mainItem.product]?.upsells ?? []).filter(
        (upsell) =>
          upsell &&
          PRODUCT_ORDER.includes(upsell.product) &&
          upsell.product !== mainItem.product &&
          !items.some((item) => item.upsellOf === mainItem.id && item.product === upsell.product),
      )
    : [];

  const addUpsell = (mainId: string, upsell: Upsell) => {
    addItems([
      {
        product: upsell.product,
        type: "other",
        name: t(`products.${upsell.product}.name`),
        options: {},
        photos: [],
        answers: [],
        upsellOf: mainId,
        upsellDiscount: upsell.discountPercent,
      },
    ]);
    toast.success(t("cart.upsell.added"));
  };

  const shippingOptionsOf = (itemId: string) =>
    sortByPrice((quotes[itemId]?.options ?? []).filter((option) => option.price != null));
  const shippingReady = items.length > 0 && items.every((item) => Boolean(selected[item.id]));
  const shippingTotal = shippingReady
    ? Math.round(items.reduce((sum, item) => sum + (selected[item.id]?.price ?? 0), 0) * 100) / 100
    : 0;
  const total = Math.round((summary.itemsTotal + shippingTotal) * 100) / 100;
  const selectedDef = payment ? PAYMENT_METHODS.find((method) => method.id === payment) : undefined;

  const setField = (key: keyof typeof customer, value: string) =>
    setCustomer((current) => ({ ...current, [key]: value }));

  const calculateShipping = async () => {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) {
      setShippingError("invalid_cep");
      return;
    }
    setShippingLoading(true);
    setShippingError(null);
    try {
      localStorage.setItem("mimichi_cep", cep);
      const results = await Promise.all(items.map(() => quoteShipping(digits, 1)));
      const nextQuotes: Record<string, ShippingQuote> = {};
      const nextSelected: Record<string, ShippingOption> = {};
      results.forEach((quote, index) => {
        const item = items[index];
        if (!item) return;
        nextQuotes[item.id] = quote;
        const options = sortByPrice((quote.options ?? []).filter((option) => option.price != null));
        if (options.length > 0) nextSelected[item.id] = options[0];
      });
      setQuotes(nextQuotes);
      setSelected(nextSelected);
    } catch (err) {
      setShippingError(shippingErrorCode(err));
    } finally {
      setShippingLoading(false);
    }
  };

  const chooseShipping = (itemId: string, value: string) => {
    const option = shippingOptionsOf(itemId).find((candidate) => optionValue(candidate) === value);
    if (!option) return;
    setSelected((current) => ({ ...current, [itemId]: option }));
  };

  const submit = async () => {
    if (items.length === 0) return;
    if (!shippingReady) {
      setError(t("checkout.required.shipping"));
      return;
    }
    if (!payment || !selectedDef) {
      setError(t("checkout.required.payment"));
      return;
    }
    if (!paymentsStatus?.methods?.[payment]) {
      setError(t("checkout.error.payment_unavailable"));
      return;
    }
    const cepDigits = cep.replace(/\D/g, "");
    const phoneDigits = customer.phone.replace(/\D/g, "");
    const cpfDigits = customer.cpf.replace(/\D/g, "");
    const state = customer.state.trim().toUpperCase();
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim());
    if (
      !customer.name.trim() ||
      phoneDigits.length < 10 ||
      cepDigits.length !== 8 ||
      !customer.street.trim() ||
      !customer.number.trim() ||
      !customer.neighborhood.trim() ||
      !customer.city.trim() ||
      !/^[A-Z]{2}$/.test(state)
    ) {
      setError(t("checkout.required.customer"));
      return;
    }
    if (selectedDef.needsDocument && (!emailOk || cpfDigits.length !== 11)) {
      setError(t("checkout.required.document"));
      return;
    }

    const payload: CheckoutPayload = {
      items: items.map((item) => {
        const option = selected[item.id];
        const parentIndex = item.upsellOf
          ? items.findIndex((other) => other.id === item.upsellOf)
          : -1;
        return {
          product: item.product,
          productName: t(`products.${item.product}.name`),
          type: item.type,
          name: item.name.trim(),
          options: item.options,
          photos: item.photos,
          answers: item.answers ?? [],
          ...(parentIndex >= 0 ? { upsellOf: parentIndex } : {}),
          shipping: {
            service_id: option?.id ?? 0,
            name: option?.name ?? "",
            company: option?.company ?? "",
          },
        };
      }),
      customer: {
        name: customer.name.trim(),
        phone: phoneDigits,
        email: customer.email.trim(),
        cpf: cpfDigits,
        cep: cepDigits,
        street: customer.street.trim(),
        number: customer.number.trim(),
        complement: customer.complement.trim(),
        neighborhood: customer.neighborhood.trim(),
        city: customer.city.trim(),
        state,
      },
      paymentMethod: payment,
    };

    setSubmitting(true);
    setError(null);
    try {
      const result = await checkoutOrder(payload);
      clear();
      window.location.assign(result.redirectUrl);
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(
        t(CHECKOUT_ERRORS.includes(code) ? `checkout.error.${code}` : "checkout.error.default"),
      );
      setSubmitting(false);
    }
  };

  const inputClass =
    "h-12 w-full rounded-2xl border-2 border-brand-charcoal bg-brand-cream px-4 font-body text-base text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink";
  const labelClass = "mb-1 block text-xs font-semibold text-brand-charcoal/70";

  return (
    <div className="min-h-full bg-brand-cream font-body text-brand-charcoal">
      <Header />
      <main className="px-4 py-10 sm:px-6 md:py-14">
        <div className="mx-auto max-w-3xl">
          <Link
            to="/#produtos"
            className="inline-flex items-center gap-2 rounded-full border-2 border-brand-charcoal bg-white px-4 py-2 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5 hover:shadow-comic"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("cart.emptyCta")}
          </Link>

          <SectionHeading
            className="mt-6"
            eyebrow={t("quote.title")}
            title={t("cart.title")}
            subtitle={t("cart.subtitle")}
          />

          {items.length === 0 ? (
            <Reveal className="mt-8">
              <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-8 text-center shadow-comic-sm">
                <ShoppingCart className="mx-auto h-10 w-10 text-brand-pink" />
                <p className="mt-3 text-sm text-muted">{t("cart.empty")}</p>
                <Link
                  to="/#produtos"
                  className="mt-5 inline-flex items-center justify-center rounded-full border-2 border-brand-charcoal bg-brand-pink px-6 py-3 font-display text-base font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5"
                >
                  {t("cart.emptyCta")}
                </Link>
              </div>
            </Reveal>
          ) : (
            <div className="mt-8 space-y-4">
              {/* 1. Itens */}
              <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
                <p className="mb-4 flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                  <ShoppingCart className="h-4 w-4" />
                  {t("cart.step.items")}
                </p>
                <div className="space-y-3">
                  {items.map((item) => {
                    const originalPrice = unitPriceOf(item.product, item.options, pricing);
                    const price = itemPrice(item, pricing, items);
                    const parent = item.upsellOf
                      ? items.find((other) => other.id === item.upsellOf)
                      : undefined;
                    const selectedOptions = Object.keys(item.options).filter(
                      (key) => item.options[key],
                    );
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border-2 border-brand-charcoal/40 bg-brand-cream p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-display text-base font-extrabold leading-tight">
                              {t(`products.${item.product}.name`)}
                            </p>
                            <p className="mt-0.5 text-sm text-muted">
                              {t(`quote.petType.${item.type}`)} · {item.name}
                            </p>
                            {parent && (
                              <p className="mt-1 inline-block rounded-full bg-brand-light-pink px-2 py-0.5 text-[11px] font-bold text-brand-charcoal">
                                {t("cart.upsell.linked", {
                                  product: t(`products.${parent.product}.name`),
                                })}
                              </p>
                            )}
                            {selectedOptions.length > 0 && (
                              <p className="mt-1 text-xs text-muted">
                                {selectedOptions.map((key) => t(`quote.option.${key}`)).join(", ")}
                              </p>
                            )}
                            {(item.answers ?? []).length > 0 && (
                              <ul className="mt-1 space-y-0.5 text-xs text-muted">
                                {(item.answers ?? []).map((answer, index) => (
                                  <li key={`${answer.label}-${index}`}>
                                    <span className="font-semibold text-brand-charcoal">
                                      {answer.label}:
                                    </span>{" "}
                                    {answer.value}
                                  </li>
                                ))}
                              </ul>
                            )}
                            {item.photos.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-2">
                                {item.photos.map((url) => (
                                  <img
                                    key={url}
                                    src={url}
                                    alt=""
                                    className="h-12 w-12 rounded-xl border-2 border-brand-charcoal object-cover"
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-2">
                            <span className="rounded-full border-2 border-brand-charcoal bg-white px-3 py-0.5 font-display text-xs font-extrabold shadow-comic-sm">
                              {price < originalPrice && (
                                <span className="mr-1.5 font-body font-normal text-muted line-through">
                                  {brl(originalPrice)}
                                </span>
                              )}
                              {brl(price)}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              aria-label={t("cart.remove")}
                              className="rounded-full border-2 border-brand-charcoal bg-white p-1.5 shadow-comic-sm transition-transform hover:scale-105"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <Link
                  to="/#produtos"
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-3 font-display text-sm font-bold text-brand-charcoal transition-colors hover:bg-brand-light-pink"
                >
                  + {t("cart.addMore")}
                </Link>
              </div>

              {/* Upsells do produto mais caro */}
              {mainItem && upsellOffers.length > 0 && (
                <div className="rounded-3xl border-2 border-brand-charcoal bg-brand-light-pink/60 p-5 shadow-comic-sm">
                  <p className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                    <Plus className="h-4 w-4" />
                    {t("cart.upsell.title")}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {t("cart.upsell.hint", {
                      product: t(`products.${mainItem.product}.name`),
                    })}
                  </p>
                  <div className="mt-3 space-y-2">
                    {upsellOffers.map((upsell) => {
                      const original = unitPriceOf(upsell.product, {}, pricing);
                      const percent = Math.min(100, Math.max(0, upsell.discountPercent || 0));
                      const discounted = Math.round(original * (1 - percent / 100) * 100) / 100;
                      return (
                        <div
                          key={upsell.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-brand-charcoal bg-white p-3"
                        >
                          <div className="min-w-0">
                            <p className="font-display text-sm font-extrabold">
                              {t(`products.${upsell.product}.name`)}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              {percent > 0 && (
                                <span className="mr-1.5 line-through">{brl(original)}</span>
                              )}
                              <span className="font-display font-extrabold text-brand-teal">
                                {brl(discounted)}
                              </span>
                              {percent > 0 && (
                                <span className="ml-1.5 rounded-full bg-brand-pink px-2 py-0.5 text-[10px] font-bold text-white">
                                  {t("cart.upsell.discount", { percent: String(percent) })}
                                </span>
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => addUpsell(mainItem.id, upsell)}
                            className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-brand-teal px-4 py-2 font-display text-xs font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5"
                          >
                            <Plus className="h-4 w-4" />
                            {t("cart.upsell.add")}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Frete */}
              <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
                <p className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                  <Truck className="h-4 w-4" />
                  {t("cart.step.shipping")}
                </p>
                <p className="mt-1 text-xs text-muted">{t("cart.shipping.hint")}</p>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <label className="min-w-[160px] flex-1">
                    <span className={labelClass}>{t("cart.shipping.cep")}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cep}
                      onChange={(e) => setCep(e.target.value)}
                      placeholder={t("products.detail.shippingCepPlaceholder")}
                      className={inputClass}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={calculateShipping}
                    disabled={shippingLoading}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-teal px-5 font-display text-sm font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Truck className="h-4 w-4" />
                    {shippingLoading
                      ? t("cart.shipping.calculating")
                      : t("cart.shipping.calculate")}
                  </button>
                </div>

                {shippingError && (
                  <p className="mt-2 rounded-xl bg-brand-light-pink px-3 py-2 text-xs font-semibold">
                    {t(`products.detail.shippingError.${shippingError}`)}
                  </p>
                )}

                {Object.keys(quotes).length > 0 && (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs font-bold text-brand-charcoal/70">
                      {t("cart.shipping.select")}
                    </p>
                    {items.map((item) => {
                      const options = shippingOptionsOf(item.id);
                      if (options.length === 0) return null;
                      const option = selected[item.id];
                      return (
                        <label key={item.id} className="block">
                          <span className={labelClass}>
                            {t(`products.${item.product}.name`)} · {item.name}
                          </span>
                          <select
                            value={option ? optionValue(option) : ""}
                            onChange={(e) => chooseShipping(item.id, e.target.value)}
                            className={inputClass}
                          >
                            {options.map((candidate) => (
                              <option key={optionValue(candidate)} value={optionValue(candidate)}>
                                {serviceLabel(candidate)} — {brl(candidate.price ?? 0)} (
                                {deliveryLabel(candidate, t)})
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })}
                  </div>
                )}

                {!shippingReady && Object.keys(quotes).length === 0 && (
                  <p className="mt-3 rounded-2xl bg-brand-teal/15 px-4 py-3 text-xs font-semibold">
                    {t("cart.shipping.notCalculated")}
                  </p>
                )}
              </div>

              {/* 3. Pagamento */}
              <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
                <p className="mb-4 flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                  <CreditCard className="h-4 w-4" />
                  {t("cart.step.payment")}
                </p>
                {loadingPayments && (
                  <p className="text-xs text-muted">{t("checkout.loadingMethods")}</p>
                )}
                <div className="space-y-2">
                  {PAYMENT_METHODS.map((method) => {
                    const isSelected = payment === method.id;
                    const available = Boolean(paymentsStatus?.methods?.[method.id]);
                    return (
                      <button
                        key={method.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={!available}
                        onClick={() => setPayment(method.id)}
                        className={`flex w-full items-start gap-3 rounded-2xl border-2 border-brand-charcoal p-3 text-left transition-all ${
                          isSelected
                            ? "bg-brand-light-pink shadow-comic-sm"
                            : "bg-brand-cream hover:bg-brand-light-pink/60"
                        } disabled:cursor-not-allowed disabled:opacity-55`}
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-brand-charcoal ${
                            isSelected ? "bg-brand-teal text-white" : "bg-white"
                          }`}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <span className="flex-1">
                          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                            {t(`checkout.method.${method.id}`)}
                            {paymentsStatus && !available && (
                              <span className="rounded-full border-2 border-brand-charcoal bg-white px-2 py-0.5 font-display text-[10px] font-bold uppercase">
                                {t("checkout.unavailable")}
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted">
                            {t(`checkout.method.${method.id}.note`)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Dados */}
              <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
                <p className="mb-4 flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                  <User className="h-4 w-4" />
                  {t("cart.step.contact")}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="sm:col-span-2">
                    <span className={labelClass}>{t("checkout.name")}</span>
                    <input
                      type="text"
                      value={customer.name}
                      onChange={(e) => setField("name", e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label>
                    <span className={labelClass}>{t("checkout.phone")}</span>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={customer.phone}
                      onChange={(e) => setField("phone", e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label>
                    <span className={labelClass}>{t("checkout.email")}</span>
                    <input
                      type="email"
                      value={customer.email}
                      onChange={(e) => setField("email", e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label>
                    <span className={labelClass}>{t("checkout.cpf")}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={customer.cpf}
                      onChange={(e) => setField("cpf", e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label>
                    <span className={labelClass}>{t("cart.shipping.cep")}</span>
                    <span className="relative block">
                      <MapPin className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-charcoal/50" />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cep}
                        onChange={(e) => setCep(e.target.value)}
                        placeholder={formatCep("00000000")}
                        className={`${inputClass} pl-11`}
                      />
                    </span>
                  </label>
                  <label className="sm:col-span-2">
                    <span className={labelClass}>{t("checkout.street")}</span>
                    <input
                      type="text"
                      value={customer.street}
                      onChange={(e) => setField("street", e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label>
                    <span className={labelClass}>{t("checkout.number")}</span>
                    <input
                      type="text"
                      value={customer.number}
                      onChange={(e) => setField("number", e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label>
                    <span className={labelClass}>{t("checkout.complement")}</span>
                    <input
                      type="text"
                      value={customer.complement}
                      onChange={(e) => setField("complement", e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label>
                    <span className={labelClass}>{t("checkout.neighborhood")}</span>
                    <input
                      type="text"
                      value={customer.neighborhood}
                      onChange={(e) => setField("neighborhood", e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label>
                    <span className={labelClass}>{t("checkout.city")}</span>
                    <input
                      type="text"
                      value={customer.city}
                      onChange={(e) => setField("city", e.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label>
                    <span className={labelClass}>{t("checkout.state")}</span>
                    <input
                      type="text"
                      value={customer.state}
                      maxLength={2}
                      onChange={(e) => setField("state", e.target.value.toUpperCase())}
                      className={inputClass}
                    />
                  </label>
                </div>
              </div>

              {/* Resumo */}
              <div className="rounded-3xl border-2 border-brand-charcoal bg-brand-purple p-5 text-white shadow-comic">
                <dl className="space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt>{t("cart.totals.items")}</dt>
                    <dd className="font-display font-extrabold">{brl(summary.subtotal)}</dd>
                  </div>
                  {summary.discountTotal > 0 && (
                    <div className="flex items-center justify-between gap-3 text-white/90">
                      <dt>
                        {t("cart.totals.discount")} ({brl(summary.discount)} × {summary.count})
                      </dt>
                      <dd className="font-display font-extrabold">-{brl(summary.discountTotal)}</dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <dt>{t("cart.totals.shipping")}</dt>
                    <dd className="font-display font-extrabold">
                      {shippingReady ? brl(shippingTotal) : t("cart.totals.shippingPending")}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t-2 border-white/30 pt-2 text-base">
                    <dt className="font-display font-extrabold uppercase">{t("cart.totals.total")}</dt>
                    <dd className="font-display text-2xl font-extrabold">
                      {shippingReady ? brl(total) : brl(summary.itemsTotal)}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-[11px] text-white/75">
                  {t("cart.totals.installments", { count: String(pricing.installments.count) })}
                </p>
              </div>

              {error && (
                <p className="rounded-2xl border-2 border-brand-charcoal bg-brand-light-pink px-4 py-3 text-sm font-semibold shadow-comic-sm">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={submit}
                disabled={submitting || shippingLoading}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-pink font-display text-lg font-bold text-white shadow-comic transition-all hover:-translate-y-0.5 hover:shadow-comic-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                <CreditCard className="h-5 w-5" />
                {submitting ? t("checkout.processing") : t("checkout.submit")}
              </button>

            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
