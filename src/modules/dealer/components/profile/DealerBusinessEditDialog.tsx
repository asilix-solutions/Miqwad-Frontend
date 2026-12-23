/**
 * @file DealerBusinessEditDialog.tsx
 *
 * Edits one section of the dealer's business record (business & VAT,
 * national address or payout bank), or all three when the account has no
 * record yet. The fields are the registration wizard's own, so labels, hints
 * and rules match what the dealer saw at signup.
 *
 * The backend saves the record as a whole and refuses it if any section is
 * invalid. Stored values it would refuse are therefore listed under
 * "also needed", so one save fixes everything instead of failing on a field
 * the dealer can't see.
 *
 * Changing the payout account asks for a confirmation with the new details.
 */

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  FormProvider,
  useForm,
  useFormContext,
  useWatch,
  type FieldError,
  type Resolver,
} from "react-hook-form";
import { toNestErrors } from "@hookform/resolvers";
import { ArrowRight, Info, Loader2, MapPin, Save, TriangleAlert } from "lucide-react";
import { useToast } from "@shared/components/ui/toastContext";
import { ProviderDialog, ProviderInput } from "@shared/provider-ui";
import { ProviderServiceSaveErrorBanner } from "@shared/provider-services/components/ProviderServiceSaveErrorBanner";
import type { ProviderServiceSaveError } from "@shared/provider-services/lib/saveError";
import { AddressMapPicker } from "@modules/addresses/components/AddressMapPicker";
import { accountBtnPrimary, accountBtnSecondary } from "@modules/profile/components/accountButtons";
import {
  DealerAddressStep,
  DealerBankStep,
  DealerBusinessStep,
} from "@modules/auth/register/dealer/DealerRegisterSteps";
import {
  DealerDigitsInput,
  DealerIbanInput,
  DealerTextInput,
} from "@modules/auth/register/dealer/DealerInputs";
import {
  DEALER_LIMITS,
  TAX_STATUS_NOT_REGISTERED,
} from "@modules/auth/register/dealer/dealerRegisterSchema";
import { formatIbanForDisplay } from "@modules/auth/register/dealer/dealerRegisterFormat";
import type { TaxRegistrationStatus } from "@modules/auth/types";
import { useSaveDealerBusinessProfile } from "../../hooks/useSaveDealerBusinessProfile";
import {
  BUSINESS_SECTIONS,
  businessChanges,
  businessFieldErrors,
  changesPayoutAccount,
  invalidBusinessFields,
  resolveBusinessSaveError,
  sectionFields,
  SHORT_NUMBER_MAX,
  toBusinessEditValues,
  type BusinessChanges,
  type BusinessEditValues,
  type BusinessFieldName,
  type BusinessSectionKey,
} from "../../lib/businessProfileEdit";
import type { DealerBusinessProfile } from "../../types";
import { ProfileField } from "./ProfileSection";

const SIGNUP = "auth.dealerSignup";

/** Where the map opens when the dealer adds a location for the first time. */
const RIYADH_CENTER = { latitude: 24.7136, longitude: 46.6753 };

const resolver: Resolver<BusinessEditValues> = (values, _context, options) => {
  const flat: Record<string, FieldError> = {};
  for (const [field, message] of Object.entries(businessFieldErrors(values))) {
    flat[field] = { type: "validate", message };
  }
  return Object.keys(flat).length === 0
    ? { values, errors: {} }
    : { values: {}, errors: toNestErrors(flat, options) };
};

/**
 * The confirmation is shorter than the form, so the second click of a double
 * click on "Save" lands on the backdrop or on "Confirm". Both ignore it.
 */
const DOUBLE_CLICK_MS = 500;

interface DealerBusinessEditDialogProps {
  /** The section being edited; `"all"` adds the record of an account without one. */
  section: BusinessSectionKey | "all";
  business: DealerBusinessProfile | null;
  onClose: () => void;
}

