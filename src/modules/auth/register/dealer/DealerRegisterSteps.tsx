/**
 * @file The step bodies of the dealer form, shared by the public signup
 * wizard and the admin "Add dealer" page. Each reads the wizard's RHF
 * context; navigation lives in the page (DealerWizardActions).
 *
 * `variant="admin"`: no password fields (the backend emails the dealer a
 * set-password link), phone optional, no terms checkbox.
 */

import type { ReactNode } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { BadgeCheck, CircleSlash, MapPin, Pencil } from "lucide-react";
import { cn } from "@shared/lib/utils";
import { registerFieldErrorText } from "../components/registerFieldStyles";
import {
  DealerDigitsInput,
  DealerIbanInput,
  DealerPasswordInput,
  DealerPhoneInput,
  DealerTextInput,
} from "./DealerInputs";
import {
  DEALER_LIMITS,
  TAX_STATUS_NOT_REGISTERED,
  TAX_STATUS_REGISTERED,
  type DealerRegisterFormValues,
} from "./dealerRegisterSchema";
import { composeNationalAddress, formatIbanForDisplay } from "./dealerRegisterFormat";
import type { DealerWizard } from "./useDealerWizard";

const K = "auth.dealerSignup";

export type DealerFormVariant = "signup" | "admin";

export function DealerAccountStep({ variant = "signup" }: { variant?: DealerFormVariant }) {
  const { t } = useTranslation();
  const isAdmin = variant === "admin";
  return (
    <div className="space-y-[var(--space-4)]">
      <DealerTextInput
        name="fullName"
        label={t(`${K}.account.fullName`)}
        placeholder={t(
          isAdmin ? "admin.addDealer.fullNamePlaceholder" : `${K}.account.fullNamePlaceholder`,
        )}
        autoComplete={isAdmin ? "off" : "name"}
        maxLength={DEALER_LIMITS.fullName}
      />
      <DealerTextInput
        name="email"
        type="email"
        label={t("auth.providerSignup.emailLabel")}
        placeholder={t(
          isAdmin ? "admin.addDealer.emailPlaceholder" : "auth.providerSignup.emailPlaceholder",
        )}
        hint={t(isAdmin ? "admin.addDealer.emailHint" : `${K}.account.emailHint`)}
        autoComplete={isAdmin ? "off" : "email"}
        maxLength={DEALER_LIMITS.email}
      />
      <DealerPhoneInput label={t("auth.phoneLabel")} optional={isAdmin} />
      {!isAdmin && (
        <>
          <DealerPasswordInput
            name="password"
            label={t("auth.providerSignup.passwordLabel")}
            placeholder={t("auth.providerSignup.passwordPlaceholder")}
            showStrength
          />
          <DealerPasswordInput
            name="confirmPassword"
            label={t("auth.register.confirmPasswordLabel")}
            placeholder={t("auth.register.confirmPasswordPlaceholder")}
          />
        </>
      )}
      <DealerTextInput
        name="identityNumber"
        label={t(`${K}.account.identityNumber`)}
        placeholder={t(`${K}.account.identityNumberPlaceholder`)}
        optional
        maxLength={DEALER_LIMITS.identityNumber}
      />
    </div>
  );
}

