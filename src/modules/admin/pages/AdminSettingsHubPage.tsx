/**
 * @file Admin «الإعدادات»: platform identity and legal documents on
 * `/api/system-settings`. One form across the tabs, because the server
 * replaces every text in a single update.
 */
import { useCallback, useState } from "react";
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
import { usePermissions } from "@shared/auth/usePermissions";
import { ErrorState } from "@shared/components/feedback/ErrorState";
import { PageLoader } from "@shared/components/feedback/PageLoader";
import { useToast } from "@shared/components/ui/toastContext";
import { AppError } from "@shared/types/api";
import { GeneralSettingsPanel } from "../components/settings/GeneralSettingsPanel";
import { LegalDocumentPanel } from "../components/settings/LegalDocumentPanel";

const DOCUMENTS = ["privacyPolicy", "termsAndConditions", "websiteConditions"] as const;
const TABS = ["general", ...DOCUMENTS] as const;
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

function SettingsForm({ settings }: { settings: SystemSettings }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const canEdit = usePermissions().can("settings.edit");
  const { mutateAsync, isPending } = useUpdateSystemSettingsMutation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [logo, setLogo] = useState<File | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const tab: SettingsTab = TABS.find((value) => value === searchParams.get("tab")) ?? "general";
  const openTab = (value: string) => setSearchParams({ tab: value }, { replace: true });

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

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (hasChanges || isPending) && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload(
    useCallback(
      (event) => {
        if (hasChanges || isPending) event.preventDefault();
      },
      [hasChanges, isPending],
    ),
  );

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
        setSaveError(refusalReason(error) ?? t("superAdmin.settings.saveUnconfirmed"));
      }
    },
    // Only the general fields have rules; show them if they are on a hidden tab.
    () => openTab("general"),
  );

  return (
    <>
      <Form {...form}>
        <form onSubmit={save} noValidate>
          <Tabs dir={i18n.dir()} value={tab} onValueChange={openTab} className="gap-5">
            <div className="overflow-x-auto pb-1">
              <TabsList className="bg-[var(--color-divider)]">
                {TABS.map((value) => (
                  <TabsTrigger key={value} value={value} className="px-4">
                    {t(`superAdmin.settings.tabs.${value}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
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
                  <LegalDocumentPanel
                    control={form.control}
                    document={document}
                    disabled={locked}
                  />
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
                      <Button
                        type="button"
                        variant="outline"
                        onClick={discard}
                        disabled={isPending}
                      >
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
          </Tabs>
        </form>
      </Form>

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
    </>
  );
}

export function AdminSettingsHubPage() {
  const { t } = useTranslation();
  const { data, isPending, refetch } = useSystemSettingsQuery();

  return (
    <div className="min-w-0 space-y-5">
      <header>
        <h1 className="text-xl font-bold">{t("superAdmin.settings.title")}</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {t("superAdmin.settings.subtitle")}
        </p>
      </header>
      {data ? (
        <SettingsForm settings={data} />
      ) : isPending ? (
        <PageLoader />
      ) : (
        <ErrorState onRetry={() => void refetch()} />
      )}
    </div>
  );
}
