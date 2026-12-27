import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MessageCircle, Package, Search } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useSite } from "../lib/site";
import { lookupOrders } from "../lib/api";
import { brl, formatDateTimeBR } from "../lib/format";
import type { LookupOrder } from "../lib/types";

const inputClass =
  "h-12 w-full rounded-2xl border-2 border-brand-charcoal bg-brand-cream px-4 font-body text-base text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink";
const labelClass = "mb-1 block text-xs font-semibold text-brand-charcoal/70";

export default function MyOrdersPage() {
  const { t, waLink } = useSite();
  const [orderId, setOrderId] = useState("");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<"invalid" | "notFound" | "default" | null>(null);
  const [orders, setOrders] = useState<LookupOrder[] | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!orderId.trim() || !contact.trim()) {
      setOrders(null);
      setError("invalid");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await lookupOrders(orderId.trim(), contact.trim());
      setOrders(result.orders);
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setOrders(null);
      setError(code === "not_found" ? "notFound" : code === "invalid_lookup" ? "invalid" : "default");
    } finally {
      setLoading(false);
    }
  };

  const stageLabel = (order: LookupOrder) =>
    order.status === "paid"
      ? t(`order.track.${order.fulfillment_status ?? "paid"}`)
      : t(`order.status.${order.status}`);

  return (
    <div className="min-h-full bg-brand-cream font-body text-brand-charcoal">
      <Header />
      <main className="px-4 py-10 sm:px-6 md:py-14">
        <div className="mx-auto max-w-2xl">
          <p className="font-display text-sm font-bold uppercase tracking-wide text-brand-pink">
            {t("nav.myOrders")}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold sm:text-4xl">
            {t("myOrders.title")}
          </h1>
          <p className="mt-2 text-sm text-muted">{t("myOrders.subtitle")}</p>

          <form
            onSubmit={submit}
            className="mt-6 rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic sm:p-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                <span className={labelClass}>{t("myOrders.orderId")}</span>
                <input
                  inputMode="numeric"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  placeholder={t("myOrders.orderIdPlaceholder")}
                  className={inputClass}
                />
              </label>
              <label>
                <span className={labelClass}>{t("myOrders.contact")}</span>
                <input
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder={t("myOrders.contactPlaceholder")}
                  className={inputClass}
                />
              </label>
            </div>

            {error && (
              <p className="mt-3 rounded-2xl bg-brand-light-pink px-4 py-2.5 text-sm font-semibold">
                {t(`myOrders.${error}`)}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-4 inline-flex h-12 items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-pink px-6 font-display text-base font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {loading ? t("myOrders.searching") : t("myOrders.submit")}
            </button>

            <p className="mt-3 text-xs text-muted">{t("myOrders.hint")}</p>
          </form>

          {orders && orders.length > 0 && (
            <div className="mt-6 space-y-3">
              <p className="font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                {t("myOrders.found")}
              </p>
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-brand-charcoal bg-brand-light-pink">
                        <Package className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="font-display text-lg font-extrabold leading-tight">
                          {t("order.title", { id: order.id })}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {formatDateTimeBR(order.created_at)} · {brl(order.total)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border-2 border-brand-charcoal px-3 py-1 font-display text-xs font-extrabold uppercase ${
                        order.status === "paid"
                          ? "bg-brand-teal text-white"
                          : order.status === "canceled"
                            ? "bg-brand-light-pink text-brand-charcoal"
                            : "bg-brand-purple text-white"
                      }`}
                    >
                      {stageLabel(order)}
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-muted">
                      {order.items.map((item) => item.name).join(", ")}
                    </p>
                    <Link
                      to={`/pedido/${order.token}`}
                      className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-4 py-2 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5 hover:bg-brand-light-pink"
                    >
                      {t("myOrders.view")}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-center">
            <span className="text-sm text-muted">{t("myOrders.help")}</span>
            <a
              href={waLink()}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-whatsapp px-5 py-2.5 font-display text-sm font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5"
            >
              <MessageCircle className="h-4 w-4" />
              {t("order.whatsapp")}
            </a>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