export function DealerBusinessStep({
  onTaxStatusChange,
}: {
  onTaxStatusChange: DealerWizard["setTaxStatus"];
}) {
  const { t } = useTranslation();
  const { control, formState } = useFormContext<DealerRegisterFormValues>();
  const taxStatus = useWatch({ control, name: "taxRegistrationStatus" });
  const taxError = registerFieldErrorText(formState.errors.taxRegistrationStatus, t);

  const options = [
    {
      value: TAX_STATUS_REGISTERED,
      icon: BadgeCheck,
      label: t(`${K}.business.taxRegistered`),
      desc: t(`${K}.business.taxRegisteredDesc`),
    },
    {
      value: TAX_STATUS_NOT_REGISTERED,
      icon: CircleSlash,
      label: t(`${K}.business.taxNotRegistered`),
      desc: t(`${K}.business.taxNotRegisteredDesc`),
    },
  ] as const;

  return (
    <div className="space-y-[var(--space-4)]">
      <DealerTextInput
        name="companyName"
        label={t(`${K}.business.companyName`)}
        placeholder={t(`${K}.business.companyNamePlaceholder`)}
        autoComplete="organization"
        maxLength={DEALER_LIMITS.companyName}
      />
      <DealerDigitsInput
        name="commercialRegister"
        length={10}
        label={t(`${K}.business.commercialRegister`)}
        placeholder={t(`${K}.business.commercialRegisterPlaceholder`)}
        hint={t(`${K}.business.commercialRegisterHint`)}
      />

      <fieldset>
        <legend
          id="dealer-taxRegistrationStatus"
          className="txt-caption font-main mb-[var(--space-2)] block text-start font-[var(--fw-ibm-medium)] text-[#0F1222]"
        >
          {t(`${K}.business.taxStatus`)}
        </legend>
        <Controller
          control={control}
          name="taxRegistrationStatus"
          render={({ field }) => (
            <div
              role="radiogroup"
              aria-labelledby="dealer-taxRegistrationStatus"
              aria-invalid={taxError ? true : undefined}
              className="grid grid-cols-2 gap-[var(--space-3)]"
            >
              {options.map(({ value, icon: Icon, label, desc }, index) => {
                const selected = taxStatus === value;
                return (
                  <label
                    key={value}
                    className={cn(
                      "relative flex cursor-pointer flex-col gap-1 rounded-[var(--radius-md)] bg-white p-[var(--space-3)] ring-1 transition-all duration-200",
                      "focus-within:ring-2 focus-within:ring-[var(--color-brand-orange)]/40",
                      selected
                        ? "bg-[var(--color-brand-orange)]/[0.04] ring-2 ring-[var(--color-brand-orange)]"
                        : taxError
                          ? "ring-[#E3460F]/40"
                          : "ring-[#ECECF1] hover:ring-[#7A7E95]/40",
                    )}
                  >
                    <input
                      ref={index === 0 ? field.ref : undefined}
                      type="radio"
                      name={field.name}
                      value={value}
                      checked={selected}
                      onBlur={field.onBlur}
                      onChange={() => onTaxStatusChange(value)}
                      className="sr-only"
                    />
                    <Icon
                      size={20}
                      className={selected ? "text-[var(--color-brand-orange)]" : "text-[#7A7E95]"}
                      aria-hidden
                    />
                    <span className="txt-caption font-main font-[var(--fw-ibm-semibold)] text-[#0F1222]">
                      {label}
                    </span>
                    <span className="font-main text-xs leading-snug text-[#7A7E95]">{desc}</span>
                  </label>
                );
              })}
            </div>
          )}
        />
        {taxError && (
          <p
            role="alert"
            className="txt-caption font-main mt-[var(--space-1)] text-start text-[#E3460F]"
          >
            {taxError}
          </p>
        )}
      </fieldset>

      {taxStatus === TAX_STATUS_REGISTERED && (
        <DealerDigitsInput
          name="vatNumber"
          length={15}
          label={t(`${K}.business.vatNumber`)}
          placeholder={t(`${K}.business.vatNumberPlaceholder`)}
          hint={t(`${K}.business.vatNumberHint`)}
        />
      )}
    </div>
  );
}

export function DealerAddressStep() {
  const { t } = useTranslation();
  const { control } = useFormContext<DealerRegisterFormValues>();
  const [buildingNumber, street, district, city, postalCode, additionalNumber] = useWatch({
    control,
    name: ["buildingNumber", "street", "district", "city", "postalCode", "additionalNumber"],
  });
  const hasAny = [buildingNumber, street, district, city, postalCode, additionalNumber].some((v) =>
    v.trim(),
  );

  return (
    <div className="space-y-[var(--space-4)]">
      <div className="grid grid-cols-2 gap-[var(--space-3)]">
        <DealerTextInput
          name="city"
          label={t(`${K}.address.city`)}
          placeholder={t(`${K}.address.cityPlaceholder`)}
          autoComplete="address-level2"
          maxLength={DEALER_LIMITS.city}
        />
        <DealerTextInput
          name="district"
          label={t(`${K}.address.district`)}
          placeholder={t(`${K}.address.districtPlaceholder`)}
          autoComplete="address-level3"
          maxLength={DEALER_LIMITS.district}
        />
      </div>
      <DealerTextInput
        name="street"
        label={t(`${K}.address.street`)}
        placeholder={t(`${K}.address.streetPlaceholder`)}
        autoComplete="address-line1"
        maxLength={DEALER_LIMITS.street}
      />
      <div className="grid grid-cols-3 gap-[var(--space-3)]">
        <DealerDigitsInput
          name="buildingNumber"
          length={4}
          label={t(`${K}.address.buildingNumber`)}
          placeholder="0000"
        />
        <DealerDigitsInput
          name="postalCode"
          length={5}
          label={t(`${K}.address.postalCode`)}
          placeholder="00000"
        />
        <DealerDigitsInput
          name="additionalNumber"
          length={4}
          label={t(`${K}.address.additionalNumber`)}
          placeholder="0000"
        />
      </div>
      <p className="txt-caption font-main text-start text-[#7A7E95]">
        {t(`${K}.address.digitsHint`)}
      </p>

      {/* Live preview of the address string the backend composes and stores. */}
      <div
        className="rounded-[var(--radius-md)] bg-white p-[var(--space-3)] ring-1 ring-[#ECECF1]"
        aria-live="polite"
      >
        <p className="txt-caption font-main flex items-center gap-1.5 font-[var(--fw-ibm-medium)] text-[#7A7E95]">
          <MapPin size={14} aria-hidden />
          {t(`${K}.address.previewLabel`)}
        </p>
        <p
          dir="rtl"
          lang="ar"
          className={cn(
            "txt-body font-main mt-1 text-right",
            hasAny ? "text-[#0F1222]" : "text-[#7A7E95]",
          )}
        >
          {hasAny
            ? composeNationalAddress({
                buildingNumber,
                street,
                district,
                city,
                postalCode,
                additionalNumber,
              })
            : t(`${K}.address.previewEmpty`)}
        </p>
      </div>
    </div>
  );
}

