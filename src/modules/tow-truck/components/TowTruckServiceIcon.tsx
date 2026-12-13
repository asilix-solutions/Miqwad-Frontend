/**
 * @file TowTruckServiceIcon.tsx
 * @description Service pins from the Figma «towing icons» component
 * (file nyDHvMMyddJ3MAQCaud9An): the outer pin and the InterCity arrow are the
 * designer's exported paths. Colour follows `currentColor` so the theme owns it.
 * Unknown service falls back to a neutral help icon.
 */
import { CircleHelp } from "lucide-react";

type Service = "intracity" | "intercity" | "unknown";

const PIN =
  "M15.663 0.502C15.739 0.502 15.815 0.502 15.893 0.502C18.467 0.512 20.848 1.101 23.103 2.349C23.164 2.382 23.225 2.415 23.288 2.45C24.215 2.957 25.002 3.556 25.789 4.256C25.86 4.314 25.931 4.373 26.004 4.434C28.748 6.714 30.452 10.372 30.856 13.858C31.133 17.357 30.028 20.425 28.475 23.513C28.432 23.598 28.432 23.598 28.389 23.685C27.706 25.04 27.01 26.388 26.212 27.68C26.057 27.931 25.904 28.183 25.752 28.436C23.869 31.53 21.796 34.512 19.65 37.431C19.592 37.51 19.535 37.588 19.475 37.67C19.296 37.914 19.116 38.158 18.937 38.402C18.882 38.476 18.828 38.551 18.772 38.627C18.095 39.542 17.481 40.36 16.293 40.577C15.267 40.657 14.452 40.518 13.648 39.857C13.179 39.388 12.802 38.848 12.416 38.311C12.264 38.099 12.111 37.888 11.957 37.678C11.747 37.391 11.539 37.104 11.331 36.816C11.127 36.534 10.921 36.253 10.715 35.973C9.911 34.882 9.155 33.763 8.406 32.635C8.259 32.416 8.112 32.197 7.965 31.978C7.019 30.583 6.116 29.159 5.261 27.707C5.218 27.634 5.175 27.561 5.131 27.486C2.269 22.615 -0.479 17.443 0.999 11.669C2.024 7.848 4.552 4.566 7.963 2.545C10.352 1.176 12.906 0.495 15.663 0.502ZM6.646 8.164C4.595 10.669 3.808 13.729 4.041 16.918C4.355 19.481 5.485 21.751 7.275 23.608C7.353 23.689 7.43 23.769 7.509 23.852C7.59 23.929 7.671 24.006 7.755 24.085C7.817 24.146 7.879 24.207 7.943 24.27C10.102 26.315 13.168 27.32 16.12 27.252C18.811 27.095 21.369 26.15 23.391 24.371C23.459 24.316 23.526 24.261 23.596 24.205C24.15 23.752 24.586 23.219 25.022 22.655C25.079 22.581 25.136 22.508 25.195 22.432C27.012 19.985 27.762 16.893 27.346 13.886C26.846 10.801 25.147 7.965 22.596 6.122C17.462 2.523 10.748 3.571 6.646 8.164Z";

const ARROW =
  "M14.824 6.522C15.194 5.788 16.242 5.788 16.611 6.522L23.472 20.159C23.873 20.956 23.11 21.838 22.264 21.558L16.032 19.494C15.828 19.426 15.607 19.426 15.403 19.494L9.171 21.558C8.325 21.838 7.562 20.956 7.963 20.159L14.824 6.522Z";

export function TowTruckServiceIcon({
  service,
  className,
}: {
  service: Service;
  className?: string;
}) {
  if (service === "unknown") return <CircleHelp className={className} aria-hidden="true" />;
  return (
    <svg viewBox="0 0 32 41" fill="none" className={className} aria-hidden="true" focusable="false">
      <path d={PIN} fill="currentColor" />
      {service === "intercity" ? (
        <path d={ARROW} fill="currentColor" />
      ) : (
        // TODO(design): replace with the exported «داخل المدينة» inner glyph once the
        // full icon group (not only its outer Vector) is exported from Figma.
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10.4 21.2V11.6L15.7 8.4L21 11.6V21.2Z" />
          <path d="M13.4 13.6V18.6M15.7 13.6V18.6M18 13.6V18.6" />
          <path d="M9.2 21.2H22.2" />
        </g>
      )}
    </svg>
  );
}
