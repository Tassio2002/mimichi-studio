import { useRef, useState } from "react";
import { CreditCard, MapPin, MessageCircle, Phone, Plus, Trash2, User } from "lucide-react";
import SectionHeading from "../components/SectionHeading";
import Reveal from "../components/Reveal";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { createWaitlistLead } from "../lib/api";
import { CONFIG } from "../lib/config";
import { brl } from "../lib/format";
import type { PetType } from "../lib/types";

interface WaitPet {
  id: number;
  type: PetType;
  name: string;
}

export default function WaitlistSection() {
  const { t, waLink } = useSite();
  const toast = useToast();
  const fee = CONFIG.waitlist.fee;

  const [pets, setPets] = useState<WaitPet[]>([{ id: 1, type: "cat", name: "" }]);
  const nextId = useRef(2);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [cep, setCep] = useState("");
  const [error, setError] = useState<string | null>(null);

  const updatePet = (id: number, patch: Partial<WaitPet>) =>
    setPets((list) => list.map((pet) => (pet.id === id ? { ...pet, ...patch } : pet)));

  const buildMessage = () => {
    const lines: string[] = [t("waitlist.message.intro")];
    pets.forEach((pet) =>
      lines.push(t("waitlist.message.pet", { type: t(`quote.petType.${pet.type}`), name: pet.name.trim() || "-" })),
    );
    lines.push(t("waitlist.message.payment", { fee: brl(fee) }));
    if (name.trim()) lines.push(t("quote.message.name", { name: name.trim() }));
    if (phone.trim()) lines.push(t("quote.message.phone", { phone: phone.trim() }));
    if (cep.trim()) lines.push(t("quote.message.cep", { cep: cep.trim() }));
    lines.push(t("waitlist.message.fee", { fee: brl(fee) }));
    lines.push(t("waitlist.message.nonRefundable"));
    lines.push(t("quote.message.closing"));
    return lines.join("\n");
  };

  const submit = () => {
    if (pets.some((pet) => !pet.name.trim())) {
      setError(t("waitlist.required.petName"));
      return;
    }
    setError(null);
    const message = buildMessage();
    window.open(waLink(message), "_blank", "noopener,noreferrer");
    createWaitlistLead({
      petCount: pets.length,
      pets: pets.map((pet) => ({ type: pet.type, name: pet.name.trim() })),
      cep: cep.trim(),
      payment: "pix",
      customerName: name.trim(),
      phone: phone.trim(),
      photoUrls: [],
      whatsappMessage: message,
    })
      .then(() => toast.success(t("quote.save.success")))
      .catch((e) => {
        console.error("Falha ao salvar a lista de espera:", e);
        toast.error(t("quote.save.error"));
      });
  };

  const steps = [1, 2, 3, 4].map((n) => ({
    title: t(`waitlist.step${n}`, { fee: brl(fee) }),
    desc: t(`waitlist.step${n}.desc`),
  }));

  return (
    <section id="orcamento" className="border-b-2 border-brand-charcoal bg-white/60">
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 md:py-16">
        <SectionHeading
          eyebrow="Vagas"
          title={t("waitlist.title")}
          subtitle={t("waitlist.subtitle")}
        />

        <Reveal className="mt-10 space-y-4" delay={80}>
          <div className="rounded-3xl border-2 border-brand-charcoal bg-brand-purple p-5 text-white shadow-comic">
            <p className="font-display text-sm font-extrabold uppercase tracking-wide text-white/80">
              {t("waitlist.how")}
            </p>
            <ol className="mt-3 space-y-3">
              {steps.map((step, index) => (
                <li key={index} className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-white bg-white/20 font-display text-sm font-extrabold">
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold">{step.title}</p>
                    <p className="text-xs text-white/85">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
            <p className="mb-4 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
              {t("waitlist.step.pets")}
            </p>
            <div className="space-y-3">
              {pets.map((pet, index) => (
                <div key={pet.id} className="rounded-2xl border-2 border-brand-charcoal/40 bg-brand-cream p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display text-xs font-bold uppercase tracking-wide text-brand-charcoal/60">
                      {t("quote.item.label", { index: String(index + 1) })}
                    </span>
                    {pets.length > 1 && (
                      <button
                        type="button"
                        aria-label={t("quote.item.remove")}
                        onClick={() => setPets((list) => list.filter((item) => item.id !== pet.id))}
                        className="rounded-full border-2 border-brand-charcoal bg-white p-1.5 text-brand-charcoal shadow-comic-sm transition-transform hover:scale-105"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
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
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPets((list) => [...list, { id: nextId.current++, type: "cat", name: "" }])}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-dashed border-brand-charcoal bg-white px-4 py-3 font-display text-sm font-bold text-brand-charcoal transition-colors hover:bg-brand-light-pink"
            >
              <Plus className="h-4 w-4" />
              {t("quote.addItem")}
            </button>
          </div>

          <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
            <p className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
              <CreditCard className="h-4 w-4" />
              {t("waitlist.payment.pix", { fee: brl(fee) })}
            </p>
            <p className="mt-2 text-sm text-muted">{t("waitlist.payment.pixNote")}</p>
          </div>

          <div className="rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm">
            <p className="mb-4 font-display text-sm font-extrabold uppercase tracking-wide text-brand-pink">
              {t("waitlist.step.contact")}
            </p>
            <div className="space-y-3">
              <div className="relative">
                <User className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-charcoal/50" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("quote.customerName.placeholder")}
                  className="h-12 w-full rounded-2xl border-2 border-brand-charcoal bg-brand-cream pl-11 pr-4 font-body text-base text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
                />
              </div>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-charcoal/50" />
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t("quote.phone.placeholder")}
                  className="h-12 w-full rounded-2xl border-2 border-brand-charcoal bg-brand-cream pl-11 pr-4 font-body text-base text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
                />
              </div>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-charcoal/50" />
                <input
                  type="text"
                  inputMode="numeric"
                  value={cep}
                  onChange={(e) => setCep(e.target.value)}
                  placeholder={t("quote.cep.placeholder")}
                  className="h-12 w-full rounded-2xl border-2 border-brand-charcoal bg-brand-cream pl-11 pr-4 font-body text-base text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
                />
              </div>
            </div>
          </div>

          {error && (
            <p className="rounded-2xl border-2 border-brand-charcoal bg-brand-light-pink px-4 py-3 text-sm font-semibold text-brand-charcoal shadow-comic-sm">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={submit}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-pink font-display text-lg font-bold text-white shadow-comic transition-all hover:-translate-y-0.5 hover:shadow-comic-hover"
          >
            <MessageCircle className="h-6 w-6" />
            {t("waitlist.submit")}
          </button>
          <p className="text-center text-xs text-muted">{t("waitlist.submitHint")}</p>
        </Reveal>
      </div>
    </section>
  );
}
