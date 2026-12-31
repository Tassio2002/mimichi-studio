import { ArrowRight, CreditCard, Heart, ShoppingBag, Sparkles, Star, Truck } from "lucide-react";
import { useSite } from "../lib/site";
import { CONFIG } from "../lib/config";
import { estimateDeliveryDate, formatDateBR } from "../lib/format";
import { BoltIcon, ChatBubbleIcon, SparkleIcon, Star4Icon } from "../components/icons";

export default function HeroSection() {
  const { t, productPages } = useSite();
  const heroPhoto = (productPages.miniatura?.photos ?? []).find(Boolean);
  const estimate = formatDateBR(
    estimateDeliveryDate(CONFIG.delivery.calendarDays, CONFIG.delivery.businessDays),
  );

  const trust = [
    { icon: Sparkles, label: t("trust.handmade") },
    { icon: Truck, label: t("trust.shipping") },
    { icon: CreditCard, label: t("trust.payment") },
    { icon: Star, label: t("trust.reviews") },
  ];

  return (
    <section id="top" className="border-b-2 border-brand-charcoal">
      <div className="dots-bg relative overflow-hidden">
        <SparkleIcon className="absolute left-[4%] top-10 h-12 w-12 rotate-[-15deg] animate-float text-brand-pink max-md:h-9 max-md:w-9" />
        <BoltIcon className="absolute right-[6%] top-16 h-14 w-14 rotate-12 animate-wiggle text-brand-teal max-md:h-10 max-md:w-10" />
        <Star4Icon className="absolute left-[12%] top-[60%] h-8 w-8 animate-float-slow text-brand-purple max-md:hidden" />
        <Star4Icon className="absolute bottom-10 right-[14%] h-7 w-7 animate-float-slow text-brand-pink max-md:hidden" />
        <ChatBubbleIcon className="absolute bottom-10 left-[44%] h-14 w-14 rotate-[-8deg] animate-float-slow text-brand-purple max-md:hidden" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 md:grid-cols-[1.05fr_1fr] md:gap-12 md:py-14">
          {/* Texto */}
          <div className="text-center md:text-left">
            <span className="inline-flex animate-pop items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-brand-light-pink px-4 py-1.5 font-display text-xs font-bold uppercase text-brand-charcoal shadow-comic-sm">
              <SparkleIcon className="h-3.5 w-3.5 text-brand-pink" />
              {t("hero.badge")}
            </span>

            <h1
              className="mt-5 animate-pop font-display text-3xl font-extrabold leading-tight text-brand-charcoal sm:text-4xl lg:text-[40px]"
              style={{ animationDelay: "180ms" }}
            >
              {t("hero.title.a")} <br />
              <span className="text-brand-pink">
                <span className="relative inline-block">
                  {t("hero.title.b")}
                  <svg
                    className="absolute -bottom-1 left-0 h-3 w-full"
                    viewBox="0 0 100 12"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M0 8 Q 12 2 25 7 T 50 7 T 75 7 T 100 7"
                      stroke="var(--brand-pink, #FF4D8E)"
                      strokeWidth="5"
                      fill="none"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </span>
            </h1>

            <p
              className="mt-6 max-w-xl animate-pop text-base text-muted max-md:mx-auto max-md:text-sm"
              style={{ animationDelay: "260ms" }}
            >
              {t("hero.subtitle")}
            </p>

            <div
              className="mt-8 flex animate-pop flex-col items-center gap-3 sm:flex-row sm:justify-center md:justify-start"
              style={{ animationDelay: "340ms" }}
            >
              <a
                href="/#produtos"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-pink px-7 py-3.5 font-display text-base font-bold text-white shadow-comic transition-all hover:-translate-y-0.5 hover:shadow-comic-hover sm:w-auto"
              >
                <ShoppingBag className="h-5 w-5" />
                {t("hero.cta.products")}
                <ArrowRight className="h-5 w-5" />
              </a>
              <a
                href="/#como-funciona"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-white px-7 py-3.5 font-display text-base font-bold text-brand-charcoal shadow-comic transition-all hover:-translate-y-0.5 hover:shadow-comic-hover sm:w-auto"
              >
                {t("hero.cta.how")}
              </a>
            </div>

            <div
              className="mt-4 flex animate-pop flex-wrap items-center justify-center gap-2 md:justify-start"
              style={{ animationDelay: "420ms" }}
            >
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-3 py-1 text-[11px] font-bold text-brand-charcoal">
                <Star className="h-3.5 w-3.5 fill-brand-pink text-brand-pink" />
                {t("hero.rating")}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-3 py-1 text-[11px] font-bold text-brand-charcoal">
                <Heart className="h-3.5 w-3.5 text-brand-pink" />
                {t("hero.artisanal")}
              </span>
            </div>
          </div>

          {/* Foto / marca */}
          <div className="relative animate-pop" style={{ animationDelay: "200ms" }}>
            {heroPhoto ? (
              <img
                src={heroPhoto}
                alt={t("products.miniatura.name")}
                className="aspect-[4/3] w-full rounded-[28px] border-2 border-brand-charcoal object-cover shadow-comic-lg md:aspect-[16/10]"
              />
            ) : (
              <div className="dots-bg flex aspect-[4/3] w-full items-center justify-center rounded-[28px] border-2 border-brand-charcoal bg-brand-light-pink shadow-comic-lg md:aspect-[16/10]">
                <img
                  src={CONFIG.brand.logoDark}
                  alt={CONFIG.brand.name}
                  className="h-28 w-auto max-md:h-20"
                />
              </div>
            )}
            <span className="absolute -bottom-3 right-4 inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-3.5 py-1.5 font-display text-xs font-bold text-brand-charcoal shadow-comic-sm">
              <Truck className="h-3.5 w-3.5 text-brand-teal" />
              {t("hero.estimate", { date: estimate })}
            </span>
          </div>
        </div>
      </div>

      {/* Barra de confiança (rola sozinha no celular e no computador) */}
      <div className="overflow-hidden border-t-2 border-brand-charcoal bg-brand-light-pink">
        <div className="marquee flex w-max gap-2 py-3 hover:[animation-play-state:paused]">
          {[...trust, ...trust].map(({ icon: Icon, label }, index) => (
            <span
              key={`${label}-${index}`}
              aria-hidden={index >= trust.length}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-4 py-1.5 text-center text-xs font-bold text-brand-charcoal shadow-comic-sm"
            >
              <Icon className="h-3.5 w-3.5 text-brand-teal" />
              {label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
