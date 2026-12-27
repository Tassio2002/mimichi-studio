import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, X } from "lucide-react";
import { adminApi, uploadPhoto } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { PRODUCT_ORDER, type ProductSlug } from "../lib/config";
import { AdminCard, AdminInput, AdminLabel, AdminTextArea, SaveButton } from "./ui";
import type { ProductPageSettings } from "../lib/types";

type Pages = Record<ProductSlug, Required<Pick<ProductPageSettings, "longDesc" | "includes" | "photos">> & { measures: { height: string; weight: string } }>;

function normalize(source: Record<string, ProductPageSettings>): Pages {
  return Object.fromEntries(
    PRODUCT_ORDER.map((slug) => {
      const page = source[slug] ?? {};
      const includes =
        Array.isArray(page.includes) && page.includes.length > 0 ? page.includes : ["", "", ""];
      return [
        slug,
        {
          longDesc: page.longDesc ?? "",
          includes: [...includes, "", "", ""].slice(0, Math.max(3, includes.length)),
          measures: { height: page.measures?.height ?? "", weight: page.measures?.weight ?? "" },
          photos: Array.isArray(page.photos) ? page.photos.filter(Boolean) : [],
        },
      ];
    }),
  ) as Pages;
}

export default function ProductsTab({ code }: { code: string }) {
  const { t, productPages } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [pages, setPages] = useState<Pages>(() => normalize(productPages));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<ProductSlug | null>(null);

  useEffect(() => setPages(normalize(productPages)), [productPages]);

  const update = (slug: ProductSlug, patch: Partial<Pages[ProductSlug]>) =>
    setPages((current) => ({ ...current, [slug]: { ...current[slug], ...patch } }));

  const upload = async (slug: ProductSlug, files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(slug);
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      try {
        const uploaded = await uploadPhoto(file, "products");
        urls.push(uploaded.url);
      } catch {
        toast.error(t("quote.photos.errorGeneric"));
      }
    }
    if (urls.length > 0) {
      setPages((current) => ({
        ...current,
        [slug]: { ...current[slug], photos: [...current[slug].photos, ...urls] },
      }));
    }
    setUploading(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.saveSetting("product_pages", pages);
      await queryClient.invalidateQueries({ queryKey: ["site"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5" data-code={code}>
      {PRODUCT_ORDER.map((slug) => {
        const page = pages[slug];
        return (
          <AdminCard key={slug} className="space-y-4">
            <h3 className="font-display text-base font-extrabold">{t(`products.${slug}.name`)}</h3>

            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-brand-pink">
                {t("admin.products.photos")}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {page.photos.map((url) => (
                  <div key={url} className="relative">
                    <img
                      src={url}
                      alt=""
                      className="h-16 w-16 rounded-xl border-2 border-brand-charcoal object-cover"
                    />
                    <button
                      type="button"
                      aria-label={t("admin.photos.remove")}
                      onClick={() =>
                        update(slug, { photos: page.photos.filter((item) => item !== url) })
                      }
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-brand-charcoal bg-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand-charcoal bg-white hover:bg-brand-light-pink">
                  <ImagePlus className="h-5 w-5" />
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      upload(slug, e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              <p className="mt-1 text-xs text-muted">
                {uploading === slug ? t("quote.photos.uploading") : t("admin.products.photosHint")}
              </p>
            </div>

            <label className="block">
              <AdminLabel>{t("admin.products.longDesc")}</AdminLabel>
              <AdminTextArea
                rows={3}
                value={page.longDesc}
                onChange={(e) => update(slug, { longDesc: e.target.value })}
                placeholder={t(`products.${slug}.longDesc`)}
              />
            </label>

            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-brand-pink">
                {t("admin.products.includes")}
              </p>
              <div className="mt-2 space-y-2">
                {page.includes.map((item, index) => (
                  <AdminInput
                    key={index}
                    value={item}
                    placeholder={t(`products.${slug}.include${Math.min(index + 1, 3)}`)}
                    onChange={(e) => {
                      const next = [...page.includes];
                      next[index] = e.target.value;
                      update(slug, { includes: next });
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => update(slug, { includes: [...page.includes, ""] })}
                className="mt-2 text-xs font-bold text-brand-pink hover:underline"
              >
                + adicionar item
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <AdminLabel>{t("admin.products.measureHeight")}</AdminLabel>
                <AdminInput
                  value={page.measures.height}
                  placeholder={t(`products.${slug}.measure.height`)}
                  onChange={(e) =>
                    update(slug, { measures: { ...page.measures, height: e.target.value } })
                  }
                />
              </label>
              <label>
                <AdminLabel>{t("admin.products.measureWeight")}</AdminLabel>
                <AdminInput
                  value={page.measures.weight}
                  placeholder={t(`products.${slug}.measure.weight`)}
                  onChange={(e) =>
                    update(slug, { measures: { ...page.measures, weight: e.target.value } })
                  }
                />
              </label>
            </div>
          </AdminCard>
        );
      })}

      <div className="flex justify-end">
        <SaveButton onClick={save} saving={saving}>
          {t("admin.texts.save")}
        </SaveButton>
      </div>
    </div>
  );
}
