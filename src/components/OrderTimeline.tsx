import { Check } from "lucide-react";
import { useSite } from "../lib/site";
import { formatDateTimeBR } from "../lib/format";
import type { FulfillmentEntry, FulfillmentStatus } from "../lib/types";

// Etapas do pedido depois do pagamento, na ordem em que aparecem no site.
export const FULFILLMENT_STAGES: FulfillmentStatus[] = [
  "paid",
  "separating",
  "producing",
  "packing",
  "shipped",
  "delivered",
];

// Data mais recente de cada etapa (a partir do histórico salvo pelo admin).
export function stageDates(history: FulfillmentEntry[]) {
  const dates: Partial<Record<FulfillmentStatus, string>> = {};
  for (const entry of history ?? []) {
    if (entry?.status && FULFILLMENT_STAGES.includes(entry.status) && entry.at) {
      dates[entry.status] = entry.at;
    }
  }
  return dates;
}

export default function OrderTimeline({
  current,
  history,
}: {
  current: FulfillmentStatus;
  history: FulfillmentEntry[];
}) {
  const { t } = useSite();
  const currentIndex = FULFILLMENT_STAGES.indexOf(current);
  const dates = stageDates(history);

  return (
    <ol>
      {FULFILLMENT_STAGES.map((stage, index) => {
        const done = index < currentIndex;
        const isCurrent = index === currentIndex;
        const isLast = index === FULFILLMENT_STAGES.length - 1;
        const date = formatDateTimeBR(dates[stage]);
        return (
          <li key={stage} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-brand-charcoal font-display text-xs font-extrabold ${
                  done
                    ? "bg-brand-teal text-white"
                    : isCurrent
                      ? "bg-brand-pink text-white shadow-comic-sm"
                      : "bg-white text-muted"
                }`}
              >
                {done ? <Check className="h-4 w-4" /> : index + 1}
              </span>
              {!isLast && (
                <span
                  className={`my-1 w-0.5 flex-1 rounded-full ${done ? "bg-brand-teal" : "bg-brand-charcoal/15"}`}
                />
              )}
            </div>
            <div className={`min-w-0 flex-1 ${isLast ? "pb-0" : "pb-4"}`}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p
                  className={`font-display text-sm font-extrabold ${
                    done || isCurrent ? "text-brand-charcoal" : "text-muted"
                  }`}
                >
                  {t(`order.track.${stage}`)}
                </p>
                {isCurrent && (
                  <span className="rounded-full border-2 border-brand-charcoal bg-brand-pink px-2 py-0.5 font-display text-[10px] font-extrabold uppercase text-white">
                    {t("order.track.current")}
                  </span>
                )}
                {date && <span className="ml-auto text-[11px] text-muted">{date}</span>}
              </div>
              {isCurrent && (
                <p className="mt-0.5 text-xs text-muted">{t(`order.track.${stage}Desc`)}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
