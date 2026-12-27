import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { adminApi, fetchSite } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { DEFAULT_TEXT } from "../lib/defaults";
import { AdminCard, AdminTextArea, SaveButton, SmallButton } from "./ui";

const editableKeys = Object.keys(DEFAULT_TEXT).filter(
  (key) => !key.startsWith("faq.") && !key.startsWith("how."),
);

function initialValues(overrides: Record<string, string>) {
  return Object.fromEntries(
    editableKeys.map((key) => [key, overrides[key] ?? DEFAULT_TEXT[key]]),
  ) as Record<string, string>;
}

export default function TextsTab({ code }: { code: string }) {
  const { t } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["site"], queryFn: fetchSite });
  const overrides = data?.text ?? {};

  const [values, setValues] = useState<Record<string, string>>(() => initialValues(overrides));
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => setValues(initialValues(overrides)), [data]);

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    const result: Record<string, string[]> = {};
    editableKeys
      .filter((key) => key.toLowerCase().includes(term))
      .forEach((key) => {
        const group = key.split(".")[0] || "outros";
        result[group] = result[group] ? [...result[group], key] : [key];
      });
    return result;
  }, [search]);

  const save = async () => {
    setSaving(true);
    try {
      const items = editableKeys
        .filter((key) => values[key] !== DEFAULT_TEXT[key])
        .map((key) => ({ key, value: values[key] }));
      const restored = editableKeys.filter(
        (key) => overrides[key] !== undefined && values[key] === DEFAULT_TEXT[key],
      );
      if (items.length > 0) await adminApi.saveContent(items);
      if (restored.length > 0) await adminApi.deleteContent(restored);
      await queryClient.invalidateQueries({ queryKey: ["site"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const reset = async (key: string) => {
    try {
      await adminApi.deleteContent([key]);
      await queryClient.invalidateQueries({ queryKey: ["site"] });
      setValues((current) => ({ ...current, [key]: DEFAULT_TEXT[key] }));
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    }
  };

  return (
    <div className="space-y-4" data-code={code}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{t("admin.texts.hint")}</p>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("admin.texts.search")}
          className="h-10 w-full max-w-xs rounded-xl border-2 border-brand-charcoal bg-white px-3 text-sm outline-none"
        />
      </div>

      {Object.entries(groups).map(([group, keys]) => (
        <AdminCard key={group} className="space-y-4">
          <h3 className="font-display text-base font-extrabold capitalize">{group}</h3>
          {keys.map((key) => {
            const changed = values[key] !== DEFAULT_TEXT[key];
            return (
              <div key={key}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-brand-charcoal/60">
                    {key}
                  </span>
                  {changed && (
                    <span className="inline-flex items-center gap-2">
                      <span className="rounded-full bg-brand-light-pink px-2 py-0.5 text-[10px] font-bold text-brand-pink">
                        alterado
                      </span>
                      <SmallButton onClick={() => reset(key)} ariaLabel={t("admin.texts.reset")}>
                        <RotateCcw className="h-3 w-3" />
                      </SmallButton>
                    </span>
                  )}
                </div>
                <AdminTextArea
                  rows={values[key].length > 90 ? 3 : 2}
                  value={values[key]}
                  onChange={(e) => setValues((current) => ({ ...current, [key]: e.target.value }))}
                />
              </div>
            );
          })}
        </AdminCard>
      ))}

      <div className="sticky bottom-4 flex justify-end">
        <SaveButton onClick={save} saving={saving}>
          {t("admin.texts.save")}
        </SaveButton>
      </div>
    </div>
  );
}
