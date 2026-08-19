---
name: prepare-mobile-game-launch
description: Audit and prepare a mobile game for App Store and Google Play testing or release across quality, devices, performance, privacy, billing, ads, age rating, metadata, review notes, rollout, monitoring, and rollback. Use for alpha, beta, soft-launch, submission, rejection remediation, or launch readiness.
---

# Prepare Mobile Game Launch

Treat store rules as volatile. Refresh official Apple and Google documentation for the target date, regions, account, audience, SDKs, and business model.

1. Freeze build identity, source revision, environment, identifiers, signing, and backend configuration.
2. Build a risk-based device matrix across OS, form factor, GPU tier, memory, aspect ratio, locale, network, storage, thermal state, and interruptions.
3. Verify install/update, first run, permissions, offline/reconnect, resume, saves, recovery, billing, ads, refunds, and deletion flows that apply.
4. Measure startup, frame pacing, memory, battery/thermal behavior, size, crashes, and ANRs against budgets.
5. Audit privacy, data safety, tracking consent, age rating, children, UGC, licensed content, contests, and regions.
6. Validate honest metadata, gameplay media, localization, URLs, review access, reviewer notes, and purchase visibility.
7. Use testing tracks or TestFlight; review automated and real-device evidence.
8. Define staged rollout, dashboards, alerts, support, rollback, and hotfix path.
9. Monitor conversion, retention, crashes, reviews, refunds, and economy after release.

Use `references/launch-checklist.md`. Report passed, failed, blocked, not applicable, and unverified separately.
