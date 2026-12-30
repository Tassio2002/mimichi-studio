import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Package, Truck } from "lucide-react";
import { adminApi } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { brl, formatDateTimeBR } from "../lib/format";
import { formatCep, serviceLabel } from "../lib/shipping";
import { FULFILLMENT_STAGES, stageDates } from "../components/OrderTimeline";
import { AdminCard, AdminInput, AdminLabel, SaveButton } from "./ui";
import type { AdminOrder, FulfillmentStatus, OrderShipping } from "../lib/types";

const SAVE_ERRORS = ["tracking_required", "invalid_tracking_code", "not_paid"];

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

function OrderCard({ order }: { order: AdminOrder }) {
  const { t } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const paid = order.status === "paid";
  const [stage, setStage] = useState<FulfillmentStatus>(order.fulfillment_status ?? "paid");
  const [tracking, setTracking] = useState(order.tracking_code ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!paid) return;
    const code = tracking.trim();
    if ((stage === "shipped" || stage === "delivered") && !code) {
      toast.error(t("admin.onlineOrders.error.tracking_required"));
      return;
    }
    setSaving(true);
    try {
      await adminApi.updateOrder(order.id, { fulfillment_status: stage, tracking_code: code });
      await queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      toast.success(t("admin.saved"));
    } catch (err) {
      const error = err instanceof Error ? err.message : "";
      toast.error(
        t(
          SAVE_ERRORS.includes(error)
            ? `admin.onlineOrders.error.${error}`
            : "admin.onlineOrders.error.default",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const customer = order.customer ?? {};
  const addressLine = [customer.street, customer.number].filter(Boolean).join(", ");
  const cityLine = [customer.neighborhood, [customer.city, customer.state].filter(Boolean).join("/")]
    .filter(Boolean)
    .join(" — ");
  const paymentTone = paid
    ? "bg-brand-teal text-white"
    : order.status === "canceled"
      ? "bg-brand-light-pink text-brand-charcoal"
      : "bg-brand-purple text-white";
  const paymentLabel = paid
    ? t("admin.onlineOrders.paymentPaid")
    : order.status === "canceled"
      ? t("admin.onlineOrders.paymentCanceled")
      : t("admin.onlineOrders.paymentPending");
  const historyDates = stageDates(order.fulfillment_history);
  const historyEntries = FULFILLMENT_STAGES.filter((item) => historyDates[item]);

  return (
    <AdminCard className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 font-display text-base font-extrabold">
            <Package className="h-4 w-4 text-brand-pink" />
            {t("admin.onlineOrders.orderTitle", { id: order.id })}
          </p>
          <p className="text-xs text-muted">{formatDateTimeBR(order.created_at)}</p>
        </div>
        <span
          className={`rounded-full border-2 border-brand-charcoal px-3 py-1 font-display text-xs font-extrabold uppercase ${paymentTone}`}
        >
          {paymentLabel}
        </span>
      </div>

      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-2xl bg-brand-cream p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
            {t("admin.onlineOrders.customer")}
          </p>
          <p className="mt-1 font-semibold">{customer.name || "—"}</p>
          <p>{customer.phone || "—"}</p>
          {customer.email && <p className="break-all">{customer.email}</p>}
          {customer.cpf && <p className="text-xs text-muted">CPF: {customer.cpf}</p>}
          <p className="mt-1 text-xs text-muted">{t(`payment.${order.payment_method}`)}</p>
        </div>
        <div className="rounded-2xl bg-brand-cream p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
            {t("admin.onlineOrders.address")}
          </p>
          <p className="mt-1">{addressLine || "—"}</p>
          {customer.complement && <p>{customer.complement}</p>}
          {cityLine && <p>{cityLine}</p>}
          {customer.cep && <p>CEP: {formatCep(customer.cep)}</p>}
        </div>
      </div>

      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
          {t("admin.orders.pets")} ({order.pet_count})
        </p>
        <ul className="mt-1.5 space-y-2 text-sm">
          {order.items.map((item, index) => (
            <li key={index} className="rounded-2xl bg-brand-cream p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold leading-tight">
                    {item.product_name} · {t(`quote.petType.${item.type}`)} · {item.name}
                  </p>
                  {item.options.length > 0 && (
                    <p className="text-xs text-muted">
                      {item.options.map((option) => t(`quote.option.${option}`)).join(", ")}
                    </p>
                  )}
                  {(item.answers ?? []).length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-xs text-muted">
                      {(item.answers ?? []).map((answer, answerIndex) => (
                        <li key={`${answer.label}-${answerIndex}`}>
                          <span className="font-semibold text-brand-charcoal">{answer.label}:</span>{" "}
                          {answer.value}
                        </li>
                      ))}
                    </ul>
                  )}
                  {item.shipping && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                      <Truck className="h-3.5 w-3.5" />
                      {serviceLabel(shippingAsOption(item.shipping))} · {brl(item.shipping.price)}
                    </p>
                  )}
                </div>
                <span className="shrink-0 font-display text-sm font-extrabold">
                  {brl(item.unit_price)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-2xl border-2 border-brand-charcoal/15 p-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-[11px] uppercase text-muted">{t("order.subtotal")}</dt>
          <dd className="font-display font-extrabold">{brl(order.items_total)}</dd>
        </div>
        {order.discount_total > 0 && (
          <div>
            <dt className="text-[11px] uppercase text-muted">{t("order.discount")}</dt>
            <dd className="font-display font-extrabold">-{brl(order.discount_total)}</dd>
          </div>
        )}
        <div>
          <dt className="text-[11px] uppercase text-muted">{t("order.shippingTotal")}</dt>
          <dd className="font-display font-extrabold">{brl(order.shipping_total)}</dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase text-muted">{t("order.total")}</dt>
          <dd className="font-display text-base font-extrabold">{brl(order.total)}</dd>
        </div>
      </dl>

      <div className="space-y-3 rounded-2xl bg-brand-cream p-3">
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
          {t("admin.onlineOrders.fulfillment")}
        </p>

        {!paid && (
          <p className="rounded-xl bg-brand-light-pink px-3 py-2 text-xs font-semibold">
            {t("admin.onlineOrders.awaitingPaymentHint")}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <AdminLabel>{t("admin.onlineOrders.stage")}</AdminLabel>
            <select
              value={paid ? stage : ""}
              onChange={(e) => setStage(e.target.value as FulfillmentStatus)}
              disabled={!paid}
              className="h-11 w-full rounded-xl border-2 border-brand-charcoal bg-white px-3 text-sm font-semibold outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {!paid && <option value="">{t("admin.onlineOrders.awaitingPayment")}</option>}
              {FULFILLMENT_STAGES.map((item) => (
                <option key={item} value={item}>
                  {t(`order.track.${item}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <AdminLabel>{t("admin.onlineOrders.tracking")}</AdminLabel>
            <AdminInput
              value={tracking}
              onChange={(e) => setTracking(e.target.value.toUpperCase())}
              placeholder={t("admin.onlineOrders.trackingPlaceholder")}
              disabled={!paid}
              className="bg-white uppercase disabled:cursor-not-allowed disabled:opacity-60"
            />
          </label>
        </div>

        <p className="text-xs text-muted">{t("admin.onlineOrders.trackingHint")}</p>

        {historyEntries.length > 0 && (
          <p className="text-xs text-muted">
            <span className="font-bold uppercase tracking-wide text-brand-charcoal">
              {t("admin.onlineOrders.history")}:
            </span>{" "}
            {historyEntries
              .map(
                (item) =>
                  `${t(`order.track.${item}`)} (${formatDateTimeBR(historyDates[item])})`,
              )
              .join(" · ")}
          </p>
        )}

        <SaveButton onClick={save} saving={saving} tone="teal">
          {t("admin.onlineOrders.save")}
        </SaveButton>
      </div>
    </AdminCard>
  );
}

export default function OnlineOrdersTab({ code }: { code: string }) {
  const { t } = useSite();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-orders", code],
    queryFn: () => adminApi.getOrders(),
  });

  if (isLoading) return <p className="text-sm text-muted">Carregando...</p>;
  if (error) return <p className="text-sm text-brand-pink">{t("admin.loadError")}</p>;
  if (!data || data.length === 0) {
    return (
      <AdminCard>
        <p className="text-sm text-muted">{t("admin.onlineOrders.empty")}</p>
      </AdminCard>
    );
  }
  return (
    <div className="space-y-4">
      {data.map((order) => (
        <OrderCard key={order.id} order={order} />
      ))}
    </div>
  );
}
