/**
 * @file Admin «الإعدادات»: platform identity and legal documents on
 * `/api/system-settings`, and the tow cancellation fee rates. The settings share
 * one form across their tabs, because the server replaces every text in a single
 * update. The rates have their own endpoint, so their tab sits outside that form
 * and works even when the settings cannot be read.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { useBeforeUnload, useBlocker, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useSystemSettingsQuery,
  useUpdateSystemSettingsMutation,
} from "@modules/settings/hooks/useSystemSettings";
import { changedTexts } from "@modules/settings/lib/systemSettings";
import { systemSettingsSchema } from "@modules/settings/schemas/systemSettings.schema";
import type { SettingsTexts, SystemSettings } from "@modules/settings/types";
import { TowTruckFeeRulesEditor } from "@modules/tow-truck/components/TowTruckFeeRulesEditor";
import { TowTruckFeeRulesList } from "@modules/tow-truck/components/TowTruckFeeRulesList";
import { useCanManageFeeRules } from "@modules/tow-truck/hooks/useCancellationFeeRules";
import { usePermissions } from "@shared/auth/usePermissions";
import { ErrorState } from "@shared/components/feedback/ErrorState";
import { PageLoader } from "@shared/components/feedback/PageLoader";
import { useToast } from "@shared/components/ui/toastContext";
import { AppError } from "@shared/types/api";
import { GeneralSettingsPanel } from "../components/settings/GeneralSettingsPanel";
import { LegalDocumentPanel } from "../components/settings/LegalDocumentPanel";

const DOCUMENTS = ["privacyPolicy", "termsAndConditions", "websiteConditions"] as const;
const FEES_TAB = "cancellationFees";
const TABS = ["general", ...DOCUMENTS, FEES_TAB] as const;
type SettingsTab = (typeof TABS)[number];

/** `resetOptions` below also applies to manual resets unless overridden. */
const REPLACE_EDITS = { keepDirtyValues: false };

/** The server's own reason for a refused save, when it gave one. */
function refusalReason(error: unknown): string | null {
  if (!(error instanceof AppError) || !error.status) return null;
  if (error.status < 400 || error.status >= 500) return null;
  if (error.errors?.length) return error.errors.join(" ");
  // axios's own English text stands in when the body has no message.
  return error.message.startsWith("Request failed") ? null : error.message;
}

interface SettingsFormProps {
  settings: SystemSettings;
  tab: SettingsTab;
  onOpenTab: (tab: SettingsTab) => void;
  onUnsavedChange: (key: string, unsaved: boolean) => void;
}

function SettingsForm({ settings, tab, onOpenTab, onUnsavedChange }: SettingsFormProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const canEdit = usePermissions().can("settings.edit");
  const { mutateAsync, isPending } = useUpdateSystemSettingsMutation();
  const [logo, setLogo] = useState<File | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const form = useForm<SettingsTexts>({
    resolver: zodResolver(systemSettingsSchema),
    defaultValues: settings.texts,
    // A background refresh must not wipe what the admin is typing.
    values: settings.texts,
    resetOptions: { keepDirtyValues: true },
  });
  const { isDirty, dirtyFields } = form.formState;
  const hasChanges = isDirty || logo !== null;
  const locked = isPending || !canEdit;

  const leaveWarning = hasChanges || isPending;
  useEffect(() => {
    onUnsavedChange("settings", leaveWarning);
    return () => onUnsavedChange("settings", false);
  }, [leaveWarning, onUnsavedChange]);

  const discard = () => {
    // No values: back to the last saved texts, even if the refresh after a save failed.
    form.reset(undefined, REPLACE_EDITS);
    setLogo(null);
    setSaveError(null);
  };

  const save = form.handleSubmit(
    async (values) => {
      setSaveError(null);
      try {
        await mutateAsync({ texts: changedTexts(values, dirtyFields), logo: logo ?? undefined });
        form.reset(values, REPLACE_EDITS);
        setLogo(null);
        toast.success(t("superAdmin.settings.saved"));
      } catch (error) {
        const reason = refusalReason(error) ?? t("superAdmin.settings.saveUnconfirmed");
        setSaveError(reason);
        // The message in the form is hidden if the admin moved to the fees tab.
        toast.error(reason);
      }
    },
    // Only the general fields have rules; show them if they are on a hidden tab.
    () => onOpenTab("general"),
  );

  return (
    <Form {...form}>
      {/* Hidden, not removed, on the fees tab: unsaved edits must survive. */}
      <form onSubmit={save} noValidate hidden={tab === FEES_TAB}>
        <Card className="p-4 sm:p-6">
          <TabsContent value="general">
            <GeneralSettingsPanel
              control={form.control}
              logoUrl={settings.logoUrl}
              logo={logo}
              onLogoChange={setLogo}
              disabled={locked}
            />
          </TabsContent>
          {DOCUMENTS.map((document) => (
            <TabsContent key={document} value={document}>
              <LegalDocumentPanel control={form.control} document={document} disabled={locked} />
            </TabsContent>
          ))}
          {saveError && (
            <p role="alert" className="text-sm text-[var(--color-danger-500)]">
              {saveError}
            </p>
          )}
          {canEdit && (
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--color-divider)] pt-4">
              {hasChanges && (
                <>
                  <p className="me-auto text-sm text-[var(--color-muted)]">
                    {t("superAdmin.settings.unsaved")}
                  </p>
                  <Button type="button" variant="outline" onClick={discard} disabled={isPending}>
                    {t("superAdmin.settings.discard")}
                  </Button>
                </>
              )}
              <Button type="submit" disabled={!hasChanges || isPending}>
                {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {t("common.save")}
              </Button>
            </div>
          )}
        </Card>
      </form>
    </Form>
  );
}

