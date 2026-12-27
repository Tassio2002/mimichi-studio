import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { AdminCard, AdminInput, AdminLabel, SaveButton } from "./ui";
import type { WaitlistLead } from "../lib/types";

function WaitlistCard({ lead }: { lead: WaitlistLead }) {
  const { t } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(lead.status ?? "");
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.updateWaitlist(lead.id, { status: status || null, notes: notes || null });
      await queryClient.invalidateQueries({ queryKey: ["admin-waitlist"] });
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
      await adminApi.deleteWaitlist(lead.id);
      await queryClient.invalidateQueries({ queryKey: ["admin-waitlist"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    }
  };

  return (
    <AdminCard className="space-y-4">
      <div>
        <p className="font-display text-base font-extrabold">#{lead.id}</p>
        <p className="text-xs text-muted">
          {new Date(lead.created_at).toLocaleString("pt-BR")}
        </p>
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
            {t("admin.orders.pets")}
          </p>
          <ul className="mt-1 space-y-1">
            {(lead.pets ?? []).map((pet, index) => (
              <li key={index}>
                {t(`quote.petType.${pet.type}`)} · {pet.name}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-brand-pink">
          {t("admin.orders.message")}
        </p>
        <pre className="mt-1 whitespace-pre-wrap rounded-2xl bg-brand-cream p-3 font-body text-xs leading-relaxed">
          {lead.whatsapp_message}
        </pre>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <AdminLabel>{t("admin.orders.notes")}</AdminLabel>
          <AdminInput
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("admin.orders.notesPlaceholder")}
          />
        </label>
        <label>
          <AdminLabel>{t("admin.orders.status")}</AdminLabel>
          <AdminInput value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Ex.: pago" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SaveButton onClick={save} saving={saving}>
          {t("admin.orders.saveStatus")}
        </SaveButton>
        <button
          type="button"
          onClick={remove}
          className="rounded-full border-2 border-brand-charcoal bg-white px-4 py-2 font-display text-xs font-bold hover:bg-brand-light-pink"
        >
          {t("admin.orders.delete")}
        </button>
      </div>
    </AdminCard>
  );
}

export default function WaitlistTab({ code }: { code: string }) {
  const { t } = useSite();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-waitlist", code],
    queryFn: () => adminApi.getWaitlist(),
  });

  if (isLoading) return <p className="text-sm text-muted">Carregando...</p>;
  if (error) return <p className="text-sm text-brand-pink">{t("admin.loadError")}</p>;
  if (!data || data.length === 0) {
    return (
      <AdminCard>
        <p className="text-sm text-muted">{t("admin.waitlist.empty")}</p>
      </AdminCard>
    );
  }
  return (
    <div className="space-y-4">
      {data.map((lead) => (
        <WaitlistCard key={lead.id} lead={lead} />
      ))}
    </div>
  );
}
