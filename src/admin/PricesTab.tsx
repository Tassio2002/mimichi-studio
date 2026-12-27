import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { adminApi } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { DEFAULT_PRICING, PRODUCT_ORDER, type Pricing, type ProductSlug } from "../lib/config";
import { brl } from "../lib/format";
import { AdminCard, AdminInput, AdminLabel, SaveButton } from "./ui";

function MoneyInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label>
      <AdminLabel>{label}</AdminLabel>
      <AdminInput
        type="number"
        min={0}
        step="0.01"
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number.parseFloat(e.target.value) || 0)}
      />
    </label>
  );
}

export default function PricesTab({ code }: { code: string }) {
  const { t, pricing } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [state, setState] = useState<Pricing>(pricing);
  const [saving, setSaving] = useState(false);

  useEffect(() => setState(pricing), [pricing]);

  const setProductPrice = (slug: ProductSlug, price: number) =>
    setState((current) => ({
      ...current,
      products: { ...current.products, [slug]: { ...current.products[slug], price } },
    }));

  const setOptionPrice = (key: string, price: number) =>
    setState((current) => ({ ...current, optionPrices: { ...current.optionPrices, [key]: price } }));

  const setDiscount = (index: number, value: number) =>
    setState((current) => ({
      ...current,
      petDiscounts: current.petDiscounts.map((item, i) => (i === index ? value : item)),
    }));

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.saveSetting("pricing", state);
      await queryClient.invalidateQueries({ queryKey: ["site"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5" data-code={code}>
      <AdminCard>
        <h3 className="font-display text-base font-extrabold">{t("admin.prices.products")}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {PRODUCT_ORDER.map((slug) => (
            <MoneyInput
              key={slug}
              label={t(`products.${slug}.name`)}
              value={state.products[slug].price}
              onChange={(price) => setProductPrice(slug, price)}
            />
          ))}
        </div>
      </AdminCard>

      <AdminCard>
        <h3 className="font-display text-base font-extrabold">{t("admin.prices.options")}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {Object.keys(DEFAULT_PRICING.optionPrices).map((key) => (
            <MoneyInput
              key={key}
              label={t(`quote.option.${key}`)}
              value={state.optionPrices[key] ?? 0}
              onChange={(price) => setOptionPrice(key, price)}
            />
          ))}
        </div>
      </AdminCard>

      <AdminCard>
        <h3 className="font-display text-base font-extrabold">{t("admin.prices.discounts")}</h3>
        <p className="mt-1 text-xs text-muted">
          Desconto aplicado no valor de cada pet conforme a quantidade no carrinho.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          {state.petDiscounts.map((value, index) => (
            <MoneyInput
              key={index}
              label={t("admin.prices.discountItem", { count: index + 1 })}
              value={value}
              onChange={(next) => setDiscount(index, next)}
            />
          ))}
        </div>
      </AdminCard>

      <AdminCard>
        <h3 className="font-display text-base font-extrabold">{t("admin.prices.shipping")}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <MoneyInput
            label={t("admin.prices.min")}
            value={state.shipping.min}
            onChange={(min) => setState((c) => ({ ...c, shipping: { ...c.shipping, min } }))}
          />
          <MoneyInput
            label={t("admin.prices.max")}
            value={state.shipping.max}
            onChange={(max) => setState((c) => ({ ...c, shipping: { ...c.shipping, max } }))}
          />
          <MoneyInput
            label={t("admin.prices.freeFrom")}
            value={state.shipping.freeFrom}
            onChange={(freeFrom) =>
              setState((c) => ({ ...c, shipping: { ...c.shipping, freeFrom } }))
            }
          />
        </div>
      </AdminCard>

      <AdminCard>
        <h3 className="font-display text-base font-extrabold">{t("admin.prices.installments")}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label>
            <AdminLabel>{t("admin.prices.installmentsCount")}</AdminLabel>
            <AdminInput
              type="number"
              min={1}
              step="1"
              value={state.installments.count}
              onChange={(e) =>
                setState((c) => ({
                  ...c,
                  installments: { ...c.installments, count: Number.parseInt(e.target.value, 10) || 1 },
                }))
              }
            />
          </label>
          <label>
            <AdminLabel>{t("admin.prices.installmentsMultiplier")}</AdminLabel>
            <AdminInput
              type="number"
              min={1}
              step="0.01"
              value={state.installments.multiplier}
              onChange={(e) =>
                setState((c) => ({
                  ...c,
                  installments: {
                    ...c.installments,
                    multiplier: Number.parseFloat(e.target.value) || 1,
                  },
                }))
              }
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-muted">
          Exemplo: {brl(state.products.miniatura.price)} em {state.installments.count}x de{" "}
          {brl(
            (state.products.miniatura.price * state.installments.multiplier) /
              state.installments.count,
          )}
          .
        </p>
      </AdminCard>

      <div className="flex justify-end">
        <SaveButton onClick={save} saving={saving}>
          {t("admin.prices.save")}
        </SaveButton>
      </div>
    </div>
  );
}
