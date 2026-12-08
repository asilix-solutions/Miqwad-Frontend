---
description: Run every tow-truck offline regression script and compare with the known baseline
---

Run from the repo root:

```bash
npm run typecheck
for f in scripts/check-tow*.cjs; do
  if node "$f" > /tmp/tow-check.log 2>&1; then echo "PASS $f"; else echo "FAIL $f"; grep -m2 -E "AssertionError|FAIL" /tmp/tow-check.log; fi
done
```

Compare the result with the table in `docs/ai/TOW_TRUCK_KNOWN_ISSUES.md` (T-1).
Report only differences: newly failing scripts (regressions) and newly passing
ones (update the table in the same PR). These scripts are offline source checks;
they do not prove rendering or live backend behaviour.
