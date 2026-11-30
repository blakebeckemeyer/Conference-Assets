# Prague CI/CD Release Reviewer

Read-only Copilot Studio reviewer for the Power Conference Prague demo.

- **Cloud agent ID:** `d38a41d6-87a5-4ae2-93b1-f3ad2daefbe2`
- **Environment:** Power Platform COE (`189dcced-0800-e8db-839b-51937d3e2207`)
- **Invocation:** `review-release`
- **Status:** pushed and published
- **Authority:** advisory only; it cannot deploy, approve, publish, or modify environments

The Power Automate action sends these six fields:

```json
{
  "pipelineName": "Prague CICD Demo Pipeline",
  "stageRunId": "fe0fa07c-37e5-f111-84e8-7c1e52461511",
  "solutionName": "PragueCICDDemo",
  "sourceVersion": "1.0.0.3",
  "gitCommitUrl": "https://github.com/blakebeckemeyer/Conference-Assets/commit/3764181036ceffdd205e73270fd9ae72c9f96e10",
  "changeSummary": "Release evidence and a reviewable description of target wiring and risky changes."
}
```

It returns one JSON-compatible object with `decision`, `severity`, `reason`, `checks`, and `evidenceUrl`. Missing, malformed, sensitive, inconsistent, or incomplete evidence blocks the verdict.

The existing Prague Power Automate flow uses the connected `alm_praguereleasereviewer` connection reference. Agent failure, timeout, non-JSON output, or a `block` decision all route to stage status 30. A `pass` continues to the existing human approval.

The connector transport has been verified. Live agent execution currently requires Copilot Credits in the Power Platform COE environment; the smoke test reached the published agent and returned the environment's out-of-credits enforcement response.
