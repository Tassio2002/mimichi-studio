import { Instagram } from "lucide-react";
import { useSite } from "../lib/site";
import { CONFIG } from "../lib/config";
import { ThreadsIcon, WhatsAppIcon } from "./icons";

export default function Footer() {
  const { t, cta } = useSite();
  return (
    <footer className="bg-brand-charcoal text-white">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-col items-center gap-6 text-center md:flex-row md:items-start md:justify-between md:text-left">
          <div className="max-w-sm">
            <div className="flex items-center justify-center gap-2.5 md:justify-start">
              <img
                src={CONFIG.brand.logoDark}
                alt={CONFIG.brand.name}
                className="h-9 w-auto brightness-0 invert"
              />
              <span className="font-display text-lg font-extrabold">{CONFIG.brand.name}</span>
            </div>
            <p className="mt-3 text-sm text-white/70">{t("footer.tagline")}</p>
          </div>

          <div>
            <p className="font-display text-sm font-bold uppercase tracking-wide text-brand-pink">
              {t("footer.social")}
            </p>
            <div className="mt-3 flex items-center justify-center gap-3 md:justify-start">
              <a
                href={cta.href}
                target="_blank"
                rel="noreferrer"
                aria-label="WhatsApp"
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/25 bg-white/10 transition-all hover:-translate-y-0.5 hover:border-white"
              >
                <WhatsAppIcon className="h-5 w-5" />
              </a>
              <a
                href={CONFIG.socials.instagram.url}
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/25 bg-white/10 transition-all hover:-translate-y-0.5 hover:border-white"
              >
                <Instagram className="h-5 w-5" />
              </a>
              <a
                href={CONFIG.socials.threads.url}
                target="_blank"
                rel="noreferrer"
                aria-label="Threads"
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/25 bg-white/10 transition-all hover:-translate-y-0.5 hover:border-white"
              >
                <ThreadsIcon className="h-5 w-5" />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-white/15 pt-6 text-center text-xs text-white/60">
          {t("footer.rights", { year: new Date().getFullYear() })}
        </div>
      </div>
    </footer>
  );
}
