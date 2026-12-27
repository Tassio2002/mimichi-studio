import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CheckCircle2, Truck } from "lucide-react";
import { adminApi } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { AdminCard, AdminInput, AdminLabel, SaveButton } from "./ui";

const SERVICES = [
  { id: "1", label: "PAC (Correios)" },
  { id: "2", label: "SEDEX (Correios)" },
  { id: "17", label: "Mini Envios (Correios)" },
  { id: "3", label: "Jadlog" },
  { id: "31", label: "Loggi" },
];

const toNumber = (value: string) => Number.parseFloat(value.replace(",", ".")) || 0;

export default function ShippingTab({ code }: { code: string }) {
  const { t } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["shipping-config", code],
    queryFn: () => adminApi.getShippingConfig(),
  });

  const [token, setToken] = useState("");
  const [env, setEnv] = useState<"sandbox" | "production">("production");
  const [originCep, setOriginCep] = useState("");
  const [services, setServices] = useState<string[]>([]);
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [width, setWidth] = useState("");
  const [length, setLength] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    setEnv(data.env);
    setOriginCep(data.origin_cep);
    setServices(data.services.split(",").map((item) => item.trim()).filter(Boolean));
    setWeight(String(data.package.weight));
    setHeight(String(data.package.height));
    setWidth(String(data.package.width));
    setLength(String(data.package.length));
  }, [data]);

  const toggleService = (id: string) =>
    setServices((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.saveShippingConfig({
        token: token.trim() || undefined,
        env,
        origin_cep: originCep,
        services: services.join(","),
        package: {
          weight: toNumber(weight),
          height: toNumber(height),
          width: toNumber(width),
          length: toNumber(length),
        },
      });
      setToken("");
      await queryClient.invalidateQueries({ queryKey: ["shipping-config"] });
      toast.success(t("admin.saved"));
    } catch {
      toast.error(t("admin.saveError"));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <p className="text-sm text-muted">Carregando...</p>;
  if (error) return <p className="text-sm text-brand-pink">{t("admin.loadError")}</p>;
  if (!data) return null;

  return (
    <div className="space-y-5" data-code={code}>
      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-extrabold">
              <Truck className="h-4 w-4" />
              {t("admin.shipping.title")}
            </h3>
            <p className="mt-1 text-xs text-muted">{t("admin.shipping.intro")}</p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal px-3 py-1 text-xs font-bold ${
              data.configured ? "bg-brand-light-pink" : "bg-brand-cream"
            }`}
          >
            {data.configured ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <CircleAlert className="h-3.5 w-3.5" />
            )}
            {data.configured ? t("admin.shipping.configured") : t("admin.shipping.notConfigured")}
          </span>
        </div>

        <label className="block">
          <AdminLabel>{t("admin.shipping.token")}</AdminLabel>
          <AdminInput
            type="password"
            autoComplete="off"
            value={token}
            disabled={data.token_from_env}
            onChange={(e) => setToken(e.target.value)}
            placeholder={
              data.token_from_env
                ? t("admin.shipping.tokenEnv")
                : data.configured
                  ? t("admin.shipping.tokenSaved")
                  : t("admin.shipping.tokenPlaceholder")
            }
          />
          <span className="mt-1 block text-xs text-muted">
            {data.token_from_env ? t("admin.shipping.tokenEnv") : t("admin.shipping.tokenHelp")}
          </span>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <AdminLabel>{t("admin.shipping.env")}</AdminLabel>
            <select
              value={env}
              onChange={(e) => setEnv(e.target.value === "sandbox" ? "sandbox" : "production")}
              className="h-11 w-full rounded-xl border-2 border-brand-charcoal bg-brand-cream px-3 text-sm font-semibold outline-none"
            >
              <option value="production">{t("admin.shipping.envProduction")}</option>
              <option value="sandbox">{t("admin.shipping.envSandbox")}</option>
            </select>
          </label>
          <label>
            <AdminLabel>{t("admin.shipping.originCep")}</AdminLabel>
            <AdminInput
              inputMode="numeric"
              value={originCep}
              onChange={(e) => setOriginCep(e.target.value)}
              placeholder="00000-000"
            />
          </label>
        </div>
      </AdminCard>

      <AdminCard>
        <h3 className="font-display text-base font-extrabold">{t("admin.shipping.services")}</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {SERVICES.map((service) => {
            const active = services.includes(service.id);
            return (
              <label
                key={service.id}
                className={`flex cursor-pointer items-center gap-2 rounded-full border-2 border-brand-charcoal px-3 py-2 text-sm font-semibold ${
                  active ? "bg-brand-light-pink" : "bg-white"
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleService(service.id)}
                  className="h-4 w-4 accent-brand-pink"
                />
                {service.label}
              </label>
            );
          })}
        </div>
      </AdminCard>

      <AdminCard>
        <h3 className="font-display text-base font-extrabold">{t("admin.shipping.package")}</h3>
        <p className="mt-1 text-xs text-muted">{t("admin.shipping.packageHint")}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <label>
            <AdminLabel>{t("admin.shipping.weight")}</AdminLabel>
            <AdminInput
              type="number"
              min={0.001}
              step="0.01"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
          </label>
          <label>
            <AdminLabel>{t("admin.shipping.height")}</AdminLabel>
            <AdminInput
              type="number"
              min={1}
              step="1"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
            />
          </label>
          <label>
            <AdminLabel>{t("admin.shipping.width")}</AdminLabel>
            <AdminInput
              type="number"
              min={1}
              step="1"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
            />
          </label>
          <label>
            <AdminLabel>{t("admin.shipping.length")}</AdminLabel>
            <AdminInput
              type="number"
              min={1}
              step="1"
              value={length}
              onChange={(e) => setLength(e.target.value)}
            />
          </label>
        </div>
      </AdminCard>

      <div className="flex justify-end">
        <SaveButton onClick={save} saving={saving}>
          {t("admin.shipping.save")}
        </SaveButton>
      </div>
    </div>
  );
}
