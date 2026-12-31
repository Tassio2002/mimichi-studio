import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, Truck } from "lucide-react";
import { adminApi } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { brl } from "../lib/format";
import { AdminCard, AdminInput, AdminLabel, SaveButton } from "./ui";
import OnlineOrdersTab from "./OnlineOrdersTab";
import type { QuoteLead, ShippingOption, ShippingQuote } from "../lib/types";

const STATUSES = [
  { value: "", key: "admin.orders.statusNone" },
  { value: "paid", key: "admin.orders.status.paid" },
  { value: "notPaid", key: "admin.orders.status.notPaid" },
  { value: "scheduled", key: "admin.orders.status.scheduled" },
];

function dateLabel(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("pt-BR");
}

const SHIPPING_ERRORS = [
  "not_configured",
  "invalid_cep",
  "invalid_origin_cep",
  "invalid_token",
  "no_result",
  "network",
];

function deliveryLabel(option: ShippingOption, t: (key: string, vars?: Record<string, string | number>) => string) {
  const { delivery_min: min, delivery_max: max, delivery_time: time } = option;
  if (min != null && max != null && max > min) {
    return t("admin.orders.shippingDaysRange", { min, max });
  }
  const days = min ?? time;
  if (days != null) return t("admin.orders.shippingDays", { count: days });
  return "";
}

