import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Heart } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import WaitlistSection from "../sections/WaitlistSection";
import HeroSection from "../sections/HeroSection";
import ProductsSection from "../sections/ProductsSection";
import CatalogSection from "../sections/CatalogSection";
import CtaBannerSection from "../sections/CtaBannerSection";
import TestimonialsSection from "../sections/TestimonialsSection";
import HowToSection from "../sections/HowToSection";
import FaqSection from "../sections/FaqSection";
import { useSite } from "../lib/site";

// Faixa fina de avisos no topo (estilo loja).
function AnnouncementBar() {
  const { t } = useSite();
  return (
    <div className="bg-brand-charcoal text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2.5 text-center text-xs font-semibold sm:px-6 md:justify-between md:text-left">
        <p className="inline-flex items-center gap-1.5">
          <Heart className="h-3.5 w-3.5 shrink-0 text-brand-pink" />
          {t("topbar.text")}
        </p>
        <Link
          to="/carrinho"
          className="hidden shrink-0 items-center gap-1 underline decoration-brand-pink decoration-2 underline-offset-2 transition-colors hover:text-brand-light-pink md:inline-flex"
        >
          {t("topbar.link")}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

export default function Home() {
  const { slots } = useSite();

  // Ao voltar de uma página de produto, rola para onde o visitante estava.
  useEffect(() => {
    const saved = sessionStorage.getItem("mimichi_scroll");
    if (!saved) return;
    sessionStorage.removeItem("mimichi_scroll");
    const top = Number(saved);
    window.scrollTo({ top });
    const timer = window.setTimeout(() => window.scrollTo({ top }), 300);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-full bg-brand-cream font-body text-brand-charcoal">
      <AnnouncementBar />
      <Header />
      <main>
        {slots === 0 && <WaitlistSection />}
        <HeroSection />
        <ProductsSection />
        <CatalogSection />
        <HowToSection />
        <CtaBannerSection />
        <TestimonialsSection />
        <FaqSection />
      </main>
      <Footer />
    </div>
  );
}
