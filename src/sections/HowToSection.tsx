import SectionHeading from "../components/SectionHeading";
import Reveal from "../components/Reveal";
import { useSite } from "../lib/site";

export default function HowToSection() {
  const { t, howto } = useSite();
  if (howto.length === 0) return null;
  return (
    <section
      id="como-funciona"
      className="scroll-mt-16 border-b-2 border-brand-charcoal bg-brand-cream"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-14">
        <SectionHeading align="left" title={t("how.title")} subtitle={t("how.subtitle")} />

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {howto.map((step, index) => (
            <Reveal key={index} delay={index * 50} className="h-full">
              <div className="flex h-full flex-col rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-brand-charcoal bg-brand-teal font-display text-sm font-extrabold text-white shadow-comic-sm">
                    {index + 1}
                  </span>
                  <h3 className="font-display text-base font-extrabold text-brand-charcoal">
                    {step.title}
                  </h3>
                </div>
                <p className="mt-3 text-sm text-muted">{step.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
