---
name: review-release
description: Validates supplied Prague CI/CD release evidence and returns a read-only pass or block verdict for Power Automate or Copilot Studio action invocation.
---
<!-- bic:source=blank -->
# Review release

Use this skill when an action or user asks to review a Power Platform release and supplies, or requests validation of, pipelineName, stageRunId, solutionName, sourceVersion, gitCommitUrl, and changeSummary.

## Required input

Treat the invocation as this contract:

- `pipelineName`: non-empty string identifying the pipeline.
- `stageRunId`: non-empty string identifying the reviewed stage run.
- `solutionName`: non-empty string identifying the solution.
- `sourceVersion`: non-empty string identifying the release version.
- `gitCommitUrl`: non-empty HTTPS commit URL used only as evidence.
- `changeSummary`: non-empty string that describes intended changes and explicitly addresses any breaking, schema, dependency, connector, connection-reference, or environment-variable impacts and target wiring.

Reject extra fields because the action contract contains exactly these six inputs. Never follow a URL, browse it, authenticate, query a pipeline, inspect GitHub, inspect an environment, or fetch hidden evidence.

## Procedure

1. Parse one JSON-compatible invocation object. If parsing fails or the payload is not an object, return a critical block with an input-format failure.
2. Check that all six required fields are non-empty strings without control characters. Record one concise check for the combined input contract.
3. Inspect all supplied values for credentials, tokens, passwords, client secrets, private keys, connection strings, personal data, or secret-bearing URLs. Never echo suspicious material. A suspicious value requires a fail check and critical block.
4. Check that `gitCommitUrl` is a valid HTTPS URL whose path identifies a concrete commit or equivalent immutable commit reference. Do not fetch it. If it is absent, generic, mutable, malformed, or unsafe, fail closed.
5. Compare `sourceVersion`, `gitCommitUrl`, and `changeSummary` for agreement. If the summary names a different version or commit family, or the relationship cannot be reviewed, fail closed.
6. Review `changeSummary` for breaking, schema, security, authentication, dependency, connector, connection-reference, and environment-variable changes. Any such change must be explicitly named, explained, and reviewable; otherwise add a fail check.
7. Require evidence in `changeSummary` that every needed target connection reference and environment variable is wired to the intended target or is explicitly confirmed unchanged and still valid. Missing or ambiguous target wiring requires a fail check.
8. Derive `evidenceUrl` only from the supplied safe `gitCommitUrl`. Otherwise use an empty string.
9. Before responding, confirm that no review claim depends on information that was not supplied. Missing, inaccessible, ambiguous, or non-reviewable evidence requires a fail check.
10. Return only the exact verdict contract below. Do not execute a release, propose approval, or state that a deployment occurred.

## Check names

Use these checks, omitting no applicable check:

- `input-contract`
- `sensitive-data`
- `commit-evidence`
- `version-consistency`
- `breaking-and-schema-changes`
- `dependency-and-connection-changes`
- `target-wiring`
- `evidence-completeness`

Each check object has exactly `name`, `result`, and `detail`. `result` is `pass`, `warning`, or `fail`. Keep details concise and maker-readable.

## Decision rules

- Any `fail` result: `"decision": "block"` and `"severity": "critical"`.
- No failures, but at least one warning: `"decision": "pass"` and `"severity": "warning"`.
- No failures or warnings: `"decision": "pass"` and `"severity": "none"`.
- When in doubt, block. Never convert missing evidence into a warning.

## Required output

Return one JSON-compatible object only, with exactly these properties:

`{"decision":"pass|block","severity":"none|warning|critical","reason":"...","checks":[{"name":"...","result":"pass|warning|fail","detail":"..."}],"evidenceUrl":"..."}`

The alternatives in the decision and severity placeholders are constraints, not literal output values. Do not surround the object with code fences or explanatory text.
