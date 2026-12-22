/**
 * @file Layer 1 engine (logic half) — RHF+Zod form wired to the provider
 * signup mutation. The backend issues no token on register, so submit →
 * create → /login with the new email prefilled. Swagger lists an
 * email verification step for dealers only; if the backend still rejects a
 * workshop/scrap login as unverified, LoginPage opens the verify panel.
 */

import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { useToast } from "@shared/components/ui/toastContext";
import { useRegisterProviderMutation } from "../hooks/useAuthMutations";
import type { ProviderRegisterConfig, ProviderRegisterFormValues } from "./config/types";

export function useRegisterProviderForm(config: ProviderRegisterConfig) {
  const { t } = useTranslation();
  const toast = useToast();
  const mutation = useRegisterProviderMutation();
  const navigate = useNavigate();

  const form = useForm<ProviderRegisterFormValues>({
    resolver: zodResolver(config.schema),
    defaultValues: {
      type: config.type,
      companyName: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
      termsOfServiceAccepted: false,
    },
    mode: "onSubmit",
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const res = await mutation.mutateAsync({
        providerType: config.type,
        companyName: values.companyName,
        email: values.email,
        phone: values.phone,
        password: values.password,
        confirmPassword: values.confirmPassword,
        termsOfServiceAccepted: values.termsOfServiceAccepted,
      });
      toast.success(t("auth.providerSignup.createdToast"));
      navigate("/login", {
        replace: true,
        state: { registeredEmail: res.email || values.email },
      });
    } catch (err) {
      toast.error(
        t("auth.providerSignup.createFailed"),
        err instanceof Error ? err.message : undefined,
      );
    }
  });

  return { form, onSubmit, isSubmitting: mutation.isPending };
}
