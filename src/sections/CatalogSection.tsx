import { ArrowRight, PawPrint } from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import Reveal from "../components/Reveal";
import { useSite } from "../lib/site";
import { CONFIG } from "../lib/config";

const PLACEHOLDER_BG = ["bg-brand-light-pink", "bg-brand-teal/15", "bg-brand-purple/15"];

export default function CatalogSection() {
  const { t, catalog } = useSite();
  const hasPhotos = catalog.length > 0;
  const placeholders = Array.from({ length: CONFIG.catalog.placeholderCount });

  return (
    <section id="catalogo" className="scroll-mt-16 border-b-2 border-brand-charcoal bg-brand-cream">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-14">
        <SectionHeading
          align="left"
          title={t("catalog.title")}
          subtitle={t("catalog.subtitle")}
          action={
            <a
              href="/#catalogo"
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-2 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-colors hover:bg-brand-light-pink"
            >
              {t("catalog.seeMore")}
              <ArrowRight className="h-4 w-4" />
            </a>
          }
        />

        {hasPhotos ? (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:gap-6">
            {catalog.map((photo, index) => (
              <Reveal key={photo.url} delay={(index % 3) * 60}>
                <img
                  src={photo.url}
                  alt={`Pet ${index + 1}`}
                  className="aspect-[4/3] w-full rounded-2xl border-2 border-brand-charcoal object-cover shadow-comic"
                  loading="lazy"
                />
              </Reveal>
            ))}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:gap-6">
            {placeholders.map((_, index) => (
              <Reveal key={index} delay={(index % 3) * 60}>
                <div
                  className={`relative flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-brand-charcoal shadow-comic ${PLACEHOLDER_BG[index % 3]}`}
                >
                  <PawPrint
                    className="h-10 w-10 text-brand-charcoal/40 max-md:h-8 max-md:w-8"
                    strokeWidth={1.8}
                  />
                  <span className="px-2 text-center font-display text-sm font-bold text-brand-charcoal/60 max-md:text-xs">
                    {t("catalog.placeholder")}
                  </span>
                </div>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