export function DealerBankStep() {
  const { t } = useTranslation();
  return (
    <div className="space-y-[var(--space-4)]">
      <DealerTextInput
        name="bankName"
        label={t(`${K}.bank.bankName`)}
        placeholder={t(`${K}.bank.bankNamePlaceholder`)}
        maxLength={DEALER_LIMITS.bankName}
      />
      <DealerTextInput
        name="bankAccountHolderName"
        label={t(`${K}.bank.holderName`)}
        placeholder={t(`${K}.bank.holderNamePlaceholder`)}
        hint={t(`${K}.bank.holderNameHint`)}
        maxLength={DEALER_LIMITS.bankAccountHolderName}
      />
      <DealerIbanInput label={t(`${K}.bank.iban`)} hint={t(`${K}.bank.ibanHint`)} />
    </div>
  );
}

interface ReviewRow {
  label: string;
  value: string;
  ltr?: boolean;
  /** Long values (the composed address) get their own line under the label. */
  stacked?: boolean;
}

function ReviewSection({
  title,
  rows,
  onEdit,
}: {
  title: string;
  rows: ReviewRow[];
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="rounded-[var(--radius-md)] bg-white p-[var(--space-4)] ring-1 ring-[#ECECF1]">
      <div className="mb-[var(--space-2)] flex items-center justify-between gap-2">
        <h4 className="txt-body font-main font-[var(--fw-ibm-semibold)] text-[#0F1222]">{title}</h4>
        <button
          type="button"
          onClick={onEdit}
          className="txt-caption font-main inline-flex items-center gap-1 rounded-[var(--radius-xs)] font-[var(--fw-ibm-medium)] text-[var(--color-brand-orange)] hover:underline focus-visible:ring-2 focus-visible:ring-[var(--color-brand-orange)]/40 focus-visible:outline-none"
          aria-label={`${t(`${K}.review.edit`)} — ${title}`}
        >
          <Pencil size={14} aria-hidden />
          {t(`${K}.review.edit`)}
        </button>
      </div>
      <dl className="space-y-1.5">
        {rows.map((row) =>
          row.stacked ? (
            <div key={row.label}>
              <dt className="txt-caption font-main text-[#7A7E95]">{row.label}</dt>
              <dd
                className="txt-caption font-main mt-0.5 break-words text-[#0F1222]"
                dir="rtl"
                lang="ar"
              >
                {row.value || "—"}
              </dd>
            </div>
          ) : (
            <div key={row.label} className="flex items-start justify-between gap-3">
              <dt className="txt-caption font-main shrink-0 text-[#7A7E95]">{row.label}</dt>
              <dd
                className="txt-caption font-main min-w-0 text-end break-words text-[#0F1222]"
                dir={row.ltr ? "ltr" : undefined}
              >
                {row.value || "—"}
              </dd>
            </div>
          ),
        )}
      </dl>
    </section>
  );
}