function ShippingBox({ lead }: { lead: QuoteLead }) {
  const { t } = useSite();
  const queryClient = useQueryClient();
  const [cep, setCep] = useState(lead.cep ?? "");
  const [quote, setQuote] = useState<ShippingQuote | null>(lead.shipping_quote ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCep(lead.cep ?? "");
    setQuote(lead.shipping_quote ?? null);
    setError(null);
  }, [lead.id]);

  // Sync with the saved quote only when it is newer than the one on screen,
  // so a late list refresh cannot replace a result just calculated.
  useEffect(() => {
    const incoming = lead.shipping_quote;
    if (!incoming) return;
    setQuote((current) => {
      if (current && new Date(current.quoted_at).getTime() > new Date(incoming.quoted_at).getTime()) {
        return current;
      }
      return incoming;
    });
  }, [lead.id, lead.shipping_quote]);

  const calculate = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminApi.calculateShipping(lead.id, cep);
      setQuote(result);
      await queryClient.invalidateQueries({ queryKey: ["admin-leads"] });
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(SHIPPING_ERRORS.includes(code) ? code : "default");
    } finally {
      setLoading(false);
    }
  };

  const options = [...(quote?.options ?? [])].sort((a, b) => {
    if (a.price == null && b.price == null) return 0;
    if (a.price == null) return 1;
    if (b.price == null) return -1;
    return a.price - b.price;
  });

  return (
    <div className="rounded-2xl bg-brand-cream p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-pink">
        <Truck className="h-3.5 w-3.5" />
        {t("admin.orders.shipping")}
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="min-w-[160px] flex-1">
          <AdminLabel>{t("admin.orders.shippingCep")}</AdminLabel>
          <AdminInput
            inputMode="numeric"
            value={cep}
            onChange={(e) => setCep(e.target.value)}
            placeholder="00000-000"
          />
        </label>
        <button
          type="button"
          onClick={calculate}
          disabled={loading}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-teal px-5 font-display text-sm font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Truck className="h-4 w-4" />
          {loading ? t("admin.orders.calculating") : t("admin.orders.calculateShipping")}
        </button>
      </div>

      {error && (
        <p className="mt-2 rounded-xl bg-brand-light-pink px-3 py-2 text-xs font-semibold">
          {t(`admin.orders.shippingError.${error}`)}
        </p>
      )}

      {quote && options.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-muted">
            {t("admin.orders.shippingAt", {
              date: dateLabel(quote.quoted_at),
              cep: quote.cep.replace(/^(\d{5})(\d{3})$/, "$1-$2"),
            })}
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {options.map((option, index) => (
              <li
                key={`${option.id}-${index}`}
                className="flex items-center justify-between gap-3 rounded-xl border-2 border-brand-charcoal bg-white px-3 py-2"
              >
                {option.price != null ? (
                  <>
                    <span className="text-sm font-semibold">
                      {option.company ? `${option.company} · ` : ""}
                      {option.name}
                    </span>
                    <span className="text-right">
                      <span className="block font-display text-sm font-extrabold">
                        {brl(option.price)}
                      </span>
                      <span className="block text-xs text-muted">
                        {deliveryLabel(option, t)}
                      </span>
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-muted">
                    <b className="text-brand-charcoal">
                      {option.company ? `${option.company} · ` : ""}
                      {option.name}:
                    </b>{" "}
                    {option.error}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function LeadCard({ lead }: { lead: QuoteLead }) {
  const { t } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(lead.status ?? "");
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.updateLead(lead.id, { status: status || null, notes: notes || null });
      await queryClient.invalidateQueries({ queryKey: ["admin-leads"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(t("admin.orders.deleteConfirm"))) return;
    try {
      await adminApi.deleteLead(lead.id);
      await queryClient.invalidateQueries({ queryKey: ["admin-leads"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    }
  };

  const items = Array.isArray(lead.items) ? (lead.items as Record<string, unknown>[]) : [];

  return (
    <AdminCard className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-display text-base font-extrabold">
            #{lead.id} · {lead.product}
          </p>
          <p className="text-xs text-muted">{dateLabel(lead.created_at)}</p>
        </div>
        {lead.status && (
          <span className="rounded-full border-2 border-brand-charcoal bg-brand-light-pink px-3 py-1 text-xs font-bold">
            {t(`admin.orders.status.${lead.status}`)}
          </span>
        )}
      </div>

      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-2xl bg-brand-cream p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
            {t("admin.orders.contact")}
          </p>
          <p className="mt-1">{lead.customer_name || "—"}</p>
          <p>{lead.phone || "—"}</p>
          <p>{lead.cep ? `CEP: ${lead.cep}` : ""}</p>
        </div>
        <div className="rounded-2xl bg-brand-cream p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
            {t("admin.orders.total")}
          </p>
          <p className="mt-1 font-display text-lg font-extrabold">
            {lead.total_price != null
              ? lead.total_price.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
              : "—"}
          </p>
          <p className="text-xs text-muted">
            {lead.payment ? t(`payment.${lead.payment}`) : ""}
          </p>
          {lead.order_id && (
            <p className="text-xs font-semibold text-brand-teal">Pedido online #{lead.order_id}</p>
          )}
          <p className="text-xs text-muted">
            {lead.pet_count} {lead.pet_count === 1 ? "pet" : "pets"}
          </p>
        </div>
      </div>

      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
          {t("admin.orders.pets")}
        </p>
        <ul className="mt-1 space-y-1 text-sm">
          {(lead.pets ?? []).map((pet, index) => (
            <li key={index} className="flex flex-wrap gap-2">
              <span className="font-semibold">Pet {index + 1}:</span>
              {t(`quote.petType.${pet.type}`)} · {pet.name}
              {items[index] &&
                Array.isArray(items[index].options) &&
                (items[index].options as string[]).length > 0 && (
                  <span className="text-xs text-muted">
                    ({(items[index].options as string[]).map((o) => t(`quote.option.${o}`)).join(", ")})
                  </span>
                )}
            </li>
          ))}
        </ul>
      </div>

      {lead.photo_urls.length > 0 && (
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
            {t("admin.orders.photos")} ({lead.photo_urls.length})
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {lead.photo_urls.map((url) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="overflow-hidden rounded-xl border-2 border-brand-charcoal"
              >
                <img src={url} alt="Foto enviada" className="h-16 w-16 object-cover" />
              </a>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
          {t("admin.orders.message")}
        </p>
        <pre className="mt-1 whitespace-pre-wrap rounded-2xl bg-brand-cream p-3 font-body text-xs leading-relaxed">
          {lead.whatsapp_message}
        </pre>
      </div>

      <ShippingBox lead={lead} />

      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <AdminLabel>{t("admin.orders.status")}</AdminLabel>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-11 w-full rounded-xl border-2 border-brand-charcoal bg-brand-cream px-3 text-sm font-semibold outline-none"
          >
            {STATUSES.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.key)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <AdminLabel>{t("admin.orders.notes")}</AdminLabel>
          <AdminInput
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("admin.orders.notesPlaceholder")}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SaveButton onClick={save} saving={saving}>
          {t("admin.orders.saveStatus")}
        </SaveButton>
        <button
          type="button"
          onClick={remove}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-4 py-2 font-display text-xs font-bold text-brand-charcoal hover:bg-brand-light-pink"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {t("admin.orders.delete")}
        </button>
      </div>
    </AdminCard>
  );
}

function LeadsList({ code }: { code: string }) {
  const { t } = useSite();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-leads", code],
    queryFn: () => adminApi.getLeads(),
  });

  if (isLoading) return <p className="text-sm text-muted">Carregando...</p>;
  if (error) return <p className="text-sm text-brand-pink">{t("admin.loadError")}</p>;
  if (!data || data.length === 0) {
    return (
      <AdminCard>
        <p className="text-sm text-muted">{t("admin.orders.empty")}</p>
      </AdminCard>
    );
  }
  return (
    <div className="space-y-4">
      {data.map((lead) => (
        <LeadCard key={lead.id} lead={lead} />
      ))}
    </div>
  );
}

export default function OrdersTab({ code }: { code: string }) {
  const { t } = useSite();
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 font-display text-lg font-extrabold">{t("admin.orders.sectionLeads")}</h2>
        <LeadsList code={code} />
      </section>
      <section>
        <h2 className="mb-3 font-display text-lg font-extrabold">
          {t("admin.tab.onlineOrders")}
        </h2>
        <OnlineOrdersTab code={code} />
      </section>
    </div>
  );
}
