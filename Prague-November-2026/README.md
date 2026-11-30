# Prague 2026: Low-code CI/CD

Open `index.html` for the offline 60-minute, 25-slide audience deck. Use arrows, Page Up/Down, Space, Home/End, **P** for the separate presenter console and **F** for full screen. Share only the audience window; presenter notes and the timer belong on a private display. The deck uses local AIS assets and works without a build or network; the live-service and documentation links do require connectivity. It includes a speaker/contact QR introduction and a Sessionize feedback QR closing slide.

[Live demo run sheet](attendee-guide.html) records the verified baseline, environment links, stage sequence, pass criteria, fallback and the shared [live-demo completion plan](attendee-guide.html#live-demo-plan). The Power Platform demo now calls a published standard-harness Copilot Studio reviewer in Blake-DTW Innovation from the COE-hosted pre-deployment flow. Cross-environment transport, an approved payload, a rejected secret/schema payload, fail-closed handling and the existing human approval/gate path are verified. Managed solution 1.0.0.3, its release-check table and approval-guidance variable remain verified in the isolated test environment. The Fabric sequence still covers preview deployment plans and a separate live-demo build requirement rather than implying an existing deployment.

## Local checks

```powershell
node --check .\Prague-November-2026\deck.js
node --check .\Prague-November-2026\presenter.js
node .\Prague-November-2026\check-deck.mjs
```

Before presenting, complete the live-demo plan and rehearse the full route with the actual tenant accounts. Never use a fallback or recording as if a live action occurred.
