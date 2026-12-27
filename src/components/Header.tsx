import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, Search, ShoppingCart, X } from "lucide-react";
import { useSite } from "../lib/site";
import { useCart } from "../lib/cart";
import { CONFIG, PRODUCT_ORDER } from "../lib/config";

const NAV = [
  { key: "nav.home", href: "/#top" },
  { key: "nav.products", href: "/#produtos" },
  { key: "nav.catalog", href: "/#catalogo" },
  { key: "nav.how", href: "/#como-funciona" },
  { key: "nav.reviews", href: "/#avaliacoes" },
  { key: "nav.faq", href: "/#faq" },
];

const SEARCH_SECTIONS = NAV.filter((item) => item.key !== "nav.home");

export default function Header() {
  const { t } = useSite();
  const { count } = useCart();
  const { hash, pathname } = useLocation();
  const myOrdersActive = pathname === "/meus-pedidos";
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const activeHref = `/${hash || "#top"}`;
  const term = query.trim().toLowerCase();
  const results = term
    ? PRODUCT_ORDER.filter((slug) =>
        `${t(`products.${slug}.name`)} ${t(`products.${slug}.desc`)}`
          .toLowerCase()
          .includes(term),
      )
    : [];

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery("");
  };

  return (
    <header className="sticky top-0 z-50 border-b-2 border-brand-charcoal bg-brand-cream/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/" aria-label={CONFIG.brand.name}>
          <img
            src={CONFIG.brand.logoDark}
            alt={CONFIG.brand.name}
            className="h-9 w-auto max-md:h-8"
          />
        </Link>

        <nav className="hidden items-center gap-4 lg:flex xl:gap-5" aria-label="Navegação principal">
          {NAV.map((item) => {
            const active =
              !myOrdersActive &&
              ((item.key === "nav.home" && (!hash || hash === "#top")) ||
                (item.key !== "nav.home" && hash === item.href.slice(1)));
            return (
              <a
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap border-b-2 pb-0.5 font-display text-sm font-bold transition-colors hover:text-brand-pink ${
                  active ? "border-brand-pink text-brand-charcoal" : "border-transparent text-brand-charcoal/80"
                }`}
              >
                {t(item.key)}
              </a>
            );
          })}
          <Link
            to="/meus-pedidos"
            aria-current={myOrdersActive ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 pb-0.5 font-display text-sm font-bold transition-colors hover:text-brand-pink ${
              myOrdersActive
                ? "border-brand-pink text-brand-charcoal"
                : "border-transparent text-brand-charcoal/80"
            }`}
          >
            {t("nav.myOrders")}
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label={t("search.button")}
            aria-expanded={searchOpen}
            className="hidden h-10 w-10 items-center justify-center rounded-full border-2 border-brand-charcoal bg-white text-brand-charcoal shadow-comic-sm transition-transform hover:scale-105 md:inline-flex"
          >
            {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </button>
          <Link
            to="/carrinho"
            aria-label={t("cart.title")}
            className="relative inline-flex h-10 items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal bg-white px-3 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-transform hover:scale-105 sm:px-4"
          >
            <ShoppingCart className="h-5 w-5" />
            <span className="hidden sm:inline">{t("cart.title")}</span>
            {count > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-brand-charcoal bg-brand-pink px-1 font-display text-[10px] font-extrabold text-white">
                {count}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Menu"
            aria-expanded={open}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand-charcoal bg-white text-brand-charcoal shadow-comic-sm transition-transform hover:scale-105 lg:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="absolute inset-x-0 top-full hidden border-b-2 border-brand-charcoal bg-brand-cream shadow-comic md:block">
          <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("search.placeholder")}
                aria-label={t("search.placeholder")}
                className="h-12 w-full rounded-full border-2 border-brand-charcoal bg-white pl-11 pr-4 font-body text-sm text-brand-charcoal outline-none focus:ring-2 focus:ring-brand-pink"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {term ? (
                results.length > 0 ? (
                  results.map((slug) => (
                    <Link
                      key={slug}
                      to={`/produto/${slug}`}
                      onClick={closeSearch}
                      className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-4 py-1.5 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-colors hover:bg-brand-light-pink"
                    >
                      {t(`products.${slug}.name`)}
                    </Link>
                  ))
                ) : (
                  <p className="text-sm text-muted">{t("search.empty")}</p>
                )
              ) : (
                SEARCH_SECTIONS.map((item) => (
                  <a
                    key={item.key}
                    href={item.href}
                    onClick={closeSearch}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal bg-white px-4 py-1.5 font-display text-sm font-bold text-brand-charcoal shadow-comic-sm transition-colors hover:bg-brand-light-pink"
                  >
                    {t(item.key)}
                  </a>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {open && (
        <nav
          className="border-t-2 border-brand-charcoal bg-brand-cream px-4 py-3 lg:hidden"
          aria-label="Navegação mobile"
        >
          {NAV.map((item) => (
            <a
              key={item.key}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block rounded-2xl px-3 py-3 font-display text-base font-bold text-brand-charcoal transition-colors hover:bg-brand-light-pink"
            >
              {t(item.key)}
            </a>
          ))}
          <Link
            to="/meus-pedidos"
            onClick={() => setOpen(false)}
            className="block rounded-2xl px-3 py-3 font-display text-base font-bold text-brand-charcoal transition-colors hover:bg-brand-light-pink"
          >
            {t("nav.myOrders")}
          </Link>
        </nav>
      )}
    </header>
  );
}
