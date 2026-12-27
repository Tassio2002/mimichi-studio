import { Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useSite } from "../lib/site";

export default function NotFound() {
  const { t } = useSite();
  return (
    <div className="flex min-h-screen flex-col bg-brand-cream font-body text-brand-charcoal">
      <Header />
      <main className="flex flex-1 items-center justify-center px-4 py-20">
        <div className="w-full max-w-md rounded-3xl border-2 border-brand-charcoal bg-white p-8 text-center shadow-comic">
          <p className="font-display text-6xl font-extrabold text-brand-pink">404</p>
          <h1 className="mt-3 font-display text-xl font-extrabold">{t("notFound.title")}</h1>
          <Link
            to="/"
            className="mt-6 inline-flex items-center justify-center rounded-full border-2 border-brand-charcoal bg-brand-pink px-6 py-3 font-display text-sm font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5"
          >
            {t("notFound.actions.backHome")}
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
