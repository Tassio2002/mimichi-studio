import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, CreditCard } from "lucide-react";
import { adminApi } from "../lib/api";
import { useSite } from "../lib/site";
import { useToast } from "../lib/toast";
import { PAYMENT_METHODS } from "../lib/config";
import { AdminCard, AdminInput, AdminLabel, SaveButton } from "./ui";

export default function PaymentsTab({ code }: { code: string }) {
  const { t } = useSite();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["payments-config", code],
    queryFn: () => adminApi.getPaymentsConfig(),
  });

  const [mpToken, setMpToken] = useState("");
  const [ipHandle, setIpHandle] = useState("");
  const [ipKey, setIpKey] = useState("");
  const [publicUrl, setPublicUrl] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    setIpHandle(data.infinitepay.handle || "");
    if (data.public_url) setPublicUrl(data.public_url);
  }, [data]);

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.savePaymentsConfig({
        mp_access_token: mpToken.trim() || undefined,
        infinitepay_handle: ipHandle.trim() || undefined,
        infinitepay_api_key: ipKey.trim() || undefined,
        public_url: publicUrl.trim(),
      });
      setMpToken("");
      setIpKey("");
      await queryClient.invalidateQueries({ queryKey: ["payments-config"] });
      await queryClient.invalidateQueries({ queryKey: ["payments-status"] });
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

  const baseUrl = (data.public_url || (typeof window !== "undefined" ? window.location.origin : "")).replace(/\/+$/, "");

  return (
    <div className="space-y-5" data-code={code}>
      <AdminCard className="space-y-4">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-extrabold">
            <CreditCard className="h-4 w-4" />
            {t("admin.payments.title")}
          </h3>
          <p className="mt-1 text-xs text-muted">{t("admin.payments.intro")}</p>
        </div>

        <label className="block">
          <AdminLabel>{t("admin.payments.publicUrl")}</AdminLabel>
          <AdminInput
            value={publicUrl}
            disabled={data.public_url_from_env}
            onChange={(e) => setPublicUrl(e.target.value)}
            placeholder={t("admin.payments.publicUrlPlaceholder")}
          />
          <span className="mt-1 block text-xs text-muted">
            {data.public_url_from_env
              ? t("admin.payments.publicUrlEnv")
              : t("admin.payments.publicUrlHelp")}
          </span>
        </label>
      </AdminCard>

      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="font-display text-base font-extrabold">{t("admin.payments.mp")}</h3>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal px-3 py-1 text-xs font-bold ${
              data.mercadopago.configured ? "bg-brand-light-pink" : "bg-brand-cream"
            }`}
          >
            {data.mercadopago.configured ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <CircleAlert className="h-3.5 w-3.5" />
            )}
            {data.mercadopago.configured
              ? t("admin.payments.mpConfigured")
              : t("admin.payments.mpNotConfigured")}
          </span>
        </div>
        <label className="block">
          <AdminLabel>{t("admin.payments.mpToken")}</AdminLabel>
          <AdminInput
            type="password"
            autoComplete="off"
            value={mpToken}
            disabled={data.mercadopago.token_from_env}
            onChange={(e) => setMpToken(e.target.value)}
            placeholder={
              data.mercadopago.token_from_env
                ? t("admin.payments.mpTokenEnv")
                : data.mercadopago.configured
                  ? t("admin.payments.mpTokenSaved")
                  : t("admin.payments.mpTokenPlaceholder")
            }
          />
          <span className="mt-1 block text-xs text-muted">
            {data.mercadopago.token_from_env
              ? t("admin.payments.mpTokenEnv")
              : t("admin.payments.mpHelp")}
          </span>
        </label>
      </AdminCard>

      <AdminCard className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="font-display text-base font-extrabold">{t("admin.payments.ip")}</h3>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-brand-charcoal px-3 py-1 text-xs font-bold ${
              data.infinitepay.configured ? "bg-brand-light-pink" : "bg-brand-cream"
            }`}
          >
            {data.infinitepay.configured ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <CircleAlert className="h-3.5 w-3.5" />
            )}
            {data.infinitepay.configured
              ? t("admin.payments.ipConfigured")
              : t("admin.payments.ipNotConfigured")}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <AdminLabel>{t("admin.payments.ipHandle")}</AdminLabel>
            <AdminInput
              value={ipHandle}
              disabled={data.infinitepay.handle_from_env}
              onChange={(e) => setIpHandle(e.target.value)}
              placeholder={
                data.infinitepay.handle_from_env
                  ? t("admin.payments.ipKeyEnv")
                  : t("admin.payments.ipHandlePlaceholder")
              }
            />
          </label>
          <label>
            <AdminLabel>{t("admin.payments.ipKey")}</AdminLabel>
            <AdminInput
              type="password"
              autoComplete="off"
              value={ipKey}
              disabled={data.infinitepay.api_key_from_env}
              onChange={(e) => setIpKey(e.target.value)}
              placeholder={
                data.infinitepay.api_key_from_env
                  ? t("admin.payments.ipKeyEnv")
                  : data.infinitepay.configured
                    ? t("admin.payments.ipKeySaved")
                    : t("admin.payments.ipKeyPlaceholder")
              }
            />
          </label>
        </div>
        <p className="text-xs text-muted">{t("admin.payments.ipHelp")}</p>
      </AdminCard>

      <AdminCard>
        <h3 className="font-display text-base font-extrabold">{t("admin.payments.methods")}</h3>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {PAYMENT_METHODS.map((method) => (
            <li
              key={method.id}
              className="flex items-center justify-between gap-2 rounded-xl border-2 border-brand-charcoal bg-brand-cream px-3 py-2 text-sm"
            >
              <span className="font-semibold">{t(`checkout.method.${method.id}`)}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  data.methods[method.id] ? "bg-brand-teal text-white" : "bg-white text-muted"
                }`}
              >
                {data.methods[method.id] ? "Ativa" : "Indisponível"}
              </span>
            </li>
          ))}
        </ul>
      </AdminCard>

      <AdminCard className="space-y-2">
        <h3 className="font-display text-base font-extrabold">{t("admin.payments.webhooks")}</h3>
        <div>
          <AdminLabel>{t("admin.payments.webhookMp")}</AdminLabel>
          <code className="block break-all rounded-xl bg-brand-cream px-3 py-2 text-xs">
            {baseUrl}/api/payments/webhook/mercadopago
          </code>
        </div>
        <div>
          <AdminLabel>{t("admin.payments.webhookIp")}</AdminLabel>
          <code className="block break-all rounded-xl bg-brand-cream px-3 py-2 text-xs">
            {baseUrl}/api/payments/webhook/infinitepay
          </code>
        </div>
      </AdminCard>

      <div className="flex justify-end">
        <SaveButton onClick={save} saving={saving}>
          {t("admin.payments.save")}
        </SaveButton>
      </div>
    </div>
  );
}
