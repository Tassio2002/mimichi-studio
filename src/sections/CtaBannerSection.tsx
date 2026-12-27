import { Link } from "react-router-dom";
import { ArrowRight, PawPrint, ShoppingBag } from "lucide-react";
import Reveal from "../components/Reveal";
import { WhatsAppIcon } from "../components/icons";
import { useSite } from "../lib/site";

export default function CtaBannerSection() {
  const { t, cta, productPages } = useSite();
  const quoteHref = cta.waitlist ? "/#orcamento" : "/produto/miniatura#orcamento";
  const detailPhoto =
    (productPages.miniatura?.photos ?? []).slice(1).find(Boolean) ??
    (productPages.acessorios?.photos ?? []).find(Boolean) ??
    (productPages.chaveiro?.photos ?? []).slice(1).find(Boolean);

  return (
    <section className="border-b-2 border-brand-charcoal bg-brand-cream">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-12">
        <Reveal>
          <div className="grid items-center gap-6 rounded-[28px] border-2 border-brand-charcoal bg-brand-pink px-6 py-8 text-white shadow-comic md:grid-cols-[1.2fr_0.8fr] md:px-10">
            <div>
              <h2 className="font-display text-2xl font-extrabold max-md:text-xl sm:text-3xl">
                {t("cta.title")}
              </h2>
              <p className="mt-2 max-w-xl text-sm text-white/95">{t("cta.text")}</p>
              <div className="mt-5 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                <a
                  href={cta.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-white px-6 py-3 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5 hover:shadow-comic"
                >
                  <WhatsAppIcon className="h-5 w-5 text-brand-whatsapp" />
                  {cta.waitlist ? cta.label : t("cta.whatsapp")}
                </a>
                {!cta.waitlist && (
                  <Link
                    to={quoteHref}
                    className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-white px-6 py-3 font-display text-sm font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-white/10"
                  >
                    <ShoppingBag className="h-5 w-5" />
                    {t("common.makeBudget")}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </div>
            {detailPhoto ? (
              <img
                src={detailPhoto}
                alt={t("products.miniatura.name")}
                className="hidden aspect-[4/3] w-full rounded-2xl border-2 border-brand-charcoal object-cover shadow-comic md:block"
                loading="lazy"
              />
            ) : (
              <div className="dots-bg hidden aspect-[4/3] w-full items-center justify-center rounded-2xl border-2 border-brand-charcoal bg-brand-light-pink shadow-comic md:flex">
                <PawPrint className="h-14 w-14 text-brand-pink/70" strokeWidth={1.6} />
              </div>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
