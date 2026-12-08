import { useTranslation } from "react-i18next";
import { AlertCircle } from "lucide-react";
import { ProviderCard } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { financeErrorKey, financeServerMessages } from "../lib/financeErrors";

/** Error block: shows the backend's translated message when safe, else a generic one. */
export function FinanceErrorPanel({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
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
        <p className="text-sm text-[var(--color-muted)]">{t(financeErrorKey(error))}</p>
      )}
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {t("dealerFinance.actions.retry")}
        </Button>
      )}
    </ProviderCard>
  );
}

/** Inline (form/dialog) variant of the same message selection. */
export function FinanceInlineError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const messages = financeServerMessages(error);
  return (
    <div
      role="alert"
      className="rounded-[var(--radius-md)] border border-[var(--color-danger-200)] bg-[var(--color-danger-50)] p-3 text-sm text-[var(--color-danger-700)]"
    >
      {messages.length > 0 ? (
        <ul className="list-inside space-y-1">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : (
        <p>{t(financeErrorKey(error))}</p>
      )}
    </div>
  );
}
