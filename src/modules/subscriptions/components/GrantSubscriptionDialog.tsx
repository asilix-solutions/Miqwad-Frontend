/**
 * @file GrantSubscriptionDialog.tsx
 * @description Admin puts a workshop or scrap account on a plan
 * (`POST /api/ProviderSubscriptions`). The end date follows the plan's length.
 * A granted subscription has no invoice: enough for a workshop, but a scrap
 * account stays out of the customer lists until it pays, so the dialog says so.
 */
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { financeServerMessages } from "@modules/dealer-finance/lib/financeErrors";
import { useToast } from "@shared/components/ui/toastContext";
import { formatCurrency } from "@shared/lib/formatCurrency";
import { formatDate } from "@shared/lib/formatDate";
import { SALVAGE_ROLE_ID } from "../api/subscriptionsApi";
import {
  useGrantSubscription,
  useSubscribers,
  useSubscriptionPlans,
  useUserActiveSubscription,
} from "../hooks/useSubscriptionQueries";
import { subscriptionPhase } from "../lib/providerSubscriptionPhase";
import { dateInputValue, offeredPlans, subscriptionPeriod } from "../lib/subscriptionPlans";

export function GrantSubscriptionDialog({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [userId, setUserId] = useState<number | null>(null);
  const [planId, setPlanId] = useState<number | null>(null);
  const [day, setDay] = useState(() => dateInputValue(new Date()));
  const [search, setSearch] = useState("");

  const subscribersQ = useSubscribers();
  const plansQ = useSubscriptionPlans();
  const activeQ = useUserActiveSubscription(userId);
  const grant = useGrantSubscription();

  const subscriber = subscribersQ.data?.find((item) => item.id === userId);
  const plans = offeredPlans(plansQ.data?.items ?? []);
  const plan = plans.find((item) => item.id === planId);
  const period = plan ? subscriptionPeriod(day, plan.durationInDays) : null;
  const current =
    activeQ.data && subscriptionPhase(activeQ.data) !== "expired" ? activeQ.data : null;
  const loadFailed = subscribersQ.isError || plansQ.isError;

  const term = search.trim().toLowerCase();
  const providerOptions = (subscribersQ.data ?? [])
    .map((item) => ({
      value: String(item.id),
      label: item.fullName ?? `#${item.id}`,
      description: [
        t(
          item.roleId === SALVAGE_ROLE_ID
            ? "superAdmin.subscriptions.types.scrap"
            : "superAdmin.subscriptions.types.workshop",
        ),
        item.phoneNumber,
      ]
        .filter(Boolean)
        .join(" · "),
    }))
    // The picked account stays listed so the trigger keeps showing its name.
    .filter(
      (option) =>
        !term ||
        option.value === String(userId) ||
        `${option.label} ${option.description}`.toLowerCase().includes(term),
    );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (userId === null || !plan || !period || grant.isPending) return;
    try {
      await grant.mutateAsync({ userId, subscriptionPlanId: plan.id, ...period });
      toast.success(t("superAdmin.subscriptions.grant.success"));
      onClose();
    } catch {
      // The reason is shown in the dialog.
    }
  };

  const errors = grant.isError ? financeServerMessages(grant.error) : [];

  return (
    <Dialog open onOpenChange={(open) => !open && !grant.isPending && onClose()}>
      <DialogContent className="sm:max-w-[480px]" dir={i18n.dir()}>
        <DialogHeader className="text-start sm:text-start">
          <DialogTitle>{t("superAdmin.subscriptions.grant.title")}</DialogTitle>
        </DialogHeader>
        {loadFailed ? (
          <div role="alert" className="space-y-3 text-sm">
            <p>{t("superAdmin.subscriptions.grant.loadFailed")}</p>
            <Button
              variant="outline"
              onClick={() => {
                void subscribersQ.refetch();
                void plansQ.refetch();
              }}
            >
              {t("common.retry")}
            </Button>
          </div>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="space-y-5">
            <div className="space-y-2">
              <Label>{t("superAdmin.subscriptions.grant.provider")}</Label>
              <Combobox
                options={providerOptions}
                value={userId === null ? null : String(userId)}
                onValueChange={(value) => setUserId(Number(value))}
                onSearchChange={setSearch}
                loading={subscribersQ.isPending}
                disabled={grant.isPending}
                placeholder={t("superAdmin.subscriptions.grant.providerPlaceholder")}
                searchPlaceholder={t("superAdmin.subscriptions.grant.providerSearch")}
                emptyText={t("superAdmin.subscriptions.grant.providerEmpty")}
              />
              {current && (
                <p className="text-xs text-[var(--color-muted)]">
                  {t("superAdmin.subscriptions.grant.current", {
                    plan: current.subscriptionPlanName ?? "—",
                    date: formatDate(current.endDate, i18n.language),
                  })}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>{t("superAdmin.subscriptions.grant.plan")}</Label>
              <Combobox
                options={plans.map((item) => ({
                  value: String(item.id),
                  label: item.name,
                  description: `${t("superAdmin.plans.durationDays", {
                    days: item.durationInDays,
                  })} · ${formatCurrency(item.totalPrice, i18n.language)}`,
                }))}
                value={planId === null ? null : String(planId)}
                onValueChange={(value) => setPlanId(Number(value))}
                loading={plansQ.isPending}
                disabled={grant.isPending}
                placeholder={t("superAdmin.subscriptions.grant.planPlaceholder")}
                searchPlaceholder={t("superAdmin.subscriptions.grant.planPlaceholder")}
                emptyText={t("superAdmin.plans.empty.title")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="grant-start">{t("superAdmin.subscriptions.columns.startDate")}</Label>
              <Input
                id="grant-start"
                type="date"
                required
                value={day}
                disabled={grant.isPending}
                onChange={(event) => setDay(event.target.value)}
              />
              {period && (
                <p className="text-xs text-[var(--color-muted)]">
                  {t("superAdmin.subscriptions.grant.endsOn", {
                    date: formatDate(period.endDate, i18n.language),
                  })}
                </p>
              )}
            </div>

            {subscriber?.roleId === SALVAGE_ROLE_ID && (
              <p
                role="note"
                className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-warning-500)]/40 bg-[var(--color-warning-50)] p-3 text-sm"
              >
                <Info
                  className="mt-0.5 size-4 shrink-0 text-[var(--color-warning-500)]"
                  aria-hidden
                />
                {t("superAdmin.subscriptions.grant.scrapNote")}
              </p>
            )}

            {grant.isError && (
              <div role="alert" className="text-sm text-[var(--color-danger-500)]">
                {(errors.length > 0 ? errors : [t("common.saveFailed")]).map((message) => (
                  <p key={message}>{message}</p>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[var(--color-divider)] pt-4">
              <Button type="button" variant="outline" onClick={onClose} disabled={grant.isPending}>
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                loading={grant.isPending}
                disabled={userId === null || !plan || !period}
              >
                {t("superAdmin.subscriptions.grant.submit")}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