export function DealerBusinessEditDialog({
  section,
  business,
  onClose,
}: DealerBusinessEditDialogProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const mutation = useSaveDealerBusinessProfile();
  const formId = useId();

  // Snapshot from opening time: a background refetch must not reset the form
  // or change what counts as the dealer's own edit.
  const [initial] = useState(() => toBusinessEditValues(business));
  const sections = section === "all" ? BUSINESS_SECTIONS : [section];
  const ownFields = sections.flatMap((key) => [...sectionFields(key)]);

  // Fields of other sections that block the save (stored invalid, or refused by the server).
  const [extraFields, setExtraFields] = useState<BusinessFieldName[]>(() =>
    invalidBusinessFields(initial).filter((field) => !ownFields.includes(field)),
  );
  const [saveError, setSaveError] = useState<ProviderServiceSaveError | null>(null);
  const [pendingChanges, setPendingChanges] = useState<BusinessChanges | null>(null);
  const confirmShownAt = useRef(0);
  const isDoubleClick = () => Date.now() - confirmShownAt.current < DOUBLE_CLICK_MS;

  const form = useForm<BusinessEditValues>({
    resolver,
    defaultValues: initial,
    mode: "onTouched",
  });

  // Point at stored values the backend refuses from the start. A new record
  // is simply empty, so nothing is flagged there until the dealer types.
  useEffect(() => {
    if (section === "all") return;
    const invalid = invalidBusinessFields(initial);
    if (invalid.length > 0) void form.trigger(invalid);
  }, [form, initial, section]);

  const setTaxStatus = useCallback(
    (status: TaxRegistrationStatus) => {
      form.setValue("taxRegistrationStatus", status, { shouldDirty: true, shouldValidate: true });
      if (status === TAX_STATUS_NOT_REGISTERED) form.clearErrors("vatNumber");
    },
    [form],
  );

  const save = (changes: BusinessChanges) => {
    setSaveError(null);
    mutation.mutate(changes, {
      onSuccess: () => {
        toast.success(t("accountProfile.saveSuccess"));
        onClose();
      },
      onError: (error) => {
        const { banner, fieldErrors } = resolveBusinessSaveError(error);
        setPendingChanges(null);
        setSaveError(banner);
        setExtraFields((current) => [
          ...new Set([
            ...current,
            ...fieldErrors.map((e) => e.field).filter((field) => !ownFields.includes(field)),
          ]),
        ]);
        for (const { field, message } of fieldErrors) {
          form.setError(field, { type: "server", message });
        }
      },
    });
  };

  const onSubmit = (values: BusinessEditValues) => {
    const changes = businessChanges(initial, values);
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    if (business && changesPayoutAccount(changes)) {
      setSaveError(null);
      confirmShownAt.current = Date.now();
      setPendingChanges(changes);
      return;
    }
    save(changes);
  };

  const { isPending } = mutation;
  const sectionTitle = section === "all" ? "" : t(`${SIGNUP}.steps.${section}`);
  const title = pendingChanges
    ? t("dealer.profile.confirmBankTitle")
    : section === "all"
      ? t("dealer.profile.addBusiness")
      : t("dealer.profile.editSectionTitle", { section: sectionTitle });

  return (
    <ProviderDialog
      open
      onOpenChange={(open) => {
        if (open || isPending || isDoubleClick()) return;
        // Dismissing the confirmation returns to the form with the edits intact.
        if (pendingChanges) setPendingChanges(null);
        else onClose();
      }}
      title={title}
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={() => (pendingChanges ? setPendingChanges(null) : onClose())}
            disabled={isPending}
            className={accountBtnSecondary}
          >
            {pendingChanges && <ArrowRight className="h-4 w-4 ltr:rotate-180" aria-hidden />}
            {t(pendingChanges ? `${SIGNUP}.back` : "common.cancel")}
          </button>
          <button
            key={pendingChanges ? "confirm" : "save"}
            type={pendingChanges ? "button" : "submit"}
            form={pendingChanges ? undefined : formId}
            onClick={pendingChanges ? () => !isDoubleClick() && save(pendingChanges) : undefined}
            disabled={isPending}
            className={accountBtnPrimary}
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Save className="h-4 w-4" aria-hidden />
            )}
            {t(pendingChanges ? "dealer.profile.confirmSave" : "common.save")}
          </button>
        </>
      }
    >
      <FormProvider {...form}>
        {pendingChanges ? (
          <PayoutAccountConfirmation current={initial} next={form.getValues()} />
        ) : (
          <form
            id={formId}
            onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
            noValidate
            className="space-y-5"
          >
            {saveError && <ProviderServiceSaveErrorBanner error={saveError} />}
            {sections.map((key) => (
              <FieldPanel
                key={key}
                title={section === "all" ? t(`${SIGNUP}.steps.${key}`) : undefined}
              >
                {key === "business" && <DealerBusinessStep onTaxStatusChange={setTaxStatus} />}
                {key === "address" && (
                  <>
                    <DealerAddressStep />
                    <LocationFields />
                  </>
                )}
                {key === "bank" && <DealerBankStep />}
              </FieldPanel>
            ))}
            {extraFields.length > 0 && (
              <FieldPanel
                title={t("dealer.profile.alsoNeededTitle")}
                hint={t("dealer.profile.alsoNeededHint")}
              >
                <ExtraFields fields={extraFields} onTaxStatusChange={setTaxStatus} />
              </FieldPanel>
            )}
          </form>
        )}
      </FormProvider>
    </ProviderDialog>
  );
}

