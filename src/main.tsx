import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { mockModeEnabled } from "@shared/config/mockMode";
import { installLatinDigits } from "@app/latinDigits";
import "./index.css";

// Western digits in every dashboard, Arabic included — before anything formats.
installLatinDigits();

// `DEV` is a build-time constant, so production builds drop the mock handlers.
if (import.meta.env.DEV && mockModeEnabled) {
  const { installMocks } = await import("@shared/mocks/server");
  installMocks();
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("#root element not found");

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
