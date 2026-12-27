import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { SiteProvider } from "./lib/site";
import { ToastProvider } from "./lib/toast";
import Home from "./pages/Home";
import ProductPage from "./pages/ProductPage";
import CartPage from "./pages/CartPage";
import OrderPage from "./pages/OrderPage";
import MyOrdersPage from "./pages/MyOrdersPage";
import AdminPage from "./pages/AdminPage";
import NotFound from "./pages/NotFound";

// Rola até a seção quando o endereço tem #alguma-coisa (ex.: /#orcamento).
function HashScroller() {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const timer = window.setTimeout(() => {
      document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [hash, pathname]);
  return null;
}

export default function App() {
  return (
    <ToastProvider>
      <SiteProvider>
        <HashScroller />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/produto/:slug" element={<ProductPage />} />
          <Route path="/carrinho" element={<CartPage />} />
          <Route path="/pedido/:token" element={<OrderPage />} />
          <Route path="/meus-pedidos" element={<MyOrdersPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </SiteProvider>
    </ToastProvider>
  );
}
