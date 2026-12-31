/**
 * @file Platform names, support email and logo.
 */
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Controller, type Control } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormControl, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { SettingsTexts } from "@modules/settings/types";

const MAX_LOGO_MB = 5;

const FIELDS = [
  { name: "websiteNameAr", dir: "rtl", type: "text" },
  { name: "websiteNameEn", dir: "ltr", type: "text" },
  { name: "supportEmail", dir: "ltr", type: "email" },
] as const;

const LOGO_CLASS = "max-h-full max-w-full object-contain";

/** Shows a picked file before it is uploaded. */
function PickedLogo({ file, alt }: { file: File; alt: string }) {
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (imageRef.current) imageRef.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={imageRef} alt={alt} className={LOGO_CLASS} />;
}

interface Props {
  control: Control<SettingsTexts>;
  logoUrl: string | null;
  logo: File | null;
  onLogoChange: (logo: File | null) => void;
  disabled: boolean;
}

export function GeneralSettingsPanel({ control, logoUrl, logo, onLogoChange, disabled }: Props) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  const pickLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setLogoError(t("superAdmin.settings.logo.invalidType"));
    } else if (file.size > MAX_LOGO_MB * 1024 * 1024) {
      setLogoError(t("superAdmin.settings.logo.tooLarge", { size: MAX_LOGO_MB }));
    } else {
      setLogoError(null);
      onLogoChange(file);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-40 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface-2)] p-2">
          {logo ? (
            <PickedLogo file={logo} alt={t("superAdmin.settings.logo.label")} />
          ) : logoUrl ? (
            <img src={logoUrl} alt={t("superAdmin.settings.logo.label")} className={LOGO_CLASS} />
          ) : (
            <span className="text-xs text-[var(--color-muted)]">
              {t("superAdmin.settings.logo.none")}
            </span>
          )}
        </div>
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium">{t("superAdmin.settings.logo.label")}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
            >
              <ImagePlus className="size-4" aria-hidden />
              {t(
                logo || logoUrl
                  ? "superAdmin.settings.logo.replace"
                  : "superAdmin.settings.logo.upload",
              )}
            </Button>
            {logo && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  setLogoError(null);
                  onLogoChange(null);
                }}
              >
                {t("superAdmin.settings.logo.undo")}
              </Button>
            )}
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            {logo ? logo.name : t("superAdmin.settings.logo.hint", { size: MAX_LOGO_MB })}
          </p>
          {logoError && (
            <p role="alert" className="text-xs text-[var(--color-danger-500)]">
              {logoError}
            </p>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={pickLogo}
          className="hidden"
          tabIndex={-1}
          aria-hidden
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {FIELDS.map(({ name, dir, type }) => (
          <Controller
            key={name}
            control={control}
            name={name}
            render={({ field, fieldState }) => (
              <FormItem>
                <FormLabel htmlFor={name}>{t(`superAdmin.settings.fields.${name}`)}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    id={name}
                    type={type}
                    dir={dir}
                    disabled={disabled}
                    aria-invalid={fieldState.invalid}
                  />
                </FormControl>
                <FormMessage>
                  {fieldState.error?.message && t(fieldState.error.message)}
                </FormMessage>
              </FormItem>
            )}
          />
        ))}
      </div>
    </div>
  );
}
