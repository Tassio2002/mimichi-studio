import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  Truck,
} from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import OrderTimeline from "../components/OrderTimeline";
import { useSite } from "../lib/site";
import { fetchOrder, fetchOrderTracking, refreshOrder } from "../lib/api";
import { brl, formatDateTimeBR } from "../lib/format";
import { deliveryLabel, serviceLabel } from "../lib/shipping";
import type { FulfillmentStatus, OrderShipping } from "../lib/types";

function shippingAsOption(shipping: OrderShipping) {
  return {
    id: shipping.service_id,
    name: shipping.name,
    company: shipping.company,
    price: shipping.price,
    delivery_time: shipping.delivery_time,
    delivery_min: shipping.delivery_min,
    delivery_max: shipping.delivery_max,
    error: null,
  };
}

export default function OrderPage() {
  const { token = "" } = useParams();
  const { t, waLink } = useSite();
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: order, isLoading, error } = useQuery({
    queryKey: ["order", token],
    queryFn: () => fetchOrder(token),
    enabled: Boolean(token),
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status === "paid" ? 60_000 : 10_000,
  });

  const trackingQuery = useQuery({
    queryKey: ["order-tracking", token, order?.tracking_code],
    queryFn: () => fetchOrderTracking(token),
    enabled: Boolean(
      token &&
        order?.tracking_code &&
        (order.fulfillment_status === "shipped" || order.fulfillment_status === "delivered"),
    ),
    retry: false,
    staleTime: 60_000,
  });
  const tracking = trackingQuery.data;

  const check = async () => {
    setChecking(true);
    try {
      const updated = await refreshOrder(token);
      queryClient.setQueryData(["order", token], updated);
    } catch {
      /* mantém o status atual */
    } finally {
      setChecking(false);
    }
  };

  const copyCode = async () => {
    if (!order?.tracking_code) return;
    try {
      await navigator.clipboard.writeText(order.tracking_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* o cliente pode selecionar e copiar o código na mão */
    }
  };

  const status = order?.status ?? "pending";
  // Se o rastreio já mostra "Entregue", a linha do tempo também marca a entrega.
  const stage: FulfillmentStatus | null = order
    ? tracking?.delivered
      ? "delivered"
      : order.fulfillment_status ?? (order.status === "paid" ? "paid" : null)
    : null;
  const statusTone =
    status === "paid"
      ? "bg-brand-teal text-white"
      : status === "canceled"
        ? "bg-brand-light-pink text-brand-charcoal"
        : "bg-brand-purple text-white";
  const hintKey =
    status === "paid"
      ? `order.track.${stage ?? "paid"}Desc`
      : status === "canceled"
        ? "order.canceledHint"
        : "order.pendingHint";
  const statusLabel = status === "paid" ? t(`order.track.${stage ?? "paid"}`) : t(`order.status.${status}`);

  const refreshTracking = () => {
    void trackingQuery.refetch();
  };

  return (
    <div className="min-h-full bg-brand-cream font-body text-brand-charcoal">
      <Header />
      <main className="px-4 py-10 sm:px-6 md:py-14">
        <div className="mx-auto max-w-3xl">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border-2 border-brand-charcoal bg-white px-4 py-2 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5 hover:shadow-comic"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("order.backHome")}
          </Link>

          {isLoading && <p className="mt-8 text-sm text-muted">{t("order.loading")}</p>}

          {!isLoading && (error || !order) && (
            <div className="mt-8 rounded-3xl border-2 border-brand-charcoal bg-white p-6 text-center shadow-comic-sm">
              <p className="text-sm text-muted">{t("order.notFound")}</p>
              <a
                href={waLink()}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-whatsapp px-5 py-3 font-display text-sm font-bold text-white shadow-comic-sm"
              >
                <MessageCircle className="h-4 w-4" />
                {t("order.whatsapp")}
              </a>
            </div>
          )}

          {!isLoading && order && (
            <div className="mt-6 space-y-4">
              <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-6 shadow-comic">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="font-display text-2xl font-extrabold">
                    {t("order.title", { id: order.id })}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal px-3 py-1 font-display text-xs font-extrabold uppercase ${statusTone}`}
                  >
                    {status === "paid" ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Clock className="h-4 w-4" />
                    )}
                    {statusLabel}
                  </span>
                </div>
                <p className="mt-3 text-sm text-muted">{t(hintKey)}</p>
                <p className="mt-2 text-xs text-muted">
                  {t("order.method")}:{" "}
                  <span className="font-semibold text-brand-charcoal">
                    {t(`payment.${order.payment_method}`)}
                  </span>
                </p>

                {status === "pending" && (
                  <button
                    type="button"
                    onClick={check}
                    disabled={checking}
                    className="mt-4 inline-flex items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-teal px-5 py-2.5 font-display text-sm font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
                    {checking ? t("order.checking") : t("order.check")}
                  </button>
                )}
              </div>

              {status === "paid" && stage && (
                <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm sm:p-6">
                  <p className="font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                    {t("order.track.title")}
                  </p>
                  <div className="mt-4">
                    <OrderTimeline current={stage} history={order.fulfillment_history} />
                  </div>

                  {order.tracking_code && (
                    <div className="mt-5 rounded-2xl bg-brand-cream p-4">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-pink">
                        <Truck className="h-3.5 w-3.5" />
                        {t("order.track.code")}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="rounded-xl border-2 border-brand-charcoal bg-white px-3 py-1.5 font-display text-base font-extrabold tracking-wide">
                          {order.tracking_code}
                        </span>
                        <button
                          type="button"
                          onClick={copyCode}
                          className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-4 py-1.5 font-display text-xs font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5"
                        >
                          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied ? t("order.track.copied") : t("order.track.copy")}
                        </button>
                      </div>

                      {trackingQuery.isLoading && (
                        <p className="mt-3 text-sm text-muted">{t("order.track.loading")}</p>
                      )}

                      {!trackingQuery.isLoading && trackingQuery.error && !tracking && (
                        <p className="mt-3 rounded-xl bg-brand-light-pink px-3 py-2 text-xs font-semibold">
                          {t("order.track.error")}
                        </p>
                      )}

                      {tracking && tracking.found && (
                        <div className="mt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-extrabold text-brand-charcoal">
                              {tracking.status || "—"}
                            </span>
                            {tracking.carrier && (
                              <span className="rounded-full border-2 border-brand-charcoal bg-white px-2.5 py-0.5 text-[11px] font-bold uppercase text-brand-charcoal">
                                {tracking.carrier}
                              </span>
                            )}
                            {tracking.delayed && (
                              <span className="rounded-full border-2 border-brand-charcoal bg-brand-light-pink px-2.5 py-0.5 text-[11px] font-bold text-brand-charcoal">
                                {t("order.track.delayed")}
                              </span>
                            )}
                          </div>
                          {tracking.carrier && (
                            <p className="mt-1 text-xs text-muted">
                              {t("order.track.carrier", { carrier: tracking.carrier })}
                            </p>
                          )}
                          {tracking.estimated_delivery && (
                            <p className="text-xs text-muted">
                              {t("order.track.estimated", { date: tracking.estimated_delivery })}
                            </p>
                          )}

                          {tracking.events.length > 0 && (
                            <>
                              <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-brand-pink">
                                {t("order.track.events")}
                              </p>
                              <ul className="mt-1.5 max-h-80 space-y-2 overflow-y-auto pr-1">
                                {tracking.events.map((event, index) => (
                                  <li
                                    key={`${event.date}-${index}`}
                                    className="rounded-xl border-2 border-brand-charcoal/25 bg-white px-3 py-2"
                                  >
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                      <span className="text-xs font-bold text-brand-charcoal">
                                        {event.status || event.description}
                                      </span>
                                      <span className="text-[11px] text-muted">{event.date}</span>
                                    </div>
                                    {event.unit && <p className="text-xs text-muted">{event.unit}</p>}
                                    {event.description && event.description !== event.status && (
                                      <p className="text-xs text-muted">{event.description}</p>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </>
                          )}
                        </div>
                      )}

                      {tracking && !tracking.found && (
                        <p className="mt-3 text-xs text-muted">{t("order.track.notFound")}</p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        {tracking?.fallback_url && (
                          <a
                            href={tracking.fallback_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-4 py-1.5 font-display text-xs font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            {t("order.track.correios")}
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={refreshTracking}
                          disabled={trackingQuery.isFetching}
                          className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-brand-teal px-4 py-1.5 font-display text-xs font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5 disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${trackingQuery.isFetching ? "animate-spin" : ""}`}
                          />
                          {t("order.track.refresh")}
                        </button>
                      </div>
                      {tracking && (
                        <p className="mt-2 text-[11px] text-muted">
                          {t("order.track.updatedAt", { date: formatDateTimeBR(tracking.fetched_at) })}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
                <p className="font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                  {t("order.items")}
                </p>
                <ul className="mt-3 space-y-3">
                  {order.items.map((item, index) => (
                    <li
                      key={index}
                      className="rounded-2xl border-2 border-brand-charcoal/40 bg-brand-cream p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-display text-base font-extrabold leading-tight">
                            {item.product_name}
                          </p>
                          <p className="mt-0.5 text-sm text-muted">
                            {t(`quote.petType.${item.type}`)} · {item.name}
                          </p>
                          {item.options.length > 0 && (
                            <p className="mt-1 text-xs text-muted">
                              {item.options.map((option) => t(`quote.option.${option}`)).join(", ")}
                            </p>
                          )}
                          {(item.answers ?? []).length > 0 && (
                            <ul className="mt-1 space-y-0.5 text-xs text-muted">
                              {(item.answers ?? []).map((answer, answerIndex) => (
                                <li key={`${answer.label}-${answerIndex}`}>
                                  <span className="font-semibold text-brand-charcoal">
                                    {answer.label}:
                                  </span>{" "}
                                  {answer.value}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <span className="shrink-0 font-display text-sm font-extrabold">
                          {brl(item.unit_price)}
                        </span>
                      </div>
                      {item.shipping && (
                        <div className="mt-3 flex items-center justify-between gap-3 border-t border-dashed border-brand-charcoal/25 pt-2 text-xs">
                          <span className="text-muted">
                            {t("order.shipping", { name: item.name })}:{" "}
                            <span className="font-semibold text-brand-charcoal">
                              {serviceLabel(shippingAsOption(item.shipping))}
                            </span>{" "}
                            ({deliveryLabel(shippingAsOption(item.shipping), t)})
                          </span>
                          <span className="font-display font-extrabold">
                            {brl(item.shipping.price)}
                          </span>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-3xl border-2 border-brand-charcoal bg-brand-purple p-5 text-white shadow-comic">
                <dl className="space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt>{t("order.subtotal")}</dt>
                    <dd className="font-display font-extrabold">{brl(order.subtotal)}</dd>
                  </div>
                  {order.discount_total > 0 && (
                    <div className="flex items-center justify-between gap-3 text-white/90">
                      <dt>{t("order.discount")}</dt>
                      <dd className="font-display font-extrabold">-{brl(order.discount_total)}</dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <dt>{t("order.shippingTotal")}</dt>
                    <dd className="font-display font-extrabold">{brl(order.shipping_total)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t-2 border-white/30 pt-2 text-base">
                    <dt className="font-display font-extrabold uppercase">{t("order.total")}</dt>
                    <dd className="font-display text-2xl font-extrabold">{brl(order.total)}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs text-white/80">
                  {t("order.customer")}: {order.customer.name}
                </p>
              </div>

              <div className="text-center">
                <a
                  href={waLink(t("order.whatsappMessage", { id: order.id }))}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-whatsapp px-5 py-3 font-display text-sm font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5"
                >
                  <MessageCircle className="h-4 w-4" />
                  {t("order.whatsapp")}
                </a>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
