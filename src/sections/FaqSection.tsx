import { useState } from "react";
import { ChevronDown } from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import Reveal from "../components/Reveal";
import { useSite } from "../lib/site";

export default function FaqSection() {
  const { t, faq } = useSite();
  const [open, setOpen] = useState<number | null>(null);
  if (faq.length === 0) return null;

  return (
    <section id="faq" className="scroll-mt-16 border-b-2 border-brand-charcoal bg-brand-cream">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-14">
        <SectionHeading align="left" title={t("faq.title")} subtitle={t("faq.subtitle")} />

        <Reveal className="mt-8">
          <div className="grid items-start gap-4 md:grid-cols-2">
            {faq.map((item, index) => {
              const isOpen = open === index;
              return (
                <div
                  key={index}
                  className="rounded-2xl border-2 border-brand-charcoal bg-white px-5 shadow-comic-sm"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : index)}
                    className="flex w-full items-center justify-between gap-3 py-4 text-left font-display text-base font-bold text-brand-charcoal transition-all"
                  >
                    {item.title}
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-4 text-sm leading-relaxed text-muted">{item.answer}</p>
                  )}
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