export function AdminSettingsHubPage() {
  const { t, i18n } = useTranslation();
  const { data, isPending, refetch } = useSystemSettingsQuery();
  const canEdit = usePermissions().can("settings.edit");
  const canManageFees = useCanManageFeeRules();
  const [searchParams, setSearchParams] = useSearchParams();
  const [unsaved, setUnsaved] = useState<Record<string, boolean>>({});

  const tabs = TABS.filter((value) => value !== FEES_TAB || canManageFees);
  const tab: SettingsTab = tabs.find((value) => value === searchParams.get("tab")) ?? "general";
  const openTab = (value: string) => setSearchParams({ tab: value }, { replace: true });

  // On a phone the strip scrolls, and a direct link may open a tab that is out of view.
  const tabStrip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabStrip.current
      ?.querySelector('[role="tab"][data-state="active"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab]);

  const reportUnsaved = useCallback(
    (key: string, value: boolean) =>
      setUnsaved((current) =>
        (current[key] ?? false) === value ? current : { ...current, [key]: value },
      ),
    [],
  );
  const hasUnsaved = Object.values(unsaved).some(Boolean);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsaved && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload(
    useCallback(
      (event) => {
        if (hasUnsaved) event.preventDefault();
      },
      [hasUnsaved],
    ),
  );

  return (
    <div className="min-w-0 space-y-5">
      <header>
        <h1 className="text-xl font-bold">{t("superAdmin.settings.title")}</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {t("superAdmin.settings.subtitle")}
        </p>
      </header>
      <Tabs dir={i18n.dir()} value={tab} onValueChange={openTab} className="gap-5">
        <div ref={tabStrip} className="overflow-x-auto pb-1">
          <TabsList className="bg-[var(--color-divider)]">
            {tabs.map((value) => (
              <TabsTrigger key={value} value={value} className="px-4">
                {t(`superAdmin.settings.tabs.${value}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {data ? (
          <SettingsForm
            settings={data}
            tab={tab}
            onOpenTab={openTab}
            onUnsavedChange={reportUnsaved}
          />
        ) : tab === FEES_TAB ? null : isPending ? (
          <PageLoader />
        ) : (
          <ErrorState onRetry={() => void refetch()} />
        )}
        {canManageFees && (
          // Kept mounted so typed rates survive a look at another tab.
          <TabsContent value={FEES_TAB} forceMount className="data-[state=inactive]:hidden">
            <Card className="gap-2 p-4 sm:p-6">
              <h2 className="font-bold">{t("towTruck.feeRulesTitle")}</h2>
              <p className="text-sm text-[var(--color-muted)]">
                {t("towTruck.feeRulesDescription")}
              </p>
              <div className="max-w-3xl">
                {canEdit ? (
                  <TowTruckFeeRulesEditor onUnsavedChange={reportUnsaved} />
                ) : (
                  <TowTruckFeeRulesList />
                )}
              </div>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      <Dialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => !open && blocker.reset?.()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("superAdmin.settings.leave.title")}</DialogTitle>
            <DialogDescription>{t("superAdmin.settings.leave.description")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => blocker.proceed?.()}>
              {t("superAdmin.settings.leave.confirm")}
            </Button>
            <Button onClick={() => blocker.reset?.()}>{t("superAdmin.settings.leave.stay")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
