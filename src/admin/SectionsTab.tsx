import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { adminApi } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { AdminCard, AdminInput, AdminLabel, AdminTextArea, SaveButton, SmallButton } from "./ui";
import type { FaqItem, HowToStep } from "../lib/types";

export default function SectionsTab({ code }: { code: string }) {
  const { t, faq, howto } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [faqList, setFaqList] = useState<FaqItem[]>(faq);
  const [howList, setHowList] = useState<HowToStep[]>(howto);
  const [saving, setSaving] = useState<"faq" | "howto" | null>(null);

  useEffect(() => setFaqList(faq), [faq]);
  useEffect(() => setHowList(howto), [howto]);

  const save = async (key: "faq" | "howto", value: unknown) => {
    setSaving(key);
    try {
      await adminApi.saveSetting(key, value);
      await queryClient.invalidateQueries({ queryKey: ["site"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-6" data-code={code}>
      <AdminCard className="space-y-4">
        <h3 className="font-display text-base font-extrabold">{t("admin.sections.faq")}</h3>
        {faqList.map((item, index) => (
          <div key={index} className="space-y-2 rounded-2xl border-2 border-brand-charcoal/30 bg-brand-cream p-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-bold text-brand-charcoal/60">
                #{index + 1}
              </span>
              <SmallButton
                onClick={() => setFaqList((list) => list.filter((_, i) => i !== index))}
                ariaLabel={t("admin.sections.remove")}
                tone="danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </SmallButton>
            </div>
            <label className="block">
              <AdminLabel>{t("admin.sections.faq.question")}</AdminLabel>
              <AdminInput
                value={item.title}
                onChange={(e) =>
                  setFaqList((list) =>
                    list.map((row, i) => (i === index ? { ...row, title: e.target.value } : row)),
                  )
                }
              />
            </label>
            <label className="block">
              <AdminLabel>{t("admin.sections.faq.answer")}</AdminLabel>
              <AdminTextArea
                rows={3}
                value={item.answer}
                onChange={(e) =>
                  setFaqList((list) =>
                    list.map((row, i) => (i === index ? { ...row, answer: e.target.value } : row)),
                  )
                }
              />
            </label>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFaqList((list) => [...list, { title: "", answer: "" }])}
            className="inline-flex items-center gap-2 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-2.5 font-display text-sm font-bold hover:bg-brand-light-pink"
          >
            + {t("admin.sections.faq.add")}
          </button>
          <SaveButton onClick={() => save("faq", faqList)} saving={saving === "faq"}>
            {t("admin.texts.save")}
          </SaveButton>
        </div>
      </AdminCard>

      <AdminCard className="space-y-4">
        <h3 className="font-display text-base font-extrabold">{t("admin.sections.howto")}</h3>
        {howList.map((step, index) => (
          <div key={index} className="space-y-2 rounded-2xl border-2 border-brand-charcoal/30 bg-brand-cream p-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-bold text-brand-charcoal/60">
                Passo {index + 1}
              </span>
              <SmallButton
                onClick={() => setHowList((list) => list.filter((_, i) => i !== index))}
                ariaLabel={t("admin.sections.remove")}
                tone="danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </SmallButton>
            </div>
            <label className="block">
              <AdminLabel>{t("admin.sections.stepTitle")}</AdminLabel>
              <AdminInput
                value={step.title}
                onChange={(e) =>
                  setHowList((list) =>
                    list.map((row, i) => (i === index ? { ...row, title: e.target.value } : row)),
                  )
                }
              />
            </label>
            <label className="block">
              <AdminLabel>{t("admin.sections.stepDesc")}</AdminLabel>
              <AdminTextArea
                rows={2}
                value={step.desc}
                onChange={(e) =>
                  setHowList((list) =>
                    list.map((row, i) => (i === index ? { ...row, desc: e.target.value } : row)),
                  )
                }
              />
            </label>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setHowList((list) => [...list, { title: "", desc: "" }])}
            className="inline-flex items-center gap-2 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-2.5 font-display text-sm font-bold hover:bg-brand-light-pink"
          >
            + {t("admin.sections.howto.add")}
          </button>
          <SaveButton onClick={() => save("howto", howList)} saving={saving === "howto"}>
            {t("admin.texts.save")}
          </SaveButton>
        </div>
      </AdminCard>
    </div>
  );
}
