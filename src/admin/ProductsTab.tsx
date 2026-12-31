import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { adminApi, uploadPhoto } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { DEFAULT_PRICING, PRODUCT_ORDER, type Pricing, type ProductSlug } from "../lib/config";
import { brl } from "../lib/format";
import {
  AdminCard,
  AdminInput,
  AdminLabel,
  AdminTextArea,
  SaveButton,
  SmallButton,
} from "./ui";
import type {
  ProductFormField,
  ProductFormFieldType,
  ProductFormSettings,
  ProductPageSettings,
  Upsell,
} from "../lib/types";

interface FormDraft {
  title: string;
  description: string;
  fields: ProductFormField[];
}

interface PageDraft {
  longDesc: string;
  includes: string[];
  measures: { height: string; weight: string };
  photos: string[];
  form: FormDraft;
  upsells: Upsell[];
}

type Pages = Record<ProductSlug, PageDraft>;

const FIELD_TYPES: { value: ProductFormFieldType; label: string }[] = [
  { value: "short", label: "Resposta curta" },
  { value: "paragraph", label: "Parágrafo" },
  { value: "choice", label: "Múltipla escolha" },
  { value: "checkboxes", label: "Caixas de seleção" },
  { value: "dropdown", label: "Lista suspensa" },
  { value: "date", label: "Data" },
  { value: "file", label: "Arquivo (imagens)" },
];

const TYPE_VALUES = FIELD_TYPES.map((item) => item.value);

const hasOptions = (type: ProductFormFieldType) =>
  type === "choice" || type === "checkboxes" || type === "dropdown";

function newField(): ProductFormField {
  return {
    id: `campo-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    label: "",
    type: "short",
    options: [],
    required: false,
  };
}

function normalizeField(raw: unknown): ProductFormField | null {
  if (!raw || typeof raw !== "object") return null;
  const field = raw as Partial<ProductFormField>;
  const type = TYPE_VALUES.includes(field.type as ProductFormFieldType)
    ? (field.type as ProductFormFieldType)
    : "short";
  return {
    id: typeof field.id === "string" && field.id ? field.id : newField().id,
    label: typeof field.label === "string" ? field.label : "",
    type,
    options: Array.isArray(field.options)
      ? field.options.filter((item): item is string => typeof item === "string")
      : [],
    required: field.required === true,
  };
}

function normalizeForm(raw: ProductFormSettings | undefined): FormDraft {
  return {
    title: raw?.title ?? "",
    description: raw?.description ?? "",
    fields: Array.isArray(raw?.fields)
      ? raw.fields.map(normalizeField).filter((field): field is ProductFormField => field !== null)
      : [],
  };
}

function newUpsellId() {
  return `upsell-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
}

function normalizeUpsells(raw: unknown, slug: ProductSlug): Upsell[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Partial<Upsell>;
    const product = PRODUCT_ORDER.find((candidate) => candidate === item.product);
    if (!product || product === slug) return [];
    const discount = Number(item.discountPercent);
    return [
      {
        id: typeof item.id === "string" && item.id ? item.id : newUpsellId(),
        product,
        discountPercent: Number.isFinite(discount) ? Math.min(100, Math.max(0, discount)) : 0,
      },
    ];
  });
}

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
          form: normalizeForm(page.form),
          upsells: normalizeUpsells(page.upsells, slug),
        },
      ];
    }),
  ) as Pages;
}

function MoneyInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label>
      <AdminLabel>{label}</AdminLabel>
      <AdminInput
        type="number"
        min={0}
        step="0.01"
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number.parseFloat(e.target.value) || 0)}
      />
    </label>
  );
}

