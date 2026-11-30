# Prague DTW Reviewer

Standard-harness Copilot Studio release reviewer used by the Prague Power Platform CI/CD demo.

- **Agent ID:** `b3dc21b5-fc74-42d5-a62b-bd11348e2690`
- **Environment:** Blake-DTW Innovation (`428fc189-ef8f-e8ff-bfc1-ac1aadb32905`)
- **Schema:** `catmgr_PragueDTWReviewerStandard`
- **Status:** published
- **Invocation:** Microsoft Copilot Studio `Execute Agent and wait`

The COE-hosted Prague pipeline flow calls this agent cross-environment because Blake-DTW Innovation already has usable Copilot Credits. The agent is read-only and returns JSON. The flow treats `reviewReviewStatus: Approved` or `reviewStatus: Approved` as pass; any rejection, malformed response, timeout, or unavailable agent rejects the stage.

Verified smoke runs:

- Pass run `08584055447851729083882841478CU00`: clean 1.0.0.3 payload returned approved JSON.
- Block run `08584055446093121361094453850CU24`: missing version, secret value, and destructive schema change returned rejected JSON with reasons.

The production flow still requires human approval after the agent passes, then calls Dataverse `UpdatePreDeploymentStepStatus`.
