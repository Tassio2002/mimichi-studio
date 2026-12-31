import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  ImagePlus,
  Plus,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import Reveal from "../components/Reveal";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { uploadPhoto } from "../lib/api";
import { useCart } from "../lib/cart";
import { CONFIG, DEFAULT_PET_TYPE, DEFAULT_QUOTE_PRODUCT, PRODUCT_ORDER, type ProductSlug } from "../lib/config";
import { brl } from "../lib/format";
import { cartSummary, unitPriceOf } from "../lib/pricing";
import type { ItemAnswer, PetType, QuotePet } from "../lib/types";

const OPTION_KEYS = ["base", "ring", "nameOnBase", "wings", "outfit", "extraAccessory"];
const EMPTY_OPTIONS: Record<string, boolean> = Object.fromEntries(
  OPTION_KEYS.map((key) => [key, false]),
);

const makePet = (id: number, product: ProductSlug): QuotePet => ({
  id,
  product,
  type: DEFAULT_PET_TYPE as PetType,
  name: "",
  options: { ...EMPTY_OPTIONS },
  answers: {},
  photos: [],
  uploading: false,
});

const isBinaryOption = (key: string) => key === "ring" || key === "wings";

export default function QuoteSection({
  initialProduct = DEFAULT_QUOTE_PRODUCT,
}: {
  initialProduct?: ProductSlug;
}) {
  const { t, pricing, productPages } = useSite();
  const toast = useToast();
  const navigate = useNavigate();
  const { addItems } = useCart();

  const [pets, setPets] = useState<QuotePet[]>(() => [makePet(1, initialProduct)]);
  const nextId = useRef(2);
  const [error, setError] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  const count = pets.length;
  const uploading = pets.some((pet) => pet.uploading) || uploadingField !== null;

  const optionsOf = (slug: ProductSlug) => pricing.products[slug]?.options ?? [];

  const unitPrice = (pet: QuotePet) => unitPriceOf(pet.product, pet.options, pricing);

  const summary = cartSummary(pets, pricing);
  const discount = summary.discount;
  const total = summary.itemsTotal;
  const average = count > 0 ? total / count : 0;
  const installmentTotal = total * pricing.installments.multiplier;
  const installmentEach = installmentTotal / pricing.installments.count;

  const updatePet = (id: number, patch: Partial<QuotePet>) =>
    setPets((list) => list.map((pet) => (pet.id === id ? { ...pet, ...patch } : pet)));

  const changeProduct = (id: number, slug: ProductSlug) => {
    const allowed = optionsOf(slug);
    setPets((list) =>
      list.map((pet) => {
        if (pet.id !== id) return pet;
        const options = Object.fromEntries(
          Object.keys(pet.options).map((key) => [key, allowed.includes(key) ? pet.options[key] : false]),
        );
        return { ...pet, product: slug, options, answers: {} };
      }),
    );
  };

  const formOf = (slug: ProductSlug) => productPages[slug]?.form;

  const formFieldsOf = (slug: ProductSlug) =>
    (formOf(slug)?.fields ?? []).filter((field) => field.label.trim());

  const answerValue = (pet: QuotePet, fieldId: string) => {
    const raw = pet.answers[fieldId];
    if (Array.isArray(raw)) return raw.filter(Boolean).join(", ");
    return typeof raw === "string" ? raw.trim() : "";
  };

  const updateAnswer = (petId: number, fieldId: string, value: string | string[]) =>
    setPets((list) =>
      list.map((pet) =>
        pet.id === petId ? { ...pet, answers: { ...pet.answers, [fieldId]: value } } : pet,
      ),
    );

  const answersOf = (pet: QuotePet): ItemAnswer[] =>
    formFieldsOf(pet.product)
      .map((field) => ({ label: field.label.trim(), value: answerValue(pet, field.id) }))
      .filter((answer) => answer.label && answer.value);

  const hasMissingAnswer = () =>
    pets.some((pet) =>
      formFieldsOf(pet.product).some(
        (field) => field.required && !answerValue(pet, field.id),
      ),
    );

  const productByPet = (id: number) => {
    const pet = pets.find((item) => item.id === id);
    return pet ? pricing.products[pet.product] : undefined;
  };

  const toggleOption = (id: number, key: string) => {
    const product = productByPet(id);
    setPets((list) =>
      list.map((pet) => {
        if (pet.id !== id) return pet;
        if (product?.singleChoice) {
          const fresh: Record<string, boolean> = { ...EMPTY_OPTIONS };
          fresh[key] = !pet.options[key];
          return { ...pet, options: fresh };
        }
        const options = { ...pet.options, [key]: !pet.options[key] };
        if (key === "nameOnBase" && options.nameOnBase) options.base = true;
        if (key === "base" && !options.base) options.nameOnBase = false;
        return { ...pet, options };
      }),
    );
  };

  const addPet = () =>
    setPets((list) => [...list, makePet(nextId.current++, initialProduct)]);

  const removePet = (id: number) =>
    setPets((list) => list.filter((pet) => pet.id !== id));

  const onFiles = async (petId: number, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const pet = pets.find((item) => item.id === petId);
    if (!pet) return;
    const room = CONFIG.maxPhotosPerPet - pet.photos.length;
    if (room <= 0) return;
    const selected = Array.from(files).slice(0, room);
    updatePet(petId, { uploading: true });
    for (const file of selected) {
      try {
        const uploaded = await uploadPhoto(file, "leads");
        setPets((list) =>
          list.map((item) =>
            item.id === petId ? { ...item, photos: [...item.photos, uploaded] } : item,
          ),
        );
      } catch (e) {
        const code = e instanceof Error ? e.message : "";
        toast.error(
          t(
            code === "size"
              ? "quote.photos.errorSize"
              : code === "type"
                ? "quote.photos.errorType"
                : "quote.photos.errorGeneric",
          ),
        );
      }
    }
    updatePet(petId, { uploading: false });
  };

  const onAnswerFiles = async (petId: number, fieldId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const pet = pets.find((item) => item.id === petId);
    if (!pet) return;
    const existing = Array.isArray(pet.answers[fieldId]) ? (pet.answers[fieldId] as string[]) : [];
    const room = CONFIG.maxPhotosPerPet - existing.length;
    if (room <= 0) return;
    const selected = Array.from(files).slice(0, room);
    const key = `${petId}:${fieldId}`;
    setUploadingField(key);
    for (const file of selected) {
      try {
        const uploaded = await uploadPhoto(file, "leads");
        setPets((list) =>
          list.map((item) => {
            if (item.id !== petId) return item;
            const current = Array.isArray(item.answers[fieldId])
              ? (item.answers[fieldId] as string[])
              : [];
            return {
              ...item,
              answers: { ...item.answers, [fieldId]: [...current, uploaded.url] },
            };
          }),
        );
      } catch (e) {
        const code = e instanceof Error ? e.message : "";
        toast.error(
          t(
            code === "size"
              ? "quote.photos.errorSize"
              : code === "type"
                ? "quote.photos.errorType"
                : "quote.photos.errorGeneric",
          ),
        );
      }
    }
    setUploadingField((current) => (current === key ? null : current));
  };

  const optionValueLabel = (pet: QuotePet, key: string) =>
    isBinaryOption(key)
      ? pet.options[key]
        ? t("quote.option.with")
        : t("quote.option.without")
      : pet.options[key]
        ? t("quote.option.yes")
        : t("quote.option.no");

  const optionsSummary = (pet: QuotePet) =>
    optionsOf(pet.product)
      .filter((key) => pet.options[key])
      .map((key) => `${t(`quote.option.${key}`)}: ${optionValueLabel(pet, key)}`)
      .join(", ");

  const addToCart = () => {
    if (pets.some((pet) => !pet.name.trim())) {
      setError(t("quote.required.petName"));
      return;
    }
    if (hasMissingAnswer()) {
      setError(t("products.detail.formRequired"));
      return;
    }
    setError(null);
    addItems(
      pets.map((pet) => ({
        product: pet.product,
        type: pet.type,
        name: pet.name.trim(),
        options: { ...pet.options },
        photos: pet.photos.map((photo) => photo.url),
        answers: answersOf(pet),
      })),
    );
    toast.success(t("cart.added"));
    navigate("/carrinho");
  };

  return (
    <section id="orcamento" className="scroll-mt-16 border-t-2 border-brand-charcoal bg-white/60">
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 md:py-16">
        <SectionHeading
          eyebrow={t("quote.title")}
          title={t("products.detail.quote")}
          subtitle={t("cart.subtitle")}
        />

        {/* Valor dos itens (fica fixo no topo ao rolar a página) */}
        <div className="sticky top-16 z-30 mt-8 rounded-2xl border-2 border-brand-charcoal bg-brand-purple px-4 py-3 text-white shadow-comic">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-display text-[11px] font-bold uppercase tracking-wide text-white/80">
                {t("quote.estimate.label")}
              </p>
              <p className="font-display text-xl font-extrabold leading-tight">
                {brl(total)} {t("quote.estimate.cash")}
              </p>
              <p className="text-[11px] font-bold text-white/90">
                {t("quote.estimate.installments", {
                  total: brl(installmentTotal),
                  count: String(pricing.installments.count),
                  each: brl(installmentEach),
                })}
              </p>
            </div>
            <div className="text-right text-[11px] leading-tight text-white/85">
              <p>
                {count === 1
                  ? t("quote.estimate.itemsOne")
                  : t("quote.estimate.items", { count: String(count) })}
              </p>
              {count > 0 && <p>{t("quote.estimate.perItem", { value: brl(average) })}</p>}
              {discount > 0 && (
                <p className="font-semibold text-white">
                  {t("quote.estimate.discount", { value: brl(discount) })}
                </p>
              )}
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-tight text-white/70">{t("quote.estimate.note")}</p>
        </div>

        <Reveal className="mt-4 space-y-4" delay={80}>
          {/* Monte seu pedido */}
          <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
            <p className="mb-4 flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
              <ShoppingCart className="h-4 w-4" />
              {t("quote.step.cart")}
            </p>

            <div className="space-y-4">
              {pets.map((pet, index) => {
                const product = pricing.products[pet.product];
                const allowed = optionsOf(pet.product);
                const single = product?.singleChoice === true;
                const form = formOf(pet.product);
                const formFields = formFieldsOf(pet.product);
                return (
                  <div
                    key={pet.id}
                    className="rounded-2xl border-2 border-brand-charcoal/40 bg-brand-cream p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-display text-xs font-bold uppercase tracking-wide text-brand-charcoal/60">
                        {t("quote.item.label", { index: String(index + 1) })}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full border-2 border-brand-charcoal bg-white px-3 py-0.5 font-display text-xs font-extrabold text-brand-charcoal shadow-comic-sm">
                          {t("quote.item.subtotal", { value: brl(unitPrice(pet)) })}
                        </span>
                        {pets.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removePet(pet.id)}
                            aria-label={t("quote.item.remove")}
                            className="rounded-full border-2 border-brand-charcoal bg-white p-1.5 text-brand-charcoal shadow-comic-sm transition-transform hover:scale-105"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {PRODUCT_ORDER.map((slug) => {
                        const selected = pet.product === slug;
                        return (
                          <button
                            key={slug}
                            type="button"
                            onClick={() => changeProduct(pet.id, slug)}
                            aria-pressed={selected}
                            className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-brand-charcoal px-3 py-3 text-center transition-all ${
                              selected
                                ? "bg-brand-pink text-white shadow-comic-sm"
                                : "bg-white text-brand-charcoal hover:bg-brand-light-pink"
                            }`}
                          >
                            <span className="font-display text-sm font-bold leading-tight">
                              {t(`products.${slug}.name`)}
                            </span>
                            <span
                              className={`font-display text-sm font-extrabold ${
                                selected ? "text-white/90" : "text-brand-teal"
                              }`}
                            >
                              {brl(pricing.products[slug].price)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold text-brand-charcoal/70">
                          {t("quote.item.type")}
                        </span>
                        <select
                          value={pet.type}
                          onChange={(e) => updatePet(pet.id, { type: e.target.value as PetType })}
                          className="h-11 w-full rounded-2xl border-2 border-brand-charcoal bg-white px-3 font-body text-sm text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
                        >
                          {CONFIG.petTypes.map((type) => (
                            <option key={type} value={type}>
                              {t(`quote.petType.${type}`)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold text-brand-charcoal/70">
                          {t("quote.item.name")}
                        </span>
                        <input
                          type="text"
                          value={pet.name}
                          onChange={(e) => updatePet(pet.id, { name: e.target.value })}
                          placeholder={t("quote.item.name.placeholder")}
                          className="h-11 w-full rounded-2xl border-2 border-brand-charcoal bg-white px-3 font-body text-sm text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
                        />
                      </label>
                    </div>

                    {allowed.length > 0 ? (
                      <div className="mt-3 space-y-2">
                        {allowed.map((key) => {
                          const checked = pet.options[key];
                          const price = pricing.optionPrices[key] ?? 0;
                          const priceLabel =
                            key === "base" && pet.options.nameOnBase
                              ? t("quote.option.included")
                              : t("quote.option.price", { value: brl(price) });
                          const note = t(`quote.option.${key}.note`);
                          const hasNote = [
                            "quote.option.nameOnBase.note",
                            "quote.option.extraAccessory.note",
                          ].includes(`quote.option.${key}.note`);
                          return (
                            <button
                              key={key}
                              type="button"
                              role={single ? "radio" : "checkbox"}
                              aria-checked={checked}
                              onClick={() => toggleOption(pet.id, key)}
                              className={`flex w-full items-center gap-3 rounded-xl border-2 border-brand-charcoal p-2.5 text-left transition-all ${
                                checked
                                  ? "bg-brand-light-pink shadow-comic-sm"
                                  : "bg-white hover:bg-brand-light-pink/60"
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border-2 border-brand-charcoal ${
                                  checked ? "bg-brand-teal text-white" : "bg-white"
                                }`}
                              >
                                {checked && <Check className="h-3.5 w-3.5" />}
                              </span>
                              <span className="flex-1">
                                <span className="block text-sm font-semibold text-brand-charcoal">
                                  {t(`quote.option.${key}`)}
                                </span>
                                {hasNote && (
                                  <span className="block text-xs text-muted">{note}</span>
                                )}
                              </span>
                              {!single && (
                                <span className="font-display text-xs font-extrabold text-brand-teal">
                                  {priceLabel}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-muted">{t("quote.noOptions")}</p>
                    )}

                    {pet.product === "acessorios" && (
                      <p className="mt-2 text-xs font-semibold text-brand-purple">
                        {t("quote.productNote.acessorios")}
                      </p>
                    )}

                    {/* Formulário personalizado do produto */}
                    {formFields.length > 0 && (
                      <div className="mt-4 rounded-2xl border-2 border-brand-charcoal bg-white p-4">
                        <p className="font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                          {form?.title?.trim() || t("products.detail.formTitle")}
                        </p>
                        {form?.description?.trim() && (
                          <p className="mt-1 text-xs text-muted">{form.description}</p>
                        )}
                        <div className="mt-3 space-y-3">
                          {formFields.map((field) => {
                            const value = answerValue(pet, field.id);
                            const selectedValues = Array.isArray(pet.answers[field.id])
                              ? (pet.answers[field.id] as string[])
                              : [];
                            const inputClass =
                              "h-11 w-full rounded-2xl border-2 border-brand-charcoal bg-white px-3 font-body text-sm text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink";
                            const options = (field.options ?? []).filter((option) => option.trim());
                            return (
                              <div key={field.id}>
                                <p className="mb-1 block text-xs font-semibold text-brand-charcoal/70">
                                  {field.label.trim()}
                                  {field.required && <span className="text-brand-pink"> *</span>}
                                </p>
                                {field.type === "short" && (
                                  <input
                                    type="text"
                                    value={value}
                                    onChange={(e) => updateAnswer(pet.id, field.id, e.target.value)}
                                    className={inputClass}
                                  />
                                )}
                                {field.type === "paragraph" && (
                                  <textarea
                                    rows={3}
                                    value={value}
                                    onChange={(e) => updateAnswer(pet.id, field.id, e.target.value)}
                                    className="w-full rounded-2xl border-2 border-brand-charcoal bg-white px-3 py-2 font-body text-sm text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
                                  />
                                )}
                                {field.type === "date" && (
                                  <input
                                    type="date"
                                    value={value}
                                    onChange={(e) => updateAnswer(pet.id, field.id, e.target.value)}
                                    className={inputClass}
                                  />
                                )}
                                {field.type === "file" && (
                                  <div>
                                    <div className="mt-1 flex flex-wrap items-center gap-2">
                                      {selectedValues.map((url) => (
                                        <div key={url} className="relative">
                                          <img
                                            src={url}
                                            alt=""
                                            className="h-16 w-16 rounded-xl border-2 border-brand-charcoal object-cover"
                                          />
                                          <button
                                            type="button"
                                            aria-label={t("quote.photos.remove")}
                                            onClick={() =>
                                              updateAnswer(
                                                pet.id,
                                                field.id,
                                                selectedValues.filter((item) => item !== url),
                                              )
                                            }
                                            className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-brand-charcoal bg-white text-brand-charcoal"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        </div>
                                      ))}
                                      {selectedValues.length < CONFIG.maxPhotosPerPet && (
                                        <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand-charcoal bg-white text-brand-charcoal transition-colors hover:bg-brand-light-pink">
                                          <ImagePlus className="h-5 w-5" />
                                          <input
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp,image/gif"
                                            multiple
                                            className="hidden"
                                            onChange={(e) => {
                                              onAnswerFiles(pet.id, field.id, e.target.files);
                                              e.target.value = "";
                                            }}
                                          />
                                        </label>
                                      )}
                                    </div>
                                    {uploadingField === `${pet.id}:${field.id}` && (
                                      <p className="mt-2 text-xs font-semibold text-brand-teal">
                                        {t("quote.photos.uploading")}
                                      </p>
                                    )}
                                  </div>
                                )}
                                {field.type === "dropdown" && (
                                  <select
                                    value={value}
                                    onChange={(e) => updateAnswer(pet.id, field.id, e.target.value)}
                                    className={inputClass}
                                  >
                                    <option value="">Escolha uma opção</option>
                                    {options.map((option, index) => (
                                      <option key={`${option}-${index}`} value={option}>
                                        {option}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                {(field.type === "choice" || field.type === "checkboxes") && (
                                  <div className="mt-1 flex flex-wrap gap-2">
                                    {options.map((option, index) => {
                                      const checked =
                                        field.type === "choice"
                                          ? value === option
                                          : selectedValues.includes(option);
                                      return (
                                        <button
                                          key={`${option}-${index}`}
                                          type="button"
                                          role={field.type === "choice" ? "radio" : "checkbox"}
                                          aria-checked={checked}
                                          onClick={() => {
                                            if (field.type === "choice") {
                                              updateAnswer(pet.id, field.id, checked ? "" : option);
                                            } else {
                                              updateAnswer(
                                                pet.id,
                                                field.id,
                                                checked
                                                  ? selectedValues.filter((item) => item !== option)
                                                  : [...selectedValues, option],
                                              );
                                            }
                                          }}
                                          className={`flex items-center gap-2 rounded-xl border-2 border-brand-charcoal px-3 py-2 text-left text-sm font-semibold transition-all ${
                                            checked
                                              ? "bg-brand-light-pink shadow-comic-sm"
                                              : "bg-white hover:bg-brand-light-pink/60"
                                          }`}
                                        >
                                          <span
                                            className={`flex h-4 w-4 shrink-0 items-center justify-center border-2 border-brand-charcoal ${
                                              field.type === "choice" ? "rounded-full" : "rounded-[5px]"
                                            } ${checked ? "bg-brand-teal text-white" : "bg-white"}`}
                                          >
                                            {checked && <Check className="h-3 w-3" />}
                                          </span>
                                          {option}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Fotos do pet */}
                    <div className="mt-3">
                      <p className="text-xs font-bold text-brand-charcoal/70">
                        {t("quote.photos.title")}
                      </p>
                      <p className="text-xs text-muted">{t("quote.photos.hint")}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {pet.photos.map((photo) => (
                          <div key={photo.path} className="relative">
                            <img
                              src={photo.url}
                              alt=""
                              className="h-16 w-16 rounded-xl border-2 border-brand-charcoal object-cover"
                            />
                            <button
                              type="button"
                              aria-label={t("quote.photos.remove")}
                              onClick={() =>
                                updatePet(pet.id, {
                                  photos: pet.photos.filter((item) => item.path !== photo.path),
                                })
                              }
                              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-brand-charcoal bg-white text-brand-charcoal"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                        {pet.photos.length < CONFIG.maxPhotosPerPet && (
                          <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand-charcoal bg-white text-brand-charcoal transition-colors hover:bg-brand-light-pink">
                            <ImagePlus className="h-5 w-5" />
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              multiple
                              className="hidden"
                              onChange={(e) => {
                                onFiles(pet.id, e.target.files);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        )}
                      </div>
                      {pet.uploading && (
                        <p className="mt-2 text-xs font-semibold text-brand-teal">
                          {t("quote.photos.uploading")}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={addPet}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-3 font-display text-sm font-bold text-brand-charcoal transition-colors hover:bg-brand-light-pink"
            >
              <Plus className="h-4 w-4" />
              {t("quote.addItem")}
            </button>

            <p className="mt-3 rounded-2xl bg-brand-teal/15 px-4 py-3 text-center text-xs font-semibold text-brand-charcoal">
              {t("quote.discountHint")}
            </p>
          </div>

          {error && (
            <p className="rounded-2xl border-2 border-brand-charcoal bg-brand-light-pink px-4 py-3 text-sm font-semibold text-brand-charcoal shadow-comic-sm">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={addToCart}
            disabled={uploading}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-pink font-display text-lg font-bold text-white shadow-comic transition-all hover:-translate-y-0.5 hover:shadow-comic-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ShoppingCart className="h-6 w-6" />
            {t("cart.add")}
          </button>
          <p className="text-center text-xs text-muted">{t("quote.submitHint")}</p>
        </Reveal>
      </div>
    </section>
  );
}
