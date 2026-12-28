# PERFORMANCE.md — measured facts and the loading standard

Measured 2026-12-28 on `main` @ 4723765. Lab numbers: Chromium, 5 Mbps, 150 ms
latency, 4x slower CPU, stand-in API, median of 3. Compare them with each other
only; they are not field data.

## Skeleton standard

- One token, `--dur-shimmer` in `globals.css` (2s), drives every skeleton:
  `ProviderSkeleton`, `Skeleton` / `animate-pulse`, the tow queue and onboarding.
  Never write a duration in a component.
- The sweep gradient is 200% wide, so the keyframe must span exactly 200%
  (-100% → 100%). It used to span 400%: two sweeps per cycle, so the 1.6s token
  really looked like 0.8s.
- Skeletons stop under `prefers-reduced-motion`.

## Where the time goes

| Finding | Evidence | Owner |
| --- | --- | --- |
| Hashed `/assets/*` are served with `max-age=0`, so every visit asks the host about every file again | live headers; repeat visit, first paint 2.7s → 0.7s and content 4.1s → 2.0s (dealer) with a one-year immutable header and the same build | Render dashboard |
| The API sends no `Access-Control-Max-Age`, so browsers repeat the CORS preflight (one extra round trip) before calls | live `OPTIONS /api/Orders` | backend |
| Fixed: `WorkshopGuard` / `ScrapGuard` held every page behind `GET /provider/me`, which the backend does not have (live 404). Only sessions without a stored provider type still ask | scrap content about 0.2s faster without the wait | done 2026-12-28 |
| Both languages load for everyone: 117 kB gzip of translations | build output | frontend, sensitive area |
| Backend answer time itself is fine: about 0.16s on an open connection | live GET of public services and brands | — |

JS heap after visiting each dashboard's pages with empty data: 8–9 MB.
