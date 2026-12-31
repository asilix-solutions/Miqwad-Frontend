/**
 * @file One legal document, edited side by side in both languages.
 */
import { Controller, useWatch, type Control } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { SettingsDocument, SettingsTexts } from "@modules/settings/types";
import { LegalTextEditor } from "./LegalTextEditor";

const LANGUAGES = [
  { language: "Ar", dir: "rtl", locale: "ar-SA-u-ca-gregory-nu-latn" },
  { language: "En", dir: "ltr", locale: "en" },
] as const;

interface Props {
  control: Control<SettingsTexts>;
  document: SettingsDocument;
  disabled: boolean;
}

export function LegalDocumentPanel({ control, document, disabled }: Props) {
  const { t } = useTranslation();
  const [websiteNameAr, websiteNameEn, supportEmail] = useWatch({
    control,
    name: ["websiteNameAr", "websiteNameEn", "supportEmail"],
  });
  const names = { Ar: websiteNameAr, En: websiteNameEn };

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-sm text-[var(--color-muted)]">
        <p>{t("superAdmin.settings.editor.intro")}</p>
        <p>{t(`superAdmin.settings.editor.emptyNote.${document}`)}</p>
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {LANGUAGES.map(({ language, dir, locale }) => {
          const label = t(`superAdmin.settings.editor.text${language}`);
          const month = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
          return (
            <div key={language} className="min-w-0 space-y-2">
              <p className="text-sm font-medium">{label}</p>
              <Controller
                control={control}
                name={`${document}${language}`}
                render={({ field }) => (
                  <LegalTextEditor
                    value={field.value}
                    onChange={field.onChange}
                    dir={dir}
                    label={label}
                    disabled={disabled}
                    values={{
                      WebsiteName: names[language],
                      SupportEmail: supportEmail,
                      LastUpdated: month.format(new Date()),
                    }}
                  />
                )}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
