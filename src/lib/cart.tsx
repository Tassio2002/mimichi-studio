import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { ProductSlug } from "./config";
import { OPTION_KEYS } from "./pricing";
import type { ItemAnswer, PetType } from "./types";

export interface CartItem {
  id: string;
  product: ProductSlug;
  type: PetType;
  name: string;
  options: Record<string, boolean>;
  photos: string[];
  answers: ItemAnswer[];
  // Id do produto principal quando este item entrou como upsell.
  upsellOf?: string;
  // Desconto (%) do upsell enquanto o produto principal estiver no carrinho.
  upsellDiscount?: number;
}

type NewCartItem = Omit<CartItem, "id">;

interface CartContextValue {
  items: CartItem[];
  count: number;
  addItems: (items: NewCartItem[]) => void;
  removeItem: (id: string) => void;
  clear: () => void;
}

const STORAGE_KEY = "mimichi_cart";
const MAX_ITEMS = 20;
const PRODUCTS = ["chaveiro", "miniatura", "acessorios"];

function freshOptions() {
  return Object.fromEntries(OPTION_KEYS.map((key) => [key, false]));
}

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `item-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (item): item is CartItem =>
          item &&
          typeof item.id === "string" &&
          PRODUCTS.includes(item.product) &&
          typeof item.name === "string",
      )
      .slice(0, MAX_ITEMS)
      .map((item) => ({
        id: item.id,
        product: item.product,
        type: item.type ?? "other",
        name: item.name,
        options: { ...freshOptions(), ...(item.options ?? {}) },
        photos: Array.isArray(item.photos) ? item.photos.filter((url) => typeof url === "string") : [],
        answers: Array.isArray(item.answers)
          ? item.answers
              .filter(
                (answer): answer is ItemAnswer =>
                  Boolean(answer) && typeof answer.label === "string" && typeof answer.value === "string",
              )
              .map((answer) => ({ label: answer.label, value: answer.value }))
          : [],
        upsellOf: typeof item.upsellOf === "string" ? item.upsellOf : undefined,
        upsellDiscount: typeof item.upsellDiscount === "number" ? item.upsellDiscount : undefined,
      }));
  } catch {
    return [];
  }
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(loadCart);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* ignora armazenamento cheio ou bloqueado */
    }
  }, [items]);

  const addItems = useCallback((incoming: NewCartItem[]) => {
    setItems((current) => {
      const room = Math.max(0, MAX_ITEMS - current.length);
      const added = incoming.slice(0, room).map((item) => ({
        ...item,
        id: newId(),
        options: { ...freshOptions(), ...item.options },
        answers: Array.isArray(item.answers) ? item.answers : [],
      }));
      return [...current, ...added];
    });
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((current) =>
      current
        .filter((item) => item.id !== id)
        // Sem o produto principal, o upsell volta ao preço normal.
        .map((item) =>
          item.upsellOf === id ? { ...item, upsellOf: undefined, upsellDiscount: undefined } : item,
        ),
    );
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<CartContextValue>(
    () => ({ items, count: items.length, addItems, removeItem, clear }),
    [items, addItems, removeItem, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart deve ser usado dentro de <CartProvider>");
  return ctx;
}
