import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Heart, PawPrint, ShoppingBag, Truck } from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import Reveal from "../components/Reveal";
import { useSite } from "../lib/site";
import { PRODUCT_ORDER, type ProductSlug } from "../lib/config";
import { brl } from "../lib/format";

const CARD_STYLES: Record<ProductSlug, { bg: string; icon: string; tagBg?: string }> = {
  chaveiro: { bg: "bg-brand-light-pink", icon: "text-brand-pink", tagBg: "bg-brand-teal" },
  miniatura: { bg: "bg-brand-teal/15", icon: "text-brand-teal" },
  acessorios: { bg: "bg-brand-purple/15", icon: "text-brand-purple", tagBg: "bg-brand-pink" },
};

const FAV_KEY = "mimichi_favs";

export default function ProductsSection() {
  const { t, pricing, productPages } = useSite();
  const { installments } = pricing;
  const [favs, setFavs] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const toggleFav = (slug: string) =>
    setFavs((prev) => {
      const next = prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug];
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch {
        // sem espaço no navegador: só ignora
      }
      return next;
    });

  return (
    <section id="produtos" className="scroll-mt-16 border-b-2 border-brand-charcoal bg-brand-cream">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-14">
        <SectionHeading
          align="left"
          title={t("products.heading")}
          subtitle={t("products.subtitle")}
          action={
            <a
              href="/#produtos"
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-2 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-colors hover:bg-brand-light-pink"
            >
              {t("products.seeAll")}
              <ArrowRight className="h-4 w-4" />
            </a>
          }
        />

        {/* No celular, os cartões ficam numa fileira que desliza para o lado. */}
        <div className="-mx-4 mt-8 flex snap-x snap-mandatory scroll-pl-4 gap-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:scroll-pl-6 sm:px-6 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 md:pb-0">
          {PRODUCT_ORDER.map((slug, index) => {
            const product = pricing.products[slug];
            const style = CARD_STYLES[slug];
            const installmentTotal = product.price * installments.multiplier;
            const each = installmentTotal / installments.count;
            const photos = (productPages[slug]?.photos ?? []).filter(Boolean);
            const tag = t(`products.${slug}.tag`);
            const isFav = favs.includes(slug);
            return (
              <Reveal
                key={slug}
                delay={index * 80}
                className="w-[72vw] max-w-[270px] shrink-0 snap-start md:w-auto md:max-w-none"
              >
                <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl border-2 border-brand-charcoal bg-white shadow-comic transition-all hover:-translate-y-1 hover:shadow-comic-hover">
                  <Link
                    to={`/produto/${slug}`}
                    aria-label={t(`products.${slug}.name`)}
                    onClick={() =>
                      window.sessionStorage.setItem("mimichi_scroll", String(window.scrollY))
                    }
                    className="absolute inset-0 z-[1] rounded-3xl"
                  />
                  <div
                    className={`relative flex aspect-[4/3] items-center justify-center overflow-hidden border-b-2 border-brand-charcoal ${style.bg}`}
                  >
                    {photos[0] ? (
                      <img
                        src={photos[0]}
                        alt={t(`products.${slug}.name`)}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <PawPrint
                        className={`h-20 w-20 max-md:h-16 max-md:w-16 ${style.icon}`}
                        strokeWidth={1.6}
                      />
                    )}
                    {style.tagBg && tag && (
                      <span
                        className={`absolute left-3 top-3 rounded-full border-2 border-brand-charcoal px-3 py-1 font-display text-[11px] font-extrabold text-white shadow-comic-sm ${style.tagBg}`}
                      >
                        {tag}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFav(slug)}
                    aria-label={t("products.favorite")}
                    aria-pressed={isFav}
                    className="absolute right-3 top-3 z-[2] flex h-9 w-9 items-center justify-center rounded-full border-2 border-brand-charcoal bg-white shadow-comic-sm transition-transform hover:scale-110"
                  >
                    <Heart
                      className={`h-4 w-4 ${isFav ? "fill-brand-pink text-brand-pink" : "text-brand-charcoal"}`}
                    />
                  </button>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="font-display text-xl font-extrabold text-brand-charcoal">
                      {t(`products.${slug}.name`)}
                    </h3>
                    <p className="mt-1.5 flex-1 text-sm text-muted">
                      {t(`products.${slug}.desc`)}
                    </p>
                    <div className="mt-4">
                      <p className="font-display text-lg font-extrabold text-brand-charcoal">
                        {t("products.from")} {brl(product.price)}
                      </p>
                      <p className="text-xs font-semibold text-muted">
                        {t("products.price.installments", {
                          total: brl(installmentTotal),
                          count: String(installments.count),
                          each: brl(each),
                        })}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-pink px-5 py-2.5 font-display text-sm font-bold text-white shadow-comic-sm transition-all group-hover:-translate-y-0.5 group-hover:shadow-comic">
                      <ShoppingBag className="h-4 w-4" />
                      {t("products.cta.card")}
                    </span>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>

        <Reveal className="mt-8 text-center" delay={100}>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border-2 border-brand-charcoal bg-white px-5 py-2 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm">
              {t("products.installments")}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-teal px-5 py-2 font-display text-sm font-bold text-white shadow-comic-sm">
              <Truck className="h-4 w-4" />
              {t("products.freeShipping")}
            </span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
