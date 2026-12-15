import { useTranslation } from "react-i18next";
import { AlertCircle } from "lucide-react";
import { ProviderCard } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { financeServerMessages } from "@modules/dealer-finance/lib/financeErrors";
import { isForbidden, warehouseErrorKey } from "../lib/warehouseErrors";

/**
 * Error block: shows the backend's already-translated `message` / `errors[]`
 * when safe, else a short generic line. Retry is hidden for 401/403.
 */
export function WarehouseErrorPanel({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  const messages = financeServerMessages(error);
  return (
    <ProviderCard role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
      <AlertCircle className="h-9 w-9 text-[var(--color-danger-500)]" aria-hidden />
      {messages.length > 0 ? (
        messages.map((message) => (
          <p key={message} className="text-sm text-[var(--color-ink-body)]">
            {message}
          </p>
        ))
      ) : (
        <p className="text-sm text-[var(--color-muted)]">{t(warehouseErrorKey(error))}</p>
      )}
      {!isForbidden(error) && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {t("warehouse.errors.retry")}
        </Button>
      )}
    </ProviderCard>
  );
}
