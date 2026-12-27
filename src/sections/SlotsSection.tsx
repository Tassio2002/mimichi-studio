import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Clock, Lock, Pencil, Truck, X } from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import Reveal from "../components/Reveal";
import { PawIcon } from "../components/icons";
import { useSite } from "../lib/site";
import { adminApi, adminCode } from "../lib/api";
import { useToast } from "../lib/toast";
import { CONFIG } from "../lib/config";
import { estimateDeliveryDate, formatDateBR } from "../lib/format";

// Controle de vagas só aparece para a dona do site com ?adm=1 na URL.
function useOwnerMode() {
  if (typeof window === "undefined") return false;
  const param = CONFIG.slots.ownerQueryParam;
  return new URLSearchParams(window.location.search).get(param) === "1";
}

export default function SlotsSection() {
  const { t, slots } = useSite();
  const owner = useOwnerMode();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(slots));
  const [code, setCode] = useState(adminCode.get());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const estimate = formatDateBR(
    estimateDeliveryDate(CONFIG.delivery.calendarDays, CONFIG.delivery.businessDays),
  );
  const label = t(slots === 1 ? "slots.available.one" : "slots.available.label");

  const step = (delta: number) => {
    const current = Number.parseInt(value, 10);
    const next = (Number.isNaN(current) ? 0 : current) + delta;
    setValue(String(Math.min(CONFIG.slots.max, Math.max(CONFIG.slots.min, next))));
  };

  const save = async () => {
    const n = Number.parseInt(value, 10);
    if (Number.isNaN(n)) return;
    setSaving(true);
    setError(null);
    try {
      adminCode.set(code);
      await adminApi.saveSlots(n);
      await queryClient.invalidateQueries({ queryKey: ["site"] });
      setEditing(false);
      toast.success(t("slots.admin.saved"));
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(t(message === "invalid_code" ? "slots.admin.invalid" : "slots.admin.error"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="vagas" className="border-b-2 border-brand-charcoal bg-brand-cream">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-12">
        <SectionHeading
          eyebrow="Disponibilidade"
          title={t("slots.title")}
          subtitle={t("slots.subtitle")}
        />

        <div className="mx-auto mt-8 grid max-w-4xl gap-4 md:grid-cols-2">
          <Reveal>
            <div className="flex h-full flex-col rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-4">
                  <p className="font-display text-4xl font-extrabold text-brand-pink">{slots}</p>
                  <p className="text-sm font-semibold text-muted">{label}</p>
                </div>
                {owner && !editing && (
                  <button
                    type="button"
                    onClick={() => {
                      setValue(String(slots));
                      setError(null);
                      setEditing(true);
                    }}
                    aria-label={t("slots.edit")}
                    className="rounded-full border-2 border-brand-charcoal bg-brand-light-pink p-2 text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5 hover:shadow-comic"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
              </div>

              {owner && editing ? (
                <div className="mt-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => step(-1)}
                      aria-label="Diminuir vagas"
                      className="rounded-full border-2 border-brand-charcoal bg-white px-4 py-2 font-display text-lg font-bold text-brand-charcoal shadow-comic-sm transition-transform hover:scale-105"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      value={value}
                      min={CONFIG.slots.min}
                      max={CONFIG.slots.max}
                      onChange={(e) => setValue(e.target.value)}
                      className="w-full rounded-2xl border-2 border-brand-charcoal bg-brand-cream px-4 py-2 text-center font-display text-xl font-bold text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
                    />
                    <button
                      type="button"
                      onClick={() => step(1)}
                      aria-label="Aumentar vagas"
                      className="rounded-full border-2 border-brand-charcoal bg-white px-4 py-2 font-display text-lg font-bold text-brand-charcoal shadow-comic-sm transition-transform hover:scale-105"
                    >
                      +
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-charcoal/50" />
                    <input
                      type="password"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder={t("slots.admin.codePlaceholder")}
                      aria-label={t("slots.admin.code")}
                      className="h-12 w-full rounded-2xl border-2 border-brand-charcoal bg-brand-cream pl-11 pr-4 font-body text-base text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
                    />
                  </div>
                  <p className="text-xs text-muted">{t("slots.admin.hint")}</p>
                  {error && (
                    <p className="rounded-2xl border-2 border-brand-charcoal bg-brand-light-pink px-4 py-2 text-xs font-semibold text-brand-charcoal">
                      {error}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={save}
                      disabled={saving}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-teal px-4 py-2.5 font-display text-sm font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5 hover:shadow-comic"
                    >
                      <Check className="h-4 w-4" />
                      {t("slots.save")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      aria-label={t("slots.cancel")}
                      className="inline-flex items-center justify-center rounded-full border-2 border-brand-charcoal bg-white px-4 py-2.5 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5 hover:shadow-comic"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {Array.from({ length: Math.min(slots, CONFIG.slots.iconDisplayCap) }).map(
                    (_, index) => (
                      <PawIcon key={index} className="h-6 w-6 text-brand-charcoal" />
                    ),
                  )}
                  {slots > CONFIG.slots.iconDisplayCap && (
                    <span className="font-display text-sm font-bold text-brand-charcoal">
                      +{slots - CONFIG.slots.iconDisplayCap}
                    </span>
                  )}
                </div>
              )}

              <p className="mt-auto pt-4 text-xs text-muted">{t("slots.note")}</p>
            </div>
          </Reveal>

          <Reveal delay={100}>
            <div className="flex h-full flex-col rounded-3xl border-2 border-brand-charcoal bg-brand-purple p-5 text-white shadow-comic">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-white/20">
                  <Clock className="h-5 w-5" />
                </span>
                <p className="font-display text-lg font-extrabold">{t("slots.estimate.title")}</p>
              </div>
              <div className="mt-4 rounded-2xl border-2 border-white/70 bg-white px-5 py-3 text-center shadow-comic-sm">
                <p className="text-xs font-semibold text-brand-purple">
                  {t("slots.estimate.label")}
                </p>
                <p className="mt-0.5 font-display text-2xl font-extrabold tracking-wide text-brand-charcoal">
                  {estimate}
                </p>
              </div>
              <div className="mt-4 flex items-center gap-2 text-xs text-white/85">
                <Truck className="h-4 w-4 shrink-0" />
                <span>{t("slots.note")}</span>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