/** Tinted panel: the signup inputs are borderless white and need a tinted background. */
function FieldPanel({
  title,
  hint,
  children,
}: {
  title?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-[var(--radius-md)] bg-[var(--color-app-bg)] p-4">
      {title && (
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[var(--color-ink-body)]">{title}</h3>
          {hint && (
            <p className="flex items-start gap-1.5 text-xs text-[var(--color-muted)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {hint}
            </p>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

/** Short address and map pin: optional, and not part of the signup form. */
function LocationFields() {
  const { t } = useTranslation();
  const { register, control, setValue } = useFormContext<BusinessEditValues>();
  const [latitude, longitude] = useWatch({ control, name: ["latitude", "longitude"] });

  const setLocation = (lat: number, lng: number) => {
    setValue("latitude", lat, { shouldDirty: true });
    setValue("longitude", lng, { shouldDirty: true });
  };

  return (
    <>
      <ProviderInput
        id="dealer-shortNumber"
        dir="ltr"
        className="rtl:text-right"
        label={`${t("dealer.profile.shortNumber")} (${t(`${SIGNUP}.optional`)})`}
        placeholder="RRRD2929"
        maxLength={SHORT_NUMBER_MAX}
        {...register("shortNumber")}
      />
      {latitude !== null && longitude !== null ? (
        <AddressMapPicker latitude={latitude} longitude={longitude} onChange={setLocation} />
      ) : (
        <button
          type="button"
          onClick={() => setLocation(RIYADH_CENTER.latitude, RIYADH_CENTER.longitude)}
          className={accountBtnSecondary}
        >
          <MapPin className="h-4 w-4" aria-hidden />
          {t("dealer.profile.addLocation")}
        </button>
      )}
    </>
  );
}

const DIGIT_FIELDS = {
  commercialRegister: { length: 10, group: "business" },
  vatNumber: { length: 15, group: "business" },
  buildingNumber: { length: 4, group: "address" },
  postalCode: { length: 5, group: "address" },
  additionalNumber: { length: 4, group: "address" },
} as const;

const TEXT_FIELDS = {
  companyName: `${SIGNUP}.business.companyName`,
  city: `${SIGNUP}.address.city`,
  district: `${SIGNUP}.address.district`,
  street: `${SIGNUP}.address.street`,
  bankName: `${SIGNUP}.bank.bankName`,
  bankAccountHolderName: `${SIGNUP}.bank.holderName`,
} as const;

/** The blocking fields of the sections the dealer did not open. */
function ExtraFields({
  fields,
  onTaxStatusChange,
}: {
  fields: readonly BusinessFieldName[];
  onTaxStatusChange: (status: TaxRegistrationStatus) => void;
}) {
  const { t } = useTranslation();
  // The tax status choice only makes sense with the VAT number next to it.
  const wholeBusiness = fields.includes("taxRegistrationStatus");
  const single = wholeBusiness
    ? fields.filter((field) => !sectionFields("business").includes(field))
    : fields;

  return (
    <>
      {wholeBusiness && <DealerBusinessStep onTaxStatusChange={onTaxStatusChange} />}
      {single.map((field) => {
        if (field === "taxRegistrationStatus") return null;
        if (field === "iban") {
          return (
            <DealerIbanInput
              key={field}
              label={t(`${SIGNUP}.bank.iban`)}
              hint={t(`${SIGNUP}.bank.ibanHint`)}
            />
          );
        }
        if (field in DIGIT_FIELDS) {
          const name = field as keyof typeof DIGIT_FIELDS;
          const { length, group } = DIGIT_FIELDS[name];
          return (
            <DealerDigitsInput
              key={name}
              name={name}
              length={length}
              label={t(`${SIGNUP}.${group}.${name}`)}
            />
          );
        }
        const name = field as keyof typeof TEXT_FIELDS;
        return (
          <DealerTextInput
            key={name}
            name={name}
            label={t(TEXT_FIELDS[name])}
            maxLength={DEALER_LIMITS[name]}
          />
        );
      })}
    </>
  );
}

/** Last look at the payout account before it replaces the current one. */
function PayoutAccountConfirmation({
  current,
  next,
}: {
  current: BusinessEditValues;
  next: BusinessEditValues;
}) {
  const { t } = useTranslation();
  const ibanChanged = current.iban !== next.iban;
  return (
    <div className="space-y-4">
      <p
        role="status"
        className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-warning-500)] bg-[var(--color-warning-50)] p-3 text-sm text-[var(--color-ink-body)]"
      >
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {t("dealer.profile.confirmBankHint")}
      </p>
      <dl className="space-y-4 rounded-[var(--radius-md)] bg-[var(--color-app-bg)] p-4">
        <ProfileField label={t(`${SIGNUP}.bank.bankName`)} value={next.bankName} />
        <ProfileField label={t(`${SIGNUP}.bank.holderName`)} value={next.bankAccountHolderName} />
        {ibanChanged && current.iban.length > 2 && (
          <ProfileField
            label={t("dealer.profile.currentIban")}
            value={formatIbanForDisplay(current.iban)}
            ltr
          />
        )}
        <ProfileField
          label={t(ibanChanged ? "dealer.profile.newIban" : `${SIGNUP}.bank.iban`)}
          value={formatIbanForDisplay(next.iban)}
          ltr
        />
      </dl>
    </div>
  );
}
