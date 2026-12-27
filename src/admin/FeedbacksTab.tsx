import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { adminApi } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { AdminCard, AdminInput, AdminLabel, AdminTextArea, SaveButton, SmallButton } from "./ui";
import type { Testimonial } from "../lib/types";

export default function FeedbacksTab({ code }: { code: string }) {
  const { t, testimonials } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [list, setList] = useState<Testimonial[]>(testimonials);
  const [saving, setSaving] = useState(false);

  useEffect(() => setList(testimonials), [testimonials]);

  const update = (index: number, patch: Partial<Testimonial>) =>
    setList((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.saveSetting("testimonials", list);
      await queryClient.invalidateQueries({ queryKey: ["site"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4" data-code={code}>
      {list.map((item, index) => (
        <AdminCard key={index} className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-display text-sm font-extrabold">Feedback {index + 1}</p>
            <SmallButton
              onClick={() => setList((current) => current.filter((_, i) => i !== index))}
              ariaLabel={t("admin.feedbacks.remove")}
              tone="danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </SmallButton>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <AdminLabel>{t("admin.feedbacks.name")}</AdminLabel>
              <AdminInput value={item.name} onChange={(e) => update(index, { name: e.target.value })} />
            </label>
            <label>
              <AdminLabel>{t("admin.feedbacks.pet")}</AdminLabel>
              <AdminInput value={item.pet} onChange={(e) => update(index, { pet: e.target.value })} />
            </label>
          </div>
          <label className="block">
            <AdminLabel>{t("admin.feedbacks.text")}</AdminLabel>
            <AdminTextArea
              rows={3}
              value={item.text}
              onChange={(e) => update(index, { text: e.target.value })}
            />
          </label>
        </AdminCard>
      ))}

      <button
        type="button"
        onClick={() => setList((current) => [...current, { name: "", pet: "", text: "" }])}
        className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-3 font-display text-sm font-bold hover:bg-brand-light-pink"
      >
        + {t("admin.feedbacks.add")}
      </button>
      <div className="flex justify-end">
        <SaveButton onClick={save} saving={saving}>
          {t("admin.texts.save")}
        </SaveButton>
      </div>
    </div>
  );
}
