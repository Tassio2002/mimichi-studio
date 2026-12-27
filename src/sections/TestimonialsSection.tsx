import { Star } from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import Reveal from "../components/Reveal";
import { useSite } from "../lib/site";

export default function TestimonialsSection() {
  const { t, testimonials } = useSite();
  if (testimonials.length === 0) return null;

  return (
    <section
      id="avaliacoes"
      className="scroll-mt-16 border-b-2 border-brand-charcoal bg-brand-cream"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-14">
        <SectionHeading
          align="left"
          title={t("feedbacks.title")}
          subtitle={t("feedbacks.subtitle")}
          action={
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-2 text-brand-pink shadow-comic-sm">
              {Array.from({ length: 5 }).map((_, star) => (
                <Star key={star} className="h-4 w-4 fill-current" />
              ))}
            </span>
          }
        />
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {testimonials.map((item, index) => (
            <Reveal key={`${item.name}-${index}`} delay={index * 80}>
              <figure className="flex h-full flex-col rounded-3xl border-2 border-brand-charcoal bg-white p-6 shadow-comic transition-all hover:-translate-y-1 hover:shadow-comic-hover">
                <div className="flex gap-1 text-brand-pink">
                  {Array.from({ length: 5 }).map((_, star) => (
                    <Star key={star} className="h-4 w-4 fill-current" />
                  ))}
                </div>
                <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-brand-charcoal/80">
                  “{item.text}”
                </blockquote>
                <figcaption className="mt-5 flex items-center gap-3 border-t-2 border-dashed border-brand-charcoal/20 pt-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand-charcoal bg-brand-teal font-display text-base font-extrabold text-white">
                    {item.name.charAt(0)}
                  </span>
                  <div>
                    <p className="font-display text-sm font-extrabold text-brand-charcoal">
                      {item.name}
                    </p>
                    <p className="text-xs text-muted">
                      {t("feedbacks.verified")}
                      {item.pet ? ` · ${item.pet}` : ""}
                    </p>
                  </div>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
