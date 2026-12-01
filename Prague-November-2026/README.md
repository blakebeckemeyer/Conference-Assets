# Prague 2026: Low-code CI/CD

Open `index.html` for the offline 60-minute, 25-slide audience deck. Use arrows, Page Up/Down, Space, Home/End, **P** for the separate presenter console and **F** for full screen. Share only the audience window; presenter notes and the timer belong on a private display. The deck uses local AIS assets and works without a build or network; the live-service and documentation links do require connectivity. It includes a speaker/contact QR introduction and a Sessionize feedback QR closing slide.

[Live demo run sheet](attendee-guide.html) records the verified baseline, environment links, stage sequence, pass criteria, fallback and the shared [live-demo completion plan](attendee-guide.html#live-demo-plan). The real Power Platform demo has native Git history, a release-check table, an isolated pipeline and a previously approved managed deployment. `Blake Dev` is at 1.0.0.3 while the test sandbox remains at 1.0.0.2, creating a deliberate promotion-and-verification moment for the talk. The deck now defines the missing Power Automate extension that must be built and verified before presenting. Its Fabric sequence covers preview deployment plans and a separate live-demo build requirement rather than implying an existing deployment.

The Fabric demo is now live on a 60-day Microsoft-managed trial capacity in the
personal tenant. `Prague Dependency Demo` is versioned under
`fabric-demo/Prague Dependency Demo.DataPipeline`, promoted from DEV workspace
`5636e08d-7543-4c45-9366-ffdd5dee0fb2` to TEST workspace
`f5337ef0-3bbe-4ae2-a293-49028c04068a`, and has completed real runs in both.
The dependency edge requires `Generate upstream token` to succeed before the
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

Before presenting, complete the live-demo plan and rehearse the full route with the actual tenant accounts. Never use a fallback or recording as if a live action occurred.
