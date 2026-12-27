import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ImagePlus, X } from "lucide-react";
import { adminApi, uploadPhoto } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { SaveButton, SmallButton } from "./ui";
import type { CatalogPhoto } from "../lib/types";

export default function PhotosTab({ code }: { code: string }) {
  const { t, catalog } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [list, setList] = useState<CatalogPhoto[]>(catalog);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => setList(catalog), [catalog]);

  const save = async (next: CatalogPhoto[]) => {
    setSaving(true);
    try {
      await adminApi.saveSetting("catalog", next);
      await queryClient.invalidateQueries({ queryKey: ["site"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    const added: CatalogPhoto[] = [];
    for (const file of Array.from(files)) {
      try {
        const uploaded = await uploadPhoto(file, "catalog");
        added.push({ url: uploaded.url });
      } catch {
        toast.error(t("quote.photos.errorGeneric"));
      }
    }
    if (added.length > 0) setList((current) => [...current, ...added]);
    setUploading(false);
  };

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    setList(next);
  };

  return (
    <div data-code={code}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{t("admin.photos.hint")}</p>
        <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-teal px-4 py-2 font-display text-sm font-bold text-white shadow-comic-sm">
          <ImagePlus className="h-4 w-4" />
          {uploading ? t("quote.photos.uploading") : t("admin.photos.add")}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {list.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{t("catalog.placeholderNote")}</p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {list.map((photo, index) => (
            <div
              key={`${photo.url}-${index}`}
              className="overflow-hidden rounded-2xl border-2 border-brand-charcoal bg-white shadow-comic-sm"
            >
              <img src={photo.url} alt="" className="aspect-square w-full object-cover" />
              <div className="flex items-center justify-between gap-1 p-2">
                <SmallButton onClick={() => move(index, -1)} ariaLabel={t("admin.photos.up")}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </SmallButton>
                <SmallButton onClick={() => move(index, 1)} ariaLabel={t("admin.photos.down")}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </SmallButton>
                <SmallButton
                  onClick={() => setList((current) => current.filter((_, i) => i !== index))}
                  ariaLabel={t("admin.photos.remove")}
                  tone="danger"
                >
                  <X className="h-3.5 w-3.5" />
                </SmallButton>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6">
        <SaveButton onClick={() => save(list)} saving={saving}>
          {t("admin.texts.save")}
        </SaveButton>
      </div>
    </div>
  );
}
