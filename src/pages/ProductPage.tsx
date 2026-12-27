import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, MessageCircle, PawPrint, Ruler, ShoppingCart, Truck } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Reveal from "../components/Reveal";
import QuoteSection from "../sections/QuoteSection";
import WaitlistSection from "../sections/WaitlistSection";
import { useSite } from "../lib/site";
import { quoteShipping } from "../lib/api";
import { PRODUCT_ORDER, type ProductSlug } from "../lib/config";
import { brl } from "../lib/format";
import { deliveryLabel, serviceLabel, shippingErrorCode } from "../lib/shipping";
import type { ShippingOption, ShippingQuote } from "../lib/types";

interface ShippingChoice {
  option: ShippingOption;
  cep: string;
}

function ShippingCalculator({ onSelect }: { onSelect: (choice: ShippingChoice | null) => void }) {
  const { t } = useSite();
  const [cep, setCep] = useState("");
  const [quote, setQuote] = useState<ShippingQuote | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = [...(quote?.options ?? [])].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));

  const calculate = async () => {
    setLoading(true);
    setError(null);
    setQuote(null);
    setSelectedIndex(null);
    onSelect(null);
    try {
      const result = await quoteShipping(cep, 1);
      setQuote(result);
    } catch (err) {
      setError(shippingErrorCode(err));
    } finally {
      setLoading(false);
    }
  };

  const choose = (index: number) => {
    if (!quote) return;
    setSelectedIndex(index);
    onSelect({ option: options[index], cep: quote.cep });
  };

  return (
    <div className="mt-4 rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
      <p className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
        <Truck className="h-4 w-4" />
        {t("products.detail.shippingTitle")}
      </p>
      <p className="mt-1 text-xs text-muted">{t("products.detail.shippingForOne")}</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="min-w-[150px] flex-1">
          <span className="mb-1 block text-xs font-semibold text-brand-charcoal/70">
            {t("products.detail.shippingCep")}
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={cep}
            onChange={(e) => {
              setCep(e.target.value);
              setSelectedIndex(null);
              onSelect(null);
            }}
            placeholder={t("products.detail.shippingCepPlaceholder")}
            className="h-11 w-full rounded-2xl border-2 border-brand-charcoal bg-brand-cream px-3 font-body text-sm text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
          />
        </label>
        <button
          type="button"
          onClick={calculate}
          disabled={loading}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-teal px-5 font-display text-sm font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Truck className="h-4 w-4" />
          {loading ? t("products.detail.shippingCalculating") : t("products.detail.shippingCalculate")}
        </button>
      </div>

      {error && (
        <p className="mt-2 rounded-xl bg-brand-light-pink px-3 py-2 text-xs font-semibold text-brand-charcoal">
          {t(`products.detail.shippingError.${error}`)}
        </p>
      )}

      {quote && options.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-bold text-brand-charcoal/70">{t("products.detail.shippingPick")}</p>
          <ul className="mt-2 space-y-1.5">
            {options.map((option, index) => {
              const selected = selectedIndex === index;
              return (
                <li key={`${option.id}-${index}`}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => choose(index)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 border-brand-charcoal px-3 py-2 text-left transition-all ${
                      selected
                        ? "bg-brand-light-pink shadow-comic-sm"
                        : "bg-white hover:bg-brand-light-pink/60"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-brand-charcoal ${
                          selected ? "bg-brand-teal text-white" : "bg-white"
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span className="text-sm font-semibold text-brand-charcoal">{serviceLabel(option)}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-display text-sm font-extrabold text-brand-charcoal">
                        {brl(option.price ?? 0)}
                      </span>
                      <span className="block text-xs text-muted">{deliveryLabel(option, t)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="mt-3 text-xs text-muted">{t("products.detail.shipping")}</p>
    </div>
  );
}

const GALLERY_BG: Record<ProductSlug, string> = {
  chaveiro: "bg-brand-light-pink",
  miniatura: "bg-brand-teal/15",
  acessorios: "bg-brand-purple/15",
};
const GALLERY_ICON: Record<ProductSlug, string> = {
  chaveiro: "text-brand-pink",
  miniatura: "text-brand-teal",
  acessorios: "text-brand-purple",
};

export default function ProductPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { t, pricing, productPages, cta, waLink, slots } = useSite();
  const [shippingChoice, setShippingChoice] = useState<ShippingChoice | null>(null);

  const valid = PRODUCT_ORDER.includes(slug as ProductSlug);
  const productSlug = slug as ProductSlug;

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setShippingChoice(null);
  }, [slug]);

  if (!valid) return <Navigate to="/404" replace />;

  const product = pricing.products[productSlug];
  const page = productPages[productSlug] ?? {};
  const longDesc =
    page.longDesc && page.longDesc.trim() ? page.longDesc : t(`products.${productSlug}.longDesc`);
  const includes =
    Array.isArray(page.includes) && page.includes.filter(Boolean).length > 0
      ? page.includes.filter(Boolean)
      : [1, 2, 3].map((i) => t(`products.${productSlug}.include${i}`));
  const photos = (page.photos ?? []).filter(Boolean);
  const measures = {
    height: page.measures?.height?.trim() || t(`products.${productSlug}.measure.height`),
    weight: page.measures?.weight?.trim() || t(`products.${productSlug}.measure.weight`),
  };

  const installmentTotal = product.price * pricing.installments.multiplier;
  const each = installmentTotal / pricing.installments.count;

  const orderHref =
    shippingChoice && shippingChoice.option.price != null
      ? waLink(
          t("products.detail.waMessage", {
            product: t(`products.${productSlug}.name`),
            cep: shippingChoice.cep.replace(/^(\d{5})(\d{3})$/, "$1-$2"),
            service: serviceLabel(shippingChoice.option),
            value: brl(shippingChoice.option.price),
            days: deliveryLabel(shippingChoice.option, t),
          }),
        )
      : cta.href;

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate("/");
  };

  const goToQuote = () => {
    document.getElementById("orcamento")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-full bg-brand-cream font-body text-brand-charcoal">
      <Header />
      <main>
        <div className="px-4 py-10 sm:px-6 md:py-14">
          <div className="mx-auto max-w-5xl">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-2 rounded-full border-2 border-brand-charcoal bg-white px-4 py-2 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5 hover:shadow-comic"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("products.detail.back")}
          </button>

          <div className="mt-8 grid gap-8 md:grid-cols-2">
            {/* Galeria */}
            <Reveal>
              <div>
                {photos.length > 0 ? (
                  <div className="grid grid-cols-2 gap-4">
                    {photos.map((photo, index) => (
                      <img
                        key={`${photo}-${index}`}
                        src={photo}
                        alt=""
                        className="aspect-square w-full rounded-3xl border-2 border-brand-charcoal object-cover shadow-comic-sm"
                        loading="lazy"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <div
                        key={index}
                        className={`relative flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl border-[3px] border-dashed border-brand-charcoal/50 ${GALLERY_BG[productSlug]} text-brand-charcoal/60`}
                      >
                        <PawPrint
                          className={`h-10 w-10 max-md:h-8 max-md:w-8 ${GALLERY_ICON[productSlug]}`}
                          strokeWidth={1.8}
                        />
                        <span className="px-2 text-center font-display text-sm font-bold max-md:text-xs">
                          {t("catalog.placeholder")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mt-3 text-center text-xs text-muted">
                  {t("products.detail.galleryNote")}
                </p>
              </div>
            </Reveal>

            {/* Informações */}
            <Reveal delay={100}>
              <div>
                <span className="inline-block -rotate-2 rounded-full border-2 border-brand-charcoal bg-brand-pink px-4 py-1 font-display text-xs font-bold uppercase text-white shadow-comic-sm">
                  {t("products.title")}
                </span>
                <h1 className="mt-4 font-display text-3xl font-extrabold text-brand-charcoal max-md:text-2xl sm:text-4xl">
                  {t(`products.${productSlug}.name`)}
                </h1>
                <div className="mt-2">
                  <p className="font-display text-lg font-extrabold text-brand-charcoal">
                    {t("products.price.pix", { value: brl(product.price) })}
                  </p>
                  <p className="text-xs font-semibold text-muted">
                    {t("products.price.installments", {
                      total: brl(installmentTotal),
                      count: String(pricing.installments.count),
                      each: brl(each),
                    })}
                  </p>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted">{longDesc}</p>

                <div className="mt-6 rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
                  <p className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                    <Ruler className="h-4 w-4" />
                    {t("products.detail.measurements")}
                  </p>
                  <dl className="mt-3 space-y-2">
                    {(["height", "weight"] as const).map((key) => (
                      <div
                        key={key}
                        className="flex items-center justify-between border-b border-dashed border-brand-charcoal/20 pb-2 text-sm last:border-0 last:pb-0"
                      >
                        <dt className="text-muted">{t(`products.measure.${key}`)}</dt>
                        <dd className="font-display font-extrabold text-brand-charcoal">
                          {measures[key]}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="mt-4 rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
                  <p className="font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
                    {t("products.detail.includes")}
                  </p>
                  <ul className="mt-3 space-y-2">
                    {includes.map((item, index) => (
                      <li key={index} className="flex items-start gap-2 text-sm text-muted">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-teal" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <ShippingCalculator onSelect={setShippingChoice} />

                {!cta.waitlist && (
                  <>
                    <button
                      type="button"
                      onClick={goToQuote}
                      className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-pink px-6 py-3.5 font-display text-base font-bold text-white shadow-comic transition-all hover:-translate-y-0.5 hover:shadow-comic-hover"
                    >
                      <ShoppingCart className="h-5 w-5" />
                      {t("cart.add")}
                    </button>
                    <a
                      href={orderHref}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-white px-6 py-3 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5 hover:shadow-comic"
                    >
                      <MessageCircle className="h-4 w-4" />
                      {t("checkout.whatsapp")}
                    </a>
                  </>
                )}
              </div>
            </Reveal>
          </div>
          </div>
        </div>
        {slots === 0 ? (
          <WaitlistSection />
        ) : (
          <QuoteSection key={productSlug} initialProduct={productSlug} />
        )}
      </main>
      <Footer />
    </div>
  );
}
