# Prague 2026: Low-code CI/CD

Open `index.html` for the offline 60-minute, 25-slide audience deck. Use arrows, Page Up/Down, Space, Home/End, **P** for the separate presenter console and **F** for full screen. Share only the audience window; presenter notes and the timer belong on a private display. The deck uses local AIS assets and works without a build or network; the live-service and documentation links do require connectivity. It includes a speaker/contact QR introduction and a Sessionize feedback QR closing slide.

[Live demo run sheet](attendee-guide.html) records the verified baseline, environment links, stage sequence, pass criteria, fallback and the shared [live-demo completion plan](attendee-guide.html#live-demo-plan). The Power Platform demo now calls a published standard-harness Copilot Studio reviewer in Blake-DTW Innovation from the COE-hosted pre-deployment flow. Cross-environment transport, an approved payload, a rejected secret/schema payload, fail-closed handling and the existing human approval/gate path are verified. Managed solution 1.0.0.3, its release-check table and approval-guidance variable remain verified in the isolated test environment. The Fabric sequence below is also live and records real promotion, dependency validation and Python deployment evidence.

The Fabric demo is now live on a 60-day Microsoft-managed trial capacity in the
personal tenant. `Prague Dependency Demo` is versioned under
`fabric-demo/Prague Dependency Demo.DataPipeline`, promoted from DEV workspace
`5636e08d-7543-4c45-9366-ffdd5dee0fb2` to TEST workspace
`f5337ef0-3bbe-4ae2-a293-49028c04068a`, and has completed real runs in both.
The deployment plan now contains two groups and two verification-action slots:
deploy `Prague Deployment Verification`, then deploy `Prague Dependency Demo`
with a pre- and post-deployment verification run. The dependency edge requires
`Generate upstream token` to succeed before the
downstream token validation; an invalid or out-of-order token takes the explicit
`PRAGUE_DEPENDENCY_OUT_OF_ORDER` failure path. The demo now records three
separate, real mechanisms: direct Fabric REST, a DEV→TEST deployment pipeline
orchestrated by a preview deployment plan, and the official `fabric-cicd` Python
REST automation package. The deployment plan orders the existing pipeline
operation; it does not replace it. See `fabric-demo/evidence.json` for exact
pipeline, stage, plan, operation, item, and job IDs.

## Local checks

```powershell
node --check .\Prague-November-2026\deck.js
node --check .\Prague-November-2026\presenter.js
node .\Prague-November-2026\check-deck.mjs
.\Prague-November-2026\fabric-demo\Verify-PragueFabricDemo.ps1
```

Before presenting, rehearse the full route with the actual tenant accounts and rerun the verification commands. Never use a fallback or recording as if a live action occurred.
