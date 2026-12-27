import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { adminApi } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { CONFIG } from "../lib/config";
import { AdminCard, AdminInput, AdminLabel, SaveButton } from "./ui";

export default function SlotsTab({ code }: { code: string }) {
  const { t, slots } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [value, setValue] = useState(String(slots));
  const [saving, setSaving] = useState(false);

  useEffect(() => setValue(String(slots)), [slots]);

  const save = async () => {
    const parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.min(CONFIG.slots.max, Math.max(CONFIG.slots.min, parsed));
    setSaving(true);
    try {
      await adminApi.saveSlots(clamped);
      await queryClient.invalidateQueries({ queryKey: ["site"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminCard className="max-w-md space-y-4" data-code={code}>
      <div>
        <AdminLabel>{t("admin.slots.label")}</AdminLabel>
        <AdminInput
          type="number"
          min={CONFIG.slots.min}
          max={CONFIG.slots.max}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
      <p className="text-xs text-muted">
        Com 0 vagas, o site troca o orçamento pela lista de espera automaticamente.
      </p>
      <SaveButton onClick={save} saving={saving} tone="teal">
        {t("admin.slots.save")}
      </SaveButton>
    </AdminCard>
  );
}
