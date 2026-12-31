/**
 * @file One legal document in both languages, with a preview per language.
 */
import { useState } from "react";
import { Controller, useWatch, type Control } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Eye, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fillPlaceholders } from "@modules/settings/lib/systemSettings";
import type { SettingsDocument, SettingsTexts } from "@modules/settings/types";

const PLACEHOLDERS = [
  { token: "{{WebsiteName}}", label: "superAdmin.settings.documents.placeholderName" },
  { token: "{{SupportEmail}}", label: "superAdmin.settings.documents.placeholderEmail" },
  { token: "{{LastUpdated}}", label: "superAdmin.settings.documents.placeholderDate" },
] as const;

interface EditorProps {
  control: Control<SettingsTexts>;
  document: SettingsDocument;
  language: "Ar" | "En";
  disabled: boolean;
}

function DocumentEditor({ control, document, language, disabled }: EditorProps) {
  const { t } = useTranslation();
  const [previewing, setPreviewing] = useState(false);
  const name = `${document}${language}` as const;
  const [content, websiteName, supportEmail] = useWatch({
    control,
    name: [name, `websiteName${language}`, "supportEmail"],
  });
  const dir = language === "Ar" ? "rtl" : "ltr";
  const label = t(`superAdmin.settings.documents.text${language}`);
  const month = new Intl.DateTimeFormat(language === "Ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en", {
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={name}>{label}</Label>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!content.trim()}
          onClick={() => setPreviewing((value) => !value)}
        >
          {previewing ? (
            <Pencil className="size-4" aria-hidden />
          ) : (
            <Eye className="size-4" aria-hidden />
          )}
          {t(
            previewing
              ? "superAdmin.settings.documents.edit"
              : "superAdmin.settings.documents.preview",
          )}
        </Button>
      </div>
      {previewing && content.trim() ? (
        // Empty `sandbox`: the document renders, its scripts never run.
        <iframe
          sandbox=""
          title={label}
          className="h-[28rem] w-full rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-white"
          srcDoc={`<!doctype html><html dir="${dir}"><body style="font-family:system-ui,sans-serif;line-height:1.7;margin:16px">${fillPlaceholders(
            content,
            { websiteName, supportEmail, lastUpdated: month },
          )}</body></html>`}
        />
      ) : (
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <Textarea
              {...field}
              id={name}
              dir={dir}
              disabled={disabled}
              className="field-sizing-fixed h-[28rem] resize-y leading-relaxed"
            />
          )}
        />
      )}
    </div>
  );
}

interface Props {
  control: Control<SettingsTexts>;
  document: SettingsDocument;
  disabled: boolean;
}

export function LegalDocumentPanel({ control, document, disabled }: Props) {
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <div className="space-y-2 text-sm text-[var(--color-muted)]">
        <p>{t(`superAdmin.settings.documents.emptyNote.${document}`)}</p>
        <p>{t("superAdmin.settings.documents.formatNote")}</p>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {PLACEHOLDERS.map(({ token, label }) => (
            <li key={token}>
              <code dir="ltr" className="text-[var(--color-ink-body)]">
                {token}
              </code>{" "}
              {t(label)}
            </li>
          ))}
        </ul>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <DocumentEditor control={control} document={document} language="Ar" disabled={disabled} />
        <DocumentEditor control={control} document={document} language="En" disabled={disabled} />
      </div>
    </div>
  );
}