export function DealerReviewStep({
  onEdit,
  children,
}: {
  onEdit: (step: number) => void;
  /** Rendered under the summary (e.g. the signup terms checkbox). */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { control } = useFormContext<DealerRegisterFormValues>();
  const v = useWatch({ control });
  const s = (value: string | undefined) => (value ?? "").trim();
  const registered = v.taxRegistrationStatus === TAX_STATUS_REGISTERED;

  return (
    <div className="space-y-[var(--space-3)]">
      <ReviewSection
        title={t(`${K}.steps.account`)}
        onEdit={() => onEdit(0)}
        rows={[
          { label: t(`${K}.account.fullName`), value: s(v.fullName) },
          { label: t("auth.providerSignup.emailLabel"), value: s(v.email), ltr: true },
          {
            label: t("auth.phoneLabel"),
            value: v.phone ? `${t("auth.countryCode")} ${v.phone}` : "",
            ltr: true,
          },
          { label: t(`${K}.account.identityNumber`), value: s(v.identityNumber) },
        ]}
      />
      <ReviewSection
        title={t(`${K}.steps.business`)}
        onEdit={() => onEdit(1)}
        rows={[
          { label: t(`${K}.business.companyName`), value: s(v.companyName) },
          { label: t(`${K}.business.commercialRegister`), value: s(v.commercialRegister) },
          {
            label: t(`${K}.business.taxStatus`),
            value: registered
              ? t(`${K}.business.taxRegistered`)
              : v.taxRegistrationStatus === TAX_STATUS_NOT_REGISTERED
                ? t(`${K}.business.taxNotRegistered`)
                : "",
          },
          ...(registered ? [{ label: t(`${K}.business.vatNumber`), value: s(v.vatNumber) }] : []),
        ]}
      />
      <ReviewSection
        title={t(`${K}.steps.address`)}
        onEdit={() => onEdit(2)}
        rows={[
          {
            label: t(`${K}.address.previewLabel`),
            stacked: true,
            value: composeNationalAddress({
              buildingNumber: s(v.buildingNumber),
              street: s(v.street),
              district: s(v.district),
              city: s(v.city),
              postalCode: s(v.postalCode),
              additionalNumber: s(v.additionalNumber),
            }),
          },
        ]}
      />
      <ReviewSection
        title={t(`${K}.steps.bank`)}
        onEdit={() => onEdit(3)}
        rows={[
          { label: t(`${K}.bank.bankName`), value: s(v.bankName) },
          { label: t(`${K}.bank.holderName`), value: s(v.bankAccountHolderName) },
          { label: t(`${K}.bank.iban`), value: formatIbanForDisplay(v.iban ?? ""), ltr: true },
        ]}
      />

      {children}
    </div>
  );
}

export function DealerTermsCheckbox() {
  const { t } = useTranslation();
  const { register, formState } = useFormContext<DealerRegisterFormValues>();
  const termsError = registerFieldErrorText(formState.errors.termsOfServiceAccepted, t);
  return (
    <div className="pt-[var(--space-2)]">
      <label
        htmlFor="dealer-termsOfServiceAccepted"
        className="flex cursor-pointer items-start gap-2"
      >
        <input
          id="dealer-termsOfServiceAccepted"
          type="checkbox"
          aria-invalid={termsError ? true : undefined}
          className="mt-0.5 h-4 w-4 shrink-0 rounded-[var(--radius-xs)] border-[#ECECF1] accent-[var(--color-brand-orange)]"
          {...register("termsOfServiceAccepted")}
        />
        <span className="txt-caption font-main text-[#0F1222]">
          {t("auth.register.termsLabel")}{" "}
          <span className="font-[var(--fw-ibm-semibold)] text-[var(--color-brand-orange)] underline">
            {t("auth.register.termsLink")}
          </span>
        </span>
      </label>
      {termsError && (
        <p
          role="alert"
          className="txt-caption font-main mt-[var(--space-1)] text-start text-[#E3460F]"
        >
          {termsError}
        </p>
      )}
    </div>
  );
}

/** Renders the body of the wizard's current step. */
export function DealerStepBody({
  wizard,
  variant = "signup",
}: {
  wizard: DealerWizard;
  variant?: DealerFormVariant;
}) {
  switch (wizard.stepKey) {
    case "account":
      return <DealerAccountStep variant={variant} />;
    case "business":
      return <DealerBusinessStep onTaxStatusChange={wizard.setTaxStatus} />;
    case "address":
      return <DealerAddressStep />;
    case "bank":
      return <DealerBankStep />;
    case "review":
      return (
        <DealerReviewStep onEdit={wizard.jumpTo}>
          {variant === "signup" && <DealerTermsCheckbox />}
        </DealerReviewStep>
      );
  }
}