export default function ProductsTab({ code }: { code: string }) {
  const { t, productPages, pricing } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [pages, setPages] = useState<Pages>(() => normalize(productPages));
  const [pricingState, setPricingState] = useState<Pricing>(pricing);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<ProductSlug | null>(null);

  useEffect(() => setPages(normalize(productPages)), [productPages]);
  useEffect(() => setPricingState(pricing), [pricing]);

  const setProductPrice = (slug: ProductSlug, price: number) =>
    setPricingState((current) => ({
      ...current,
      products: { ...current.products, [slug]: { ...current.products[slug], price } },
    }));

  const setOptionPrice = (key: string, price: number) =>
    setPricingState((current) => ({
      ...current,
      optionPrices: { ...current.optionPrices, [key]: price },
    }));

  const setDiscount = (index: number, value: number) =>
    setPricingState((current) => ({
      ...current,
      petDiscounts: current.petDiscounts.map((item, i) => (i === index ? value : item)),
    }));

  const update = (slug: ProductSlug, patch: Partial<Pages[ProductSlug]>) =>
    setPages((current) => ({ ...current, [slug]: { ...current[slug], ...patch } }));

  const updateForm = (slug: ProductSlug, patch: Partial<FormDraft>) =>
    setPages((current) => ({
      ...current,
      [slug]: { ...current[slug], form: { ...current[slug].form, ...patch } },
    }));

  const updateField = (
    slug: ProductSlug,
    fieldId: string,
    patch: Partial<ProductFormField>,
  ) =>
    setPages((current) => ({
      ...current,
      [slug]: {
        ...current[slug],
        form: {
          ...current[slug].form,
          fields: current[slug].form.fields.map((field) =>
            field.id === fieldId ? { ...field, ...patch } : field,
          ),
        },
      },
    }));

  const addField = (slug: ProductSlug) =>
    setPages((current) => ({
      ...current,
      [slug]: {
        ...current[slug],
        form: {
          ...current[slug].form,
          fields: [...current[slug].form.fields, newField()],
        },
      },
    }));

  const removeField = (slug: ProductSlug, fieldId: string) =>
    setPages((current) => ({
      ...current,
      [slug]: {
        ...current[slug],
        form: {
          ...current[slug].form,
          fields: current[slug].form.fields.filter((field) => field.id !== fieldId),
        },
      },
    }));

  const duplicateField = (slug: ProductSlug, fieldId: string) =>
    setPages((current) => {
      const fields = current[slug].form.fields;
      const index = fields.findIndex((field) => field.id === fieldId);
      if (index < 0) return current;
      const copy: ProductFormField = {
        ...fields[index],
        id: newField().id,
        options: [...(fields[index].options ?? [])],
      };
      const next = [...fields.slice(0, index + 1), copy, ...fields.slice(index + 1)];
      return { ...current, [slug]: { ...current[slug], form: { ...current[slug].form, fields: next } } };
    });

  const moveField = (slug: ProductSlug, fieldId: string, direction: -1 | 1) =>
    setPages((current) => {
      const fields = [...current[slug].form.fields];
      const index = fields.findIndex((field) => field.id === fieldId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= fields.length) return current;
      [fields[index], fields[target]] = [fields[target], fields[index]];
      return { ...current, [slug]: { ...current[slug], form: { ...current[slug].form, fields } } };
    });

  const updateUpsell = (slug: ProductSlug, upsellId: string, patch: Partial<Upsell>) =>
    update(slug, {
      upsells: pages[slug].upsells.map((item) =>
        item.id === upsellId ? { ...item, ...patch } : item,
      ),
    });

  const addUpsell = (slug: ProductSlug) => {
    const options = PRODUCT_ORDER.filter((candidate) => candidate !== slug);
    const used = new Set(pages[slug].upsells.map((item) => item.product));
    const product = options.find((candidate) => !used.has(candidate)) ?? options[0];
    if (!product) return;
    update(slug, {
      upsells: [
        ...pages[slug].upsells,
        { id: newUpsellId(), product, discountPercent: 10 },
      ],
    });
  };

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
      await adminApi.saveSetting("pricing", pricingState);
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
        const form = page.form;
        return (
          <AdminCard key={slug} className="space-y-4">
            <h3 className="font-display text-base font-extrabold">{t(`products.${slug}.name`)}</h3>

            <div className="max-w-[220px]">
              <MoneyInput
                label={t("admin.products.price")}
                value={pricingState.products[slug].price}
                onChange={(price) => setProductPrice(slug, price)}
              />
            </div>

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

            {/* Formulário personalizado deste produto */}
            <div className="rounded-2xl border-2 border-dashed border-brand-charcoal bg-brand-cream p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-brand-pink">
                Formulário personalizado
              </p>
              <p className="mt-1 text-xs text-muted">
                Crie as perguntas que o cliente responde ao pedido deste produto. Funciona como um
                formulário do Google: adicione perguntas, escolha o tipo e marque as obrigatórias.
              </p>

              <label className="mt-3 block">
                <AdminLabel>Título do formulário (opcional)</AdminLabel>
                <AdminInput
                  value={form.title}
                  placeholder={t(`products.${slug}.name`)}
                  onChange={(e) => updateForm(slug, { title: e.target.value })}
                />
              </label>

              <label className="mt-3 block">
                <AdminLabel>Descrição (opcional)</AdminLabel>
                <AdminTextArea
                  rows={2}
                  value={form.description}
                  placeholder="Ex.: Responda para personalizarmos seu pedido do jeitinho que você quer."
                  onChange={(e) => updateForm(slug, { description: e.target.value })}
                />
              </label>

              {form.fields.length === 0 && (
                <p className="mt-3 rounded-xl bg-white px-3 py-2 text-xs text-muted">
                  Nenhuma pergunta ainda. Clique em “+ adicionar pergunta” para começar.
                </p>
              )}

              <div className="mt-3 space-y-3">
                {form.fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="space-y-2 rounded-2xl border-2 border-brand-charcoal/40 bg-white p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold uppercase tracking-wide text-brand-charcoal/60">
                        Pergunta {index + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <SmallButton
                          ariaLabel="Mover para cima"
                          onClick={() => moveField(slug, field.id, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </SmallButton>
                        <SmallButton
                          ariaLabel="Mover para baixo"
                          onClick={() => moveField(slug, field.id, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </SmallButton>
                        <SmallButton
                          ariaLabel="Duplicar pergunta"
                          onClick={() => duplicateField(slug, field.id)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </SmallButton>
                        <SmallButton
                          ariaLabel="Excluir pergunta"
                          tone="danger"
                          onClick={() => removeField(slug, field.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </SmallButton>
                      </div>
                    </div>

                    <AdminInput
                      value={field.label}
                      placeholder="Pergunta (ex.: Qual o nome para gravar na peça?)"
                      onChange={(e) => updateField(slug, field.id, { label: e.target.value })}
                    />

                    <div className="flex flex-wrap items-end gap-3">
                      <div className="min-w-[220px] flex-1">
                        <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-brand-charcoal/60">
                          Tipo de resposta
                        </span>
                        <div
                          role="radiogroup"
                          aria-label="Tipo de resposta"
                          className="flex flex-wrap gap-1.5"
                        >
                          {FIELD_TYPES.map((item) => {
                            const active = field.type === item.value;
                            return (
                              <button
                                key={item.value}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => {
                                  if (active) return;
                                  updateField(slug, field.id, {
                                    type: item.value,
                                    options:
                                      hasOptions(item.value) && (field.options?.length ?? 0) === 0
                                        ? ["Opção 1"]
                                        : field.options ?? [],
                                  });
                                }}
                                className={`rounded-full border-2 border-brand-charcoal px-3 py-1.5 text-xs font-bold transition-colors ${
                                  active
                                    ? "bg-brand-pink text-white"
                                    : "bg-white text-brand-charcoal hover:bg-brand-light-pink"
                                }`}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <label className="flex h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-brand-charcoal">
                        <input
                          type="checkbox"
                          checked={field.required === true}
                          onChange={(e) =>
                            updateField(slug, field.id, { required: e.target.checked })
                          }
                          className="h-4 w-4 accent-brand-pink"
                        />
                        Obrigatória
                      </label>
                    </div>

                    {field.type === "file" && (
                      <p className="text-xs text-muted">
                        O cliente envia imagens (JPG, PNG, WEBP ou GIF) de até 10 MB cada, no máximo 10.
                      </p>
                    )}

                    {hasOptions(field.type) && (
                      <div>
                        <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-brand-charcoal/60">
                          Opções
                        </span>
                        <div className="space-y-2">
                          {(field.options ?? []).map((option, optionIndex) => (
                            <div key={optionIndex} className="flex items-center gap-2">
                              <AdminInput
                                value={option}
                                placeholder={`Opção ${optionIndex + 1}`}
                                onChange={(e) => {
                                  const options = [...(field.options ?? [])];
                                  options[optionIndex] = e.target.value;
                                  updateField(slug, field.id, { options });
                                }}
                              />
                              <SmallButton
                                ariaLabel="Remover opção"
                                onClick={() =>
                                  updateField(slug, field.id, {
                                    options: (field.options ?? []).filter(
                                      (_, i) => i !== optionIndex,
                                    ),
                                  })
                                }
                              >
                                <X className="h-3.5 w-3.5" />
                              </SmallButton>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateField(slug, field.id, {
                              options: [
                                ...(field.options ?? []),
                                `Opção ${(field.options?.length ?? 0) + 1}`,
                              ],
                            })
                          }
                          className="mt-2 text-xs font-bold text-brand-pink hover:underline"
                        >
                          + adicionar opção
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => addField(slug)}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-2.5 font-display text-sm font-bold text-brand-charcoal transition-colors hover:bg-brand-light-pink"
              >
                <Plus className="h-4 w-4" />
                Adicionar pergunta
              </button>
            </div>

            {/* Upsells: recomendações que aparecem no carrinho */}
            <div className="rounded-2xl border-2 border-dashed border-brand-charcoal bg-brand-cream p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-brand-pink">
                Upsells (recomendações)
              </p>
              <p className="mt-1 text-xs text-muted">
                Estes produtos aparecem no carrinho com desconto quando este produto é o mais caro
                do carrinho. Se o cliente remover este produto, o upsell volta ao preço normal.
              </p>

              {page.upsells.length === 0 && (
                <p className="mt-3 rounded-xl bg-white px-3 py-2 text-xs text-muted">
                  Nenhum upsell ainda. Clique em “+ adicionar upsell” para começar.
                </p>
              )}

              <div className="mt-3 space-y-2">
                {page.upsells.map((upsell) => (
                  <div
                    key={upsell.id}
                    className="grid gap-2 rounded-2xl border-2 border-brand-charcoal/40 bg-white p-3 sm:grid-cols-[1fr_140px_auto] sm:items-end"
                  >
                    <label>
                      <AdminLabel>Produto de upsell</AdminLabel>
                      <select
                        value={upsell.product}
                        onChange={(e) =>
                          updateUpsell(slug, upsell.id, {
                            product: e.target.value as ProductSlug,
                          })
                        }
                        className="h-11 w-full rounded-xl border-2 border-brand-charcoal bg-brand-cream px-3 text-sm text-brand-charcoal outline-none"
                      >
                        {PRODUCT_ORDER.filter((candidate) => candidate !== slug).map(
                          (candidate) => (
                            <option key={candidate} value={candidate}>
                              {t(`products.${candidate}.name`)}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    <label>
                      <AdminLabel>Desconto (%)</AdminLabel>
                      <AdminInput
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={String(upsell.discountPercent)}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          updateUpsell(slug, upsell.id, {
                            discountPercent: Number.isFinite(value)
                              ? Math.min(100, Math.max(0, value))
                              : 0,
                          });
                        }}
                      />
                    </label>
                    <SmallButton
                      ariaLabel="Remover upsell"
                      tone="danger"
                      onClick={() =>
                        update(slug, {
                          upsells: page.upsells.filter((item) => item.id !== upsell.id),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </SmallButton>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => addUpsell(slug)}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-2.5 font-display text-sm font-bold text-brand-charcoal transition-colors hover:bg-brand-light-pink"
              >
                <Plus className="h-4 w-4" />
                Adicionar upsell
              </button>
            </div>
          </AdminCard>
        );
      })}

      <AdminCard className="space-y-5">
        <h3 className="font-display text-base font-extrabold">
          {t("admin.products.pricingExtra")}
        </h3>

        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand-pink">
            {t("admin.prices.options")}
          </p>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            {Object.keys(DEFAULT_PRICING.optionPrices).map((key) => (
              <MoneyInput
                key={key}
                label={t(`quote.option.${key}`)}
                value={pricingState.optionPrices[key] ?? 0}
                onChange={(price) => setOptionPrice(key, price)}
              />
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand-pink">
            {t("admin.prices.discounts")}
          </p>
          <p className="mt-1 text-xs text-muted">
            Desconto aplicado no valor de cada pet conforme a quantidade no carrinho.
          </p>
          <div className="mt-2 grid gap-3 sm:grid-cols-4">
            {pricingState.petDiscounts.map((value, index) => (
              <MoneyInput
                key={index}
                label={t("admin.prices.discountItem", { count: index + 1 })}
                value={value}
                onChange={(next) => setDiscount(index, next)}
              />
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand-pink">
            {t("admin.prices.shipping")}
          </p>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            <MoneyInput
              label={t("admin.prices.min")}
              value={pricingState.shipping.min}
              onChange={(min) =>
                setPricingState((c) => ({ ...c, shipping: { ...c.shipping, min } }))
              }
            />
            <MoneyInput
              label={t("admin.prices.max")}
              value={pricingState.shipping.max}
              onChange={(max) =>
                setPricingState((c) => ({ ...c, shipping: { ...c.shipping, max } }))
              }
            />
            <MoneyInput
              label={t("admin.prices.freeFrom")}
              value={pricingState.shipping.freeFrom}
              onChange={(freeFrom) =>
                setPricingState((c) => ({ ...c, shipping: { ...c.shipping, freeFrom } }))
              }
            />
          </div>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand-pink">
            {t("admin.prices.installments")}
          </p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label>
              <AdminLabel>{t("admin.prices.installmentsCount")}</AdminLabel>
              <AdminInput
                type="number"
                min={1}
                step="1"
                value={pricingState.installments.count}
                onChange={(e) =>
                  setPricingState((c) => ({
                    ...c,
                    installments: {
                      ...c.installments,
                      count: Number.parseInt(e.target.value, 10) || 1,
                    },
                  }))
                }
              />
            </label>
            <label>
              <AdminLabel>{t("admin.prices.installmentsMultiplier")}</AdminLabel>
              <AdminInput
                type="number"
                min={1}
                step="0.01"
                value={pricingState.installments.multiplier}
                onChange={(e) =>
                  setPricingState((c) => ({
                    ...c,
                    installments: {
                      ...c.installments,
                      multiplier: Number.parseFloat(e.target.value) || 1,
                    },
                  }))
                }
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted">
            Exemplo: {brl(pricingState.products.miniatura.price)} em{" "}
            {pricingState.installments.count}x de{" "}
            {brl(
              (pricingState.products.miniatura.price * pricingState.installments.multiplier) /
                pricingState.installments.count,
            )}
            .
          </p>
        </div>
      </AdminCard>

      <div className="flex justify-end">
        <SaveButton onClick={save} saving={saving}>
          {t("admin.texts.save")}
        </SaveButton>
      </div>
    </div>
  );
}
