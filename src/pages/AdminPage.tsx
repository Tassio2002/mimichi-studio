import { useState } from "react";
import { Lock, LogOut } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useSite } from "../lib/site";
import { adminApi, adminCode } from "../lib/api";
import OrdersTab from "../admin/OrdersTab";
import OnlineOrdersTab from "../admin/OnlineOrdersTab";
import PhotosTab from "../admin/PhotosTab";
import FeedbacksTab from "../admin/FeedbacksTab";
import ProductsTab from "../admin/ProductsTab";
import SectionsTab from "../admin/SectionsTab";
import TextsTab from "../admin/TextsTab";
import PricesTab from "../admin/PricesTab";
import SlotsTab from "../admin/SlotsTab";
import WaitlistTab from "../admin/WaitlistTab";
import ShippingTab from "../admin/ShippingTab";
import PaymentsTab from "../admin/PaymentsTab";

const SESSION_KEY = "mimichi_admin_session";

const TABS = [
  { key: "orders", label: "admin.tab.orders" },
  { key: "onlineOrders", label: "admin.tab.onlineOrders" },
  { key: "photos", label: "admin.tab.photos" },
  { key: "feedbacks", label: "admin.tab.feedbacks" },
  { key: "products", label: "admin.tab.products" },
  { key: "sections", label: "admin.tab.sections" },
  { key: "texts", label: "admin.tab.texts" },
  { key: "prices", label: "admin.tab.prices" },
  { key: "slots", label: "admin.tab.slots" },
  { key: "waitlist", label: "admin.tab.waitlist" },
  { key: "shipping", label: "admin.tab.shipping" },
  { key: "payments", label: "admin.tab.payments" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default function AdminPage() {
  const { t } = useSite();
  const [authed, setAuthed] = useState(() => localStorage.getItem(SESSION_KEY) === "1");
  const [code, setCode] = useState(adminCode.get());
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [tab, setTab] = useState<TabKey>("orders");

  const login = async () => {
    setChecking(true);
    setError(null);
    try {
      await adminApi.verify(input);
      adminCode.set(input);
      localStorage.setItem(SESSION_KEY, "1");
      setCode(input);
      setAuthed(true);
    } catch {
      setError(t("admin.login.error"));
    } finally {
      setChecking(false);
    }
  };

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    adminCode.clear();
    setCode("");
    setInput("");
    setAuthed(false);
  };

  if (!authed) {
    return (
      <div className="flex min-h-screen flex-col bg-brand-cream font-body text-brand-charcoal">
        <Header />
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <div className="w-full max-w-sm rounded-3xl border-2 border-brand-charcoal bg-white p-6 shadow-comic">
            <h1 className="font-display text-2xl font-extrabold text-brand-charcoal">
              {t("admin.login.title")}
            </h1>
            <p className="mt-1 text-sm text-muted">{t("admin.login.subtitle")}</p>
            <input
              type="password"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && login()}
              placeholder={t("admin.login.placeholder")}
              className="mt-4 h-12 w-full rounded-2xl border-2 border-brand-charcoal bg-brand-cream px-4 text-base outline-none placeholder:text-muted/70"
            />
            {error && (
              <p className="mt-2 rounded-2xl bg-brand-light-pink px-3 py-2 text-xs font-semibold">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={login}
              disabled={checking}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-brand-pink font-display text-base font-bold text-white shadow-comic-sm transition-all hover:-translate-y-0.5 disabled:opacity-60"
            >
              <Lock className="h-5 w-5" />
              {t("admin.login.button")}
            </button>
            <p className="mt-3 text-center text-xs text-muted">{t("admin.codeHint")}</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-full bg-brand-cream font-body text-brand-charcoal">
      <Header />
      <main className="px-4 py-8 sm:px-6 md:py-10">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-extrabold text-brand-charcoal">
              {t("admin.title")}
            </h1>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 rounded-full border-2 border-brand-charcoal bg-white px-4 py-2 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-all hover:-translate-y-0.5"
            >
              <LogOut className="h-4 w-4" />
              {t("admin.logout")}
            </button>
          </div>

          <div className="mt-6 flex flex-wrap gap-1 rounded-2xl border-2 border-brand-charcoal bg-white p-1.5 shadow-comic-sm">
            {TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`rounded-full px-4 py-2 font-display text-sm font-bold transition-colors ${
                  tab === item.key
                    ? "bg-brand-pink text-white shadow-comic-sm"
                    : "text-brand-charcoal hover:bg-brand-light-pink"
                }`}
              >
                {t(item.label)}
              </button>
            ))}
          </div>

          <div className="mt-5">
            {tab === "orders" && <OrdersTab code={code} />}
            {tab === "onlineOrders" && <OnlineOrdersTab code={code} />}
            {tab === "photos" && <PhotosTab code={code} />}
            {tab === "feedbacks" && <FeedbacksTab code={code} />}
            {tab === "products" && <ProductsTab code={code} />}
            {tab === "sections" && <SectionsTab code={code} />}
            {tab === "texts" && <TextsTab code={code} />}
            {tab === "prices" && <PricesTab code={code} />}
            {tab === "slots" && <SlotsTab code={code} />}
            {tab === "waitlist" && <WaitlistTab code={code} />}
            {tab === "shipping" && <ShippingTab code={code} />}
            {tab === "payments" && <PaymentsTab code={code} />}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
