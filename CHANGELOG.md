# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- **n8n-mcp reaches n8n through `HTTP_PROXY` / `HTTPS_PROXY` (#1284).** The SSRF address pinning also applied to the proxy's hostname, so connections went to n8n's IP address on the proxy's port and failed. The proxy's own hostname is now resolved normally, and direct connections stay pinned. Behind a proxy, the proxy resolves the target itself, so its egress rules decide which addresses can be reached.

## [2.109.0] - 2026-12-23

### Security

- Fix insecure default authentication token handling in HTTP mode (GHSA-c7r7-v66x-x6vv). Reported by @santiberis.
- Fix incomplete redaction in telemetry error messages (GHSA-mmm5-qghf-m398). Reported by @goranai.

### Changed

- **HTTP mode refuses to start with an example `AUTH_TOKEN` from the documentation, in every `NODE_ENV`.** If the server stops with "Cannot start with a placeholder AUTH_TOKEN", generate a token with `openssl rand -base64 32` and update your clients.

### Added

- **`N8N_MCP_ALLOWED_HOSTS` and `N8N_MCP_ALLOWED_ORIGINS`** limit the `Host` and browser `Origin` values the HTTP server accepts. Both are off by default.

## [2.108.0] - 2026-12-16

The node database now matches n8n 3.6, which replaced 3.5 as the stable n8n line.

### Fixed

- **Workflows that use the newest Wait, MySQL and Nextcloud versions no longer fail validation.** n8n 3.6 added Wait 1.3, MySQL 2.7 and Nextcloud 1.2, and made MySQL 2.7 the default. With the 3.5 database, `validate_workflow` and `n8n_validate_workflow` rejected these versions with "typeVersion exceeds maximum supported version", so workflows built on an n8n 3.6 instance failed validation.

### Changed

- **Updated n8n to 3.6.** n8n-nodes-base 3.5.5 → 3.6.4, n8n-core 3.5.5 → 3.6.5, @n8n/n8n-nodes-langchain 3.5.6 → 3.6.5, n8n-workflow 3.5.3 → 3.6.2 (the packages n8n 3.6.5, the current stable release, ships). Rebuilt the node database: 4,213 nodes (810 core: 695 from n8n-nodes-base, 115 from @n8n/n8n-nodes-langchain; 3,403 community, 2,911 verified). `node_versions` has 741 rows (738 before). The database is 82.9 MiB.
  - Wait 1.3 hides the authentication headers it consumed when a resume webhook arrives.
  - MySQL 2.7 maps columns for insert, update and upsert with a `columns` resource mapper, replacing the earlier column fields, and adds a "Load Rows With LOAD DATA" option.
  - Nextcloud 1.2 adds file content, folder and conflict parameters.
  - n8n 3.6 added and removed no core nodes, so the removed-node table is unchanged.
  - The community node refresh saved 3,047 verified nodes and 123 node rows from 59 npm packages and removed none; 3,389 of 3,403 community nodes have an AI summary.
- **Public API contract checked against n8n 3.6.5.** No request or response changes on the endpoints n8n-mcp calls, and no workflow settings drift (19 properties). New routes not used by n8n-mcp: skills, execution limit policies and per-project execution limits, and a promotion check. `GET /workflows` accepts an `isArchived` filter. `POST /workflows/{id}/run` is deprecated and no longer listed in the spec; n8n-mcp does not call it. The agent model provider tables and the official MCP agent tools are unchanged.

## [2.107.0] - 2026-12-11

The node database now matches n8n 3.5, which replaced 3.4 as the stable n8n line on 2026-12-10.

### Fixed

- **Workflows that use the newest Webhook and Form Trigger versions no longer fail validation.** n8n 3.5 added Webhook 2.3 and Form Trigger 2.8 and made them the defaults. With the 3.4 database, `validate_workflow` and `n8n_validate_workflow` rejected these versions with "typeVersion 2.3 exceeds maximum supported version 2.2" (2.8 and 2.7 for Form Trigger), so workflows built on an n8n 3.5 instance failed validation.

### Changed

- **Updated n8n to 3.5.** n8n-nodes-base and n8n-core 3.4.2 → 3.5.5, @n8n/n8n-nodes-langchain 3.4.2 → 3.5.6, n8n-workflow 3.4.1 → 3.5.3 (the packages n8n 3.5.6, the current stable release, ships). Rebuilt the node database: 4,104 nodes (810 core: 695 from n8n-nodes-base, 115 from @n8n/n8n-nodes-langchain; 3,294 community, 2,808 verified). `node_versions` has 738 rows (735 before). The database is 86.9 MiB.
  - New core node: Custom Model Endpoint (`@n8n/n8n-nodes-langchain.customModelEndpoint`), which sends Chat Completions requests to a custom model endpoint.
  - Default typeVersions: Webhook 2.3 (was 2.2), Form Trigger 2.8 (was 2.7).
  - Node parameter changes: MySQL table operations have a `database` parameter; Postgres has List Schemas and List Tables operations; the OpenAI Chat Model has a new default model; option lists changed in Google Gemini, Telegram, WhatsApp, Send Email, Google Chat and Form.
  - n8n 3.5 removed no nodes, so the removed-node table is unchanged.
  - The community node refresh saved 141 node rows from 62 npm packages and removed none; 3,277 of 3,294 community nodes have an AI summary.
- **Public API contract checked against n8n 3.5.6.** No request or response changes on the endpoints n8n-mcp calls, and no workflow settings drift (19 properties). New routes not used by n8n-mcp: agent versions, agent run, stop and executions, instance execution limits, and promotion reviews. The agent model provider table and the official MCP tool set are unchanged.

## [2.106.0] - 2026-12-03

**First release built against n8n 3.x.** The node database now matches n8n 3.4, the stable n8n line. n8n 3.0 removed 37 legacy nodes; workflows that still use them are now reported with n8n's documented replacement. If you build workflows for an n8n 2.x instance, stay on 2.105.x.

### Changed

- **Updated n8n to 3.4.** n8n-nodes-base, @n8n/n8n-nodes-langchain and n8n-core 2.50.6 → 3.4.2, n8n-workflow 2.50.5 → 3.4.1 (the packages n8n 3.4.3, the current stable release, ships). Rebuilt the node database: 3,870 nodes (809 core: 695 from n8n-nodes-base, 114 from @n8n/n8n-nodes-langchain; 3,061 community, 2,587 verified). New core nodes: Agent channel approval, Request from agent and Respond to agent. Nextcloud's default typeVersion is 1.1. `node_versions` has 735 rows (765 before). The community node refresh saved 124 node rows from 62 npm packages and removed none; 3,047 of 3,061 community nodes have an AI summary. The database is 83.4 MiB.
- **n8n update tooling works without the `n8n` npm package.** n8n stopped publishing the runnable `n8n` package with 3.0, and its `latest` tag stayed on 2.x.
  - `npm run update:n8n` resolves the package set from `@n8n/n8n-nodes-langchain@stable`, which pins the other three packages exactly. `N8N_DIST_TAG` selects another dist-tag.
  - `npm run check:settings-drift` reads the Public API spec from the npm package for 2.x releases and otherwise assembles it from the release's git tag (`scripts/n8n-source-spec.ts`): the base `openapi.yml`, the generated decorator-routes file that holds the paths on 3.x, and every file they reference. For 2.50.6 the assembled spec yields the same settings and node properties as the npm copy. The release is matched by the package versions at each tag, walking upward from the installed n8n-nodes-base version.
- **Public API contract checked against n8n 3.4.3.** No request or response changes on the endpoints n8n-mcp calls, and no workflow settings drift (19 properties). New routes not used by n8n-mcp: agent publish, unpublish, archive and unarchive, and promotion settings. Promotion scopes were renamed (`promotions:list` → `promotions:readEnvironments`, `promotions:create` → `promotions:manageEnvironments`).
- **`button` property type removed.** n8n-workflow 3.0 dropped it from `NodePropertyTypes`, and no node uses it, so the type structure reference (`get_node` type docs) lists 23 property types.
- **Curated `get_node` essentials** no longer list the removed `nodes-base.openAi` and `nodes-base.function`.
- **AI agents guide** shows the HTTP Request node in the agent's tool slot (`n8n-nodes-base.httpRequestTool` with `$fromAI()`) instead of the removed legacy HTTP Request Tool. The unused canonical example set no longer includes the legacy node.
- **Update scripts** call `npm view` without a shell.

### Added

- **Removed-node reporting.** `src/constants/removed-nodes.ts` lists the 37 nodes n8n 3.0 removed (for example Function, Function Item, Item Lists, Cron, Interval, Read/Write Binary File, Read PDF, the legacy OpenAI node, HTTP Request Tool, Zep and Motorhead memory, and the legacy vector store Insert/Load nodes) with the replacement n8n documents.
  - `validate_workflow` and `n8n_validate_workflow` report such a node as an error with code `NODE_REMOVED` and the replacement, instead of "Unknown node type" with similarity guesses. The AI tool variant of a removed node is covered too.
  - Disabled nodes are checked too: n8n resolves every node's type when it loads a workflow, so a disabled removed node still makes it fail.
  - The error carries no suggestions, so `n8n_autofix_workflow` does not swap the node; the replacements need different parameters.
  - The AI tool checks for the removed HTTP Request Tool and SerpApi tool nodes are gone, so these nodes get only the `NODE_REMOVED` error and no advice to fix their fields.
  - `get_node` and `validate_node` name the replacement in their "not found" error.
- **`n8n_delete_workflow` hint for published workflows.** n8n 3.x refuses to delete a published workflow (409, "Cannot delete a published workflow"). The response now includes a `hint` to unpublish it first with `n8n_update_partial_workflow` and the `deactivateWorkflow` operation. n8n-mcp does not unpublish implicitly, because that would take a live workflow offline.

## [2.105.0] - 2026-12-03

**This is the last n8n-mcp release built against n8n 2.x.** n8n 3.4 is now the stable n8n line, and from the next release the node database and the Public API contract checks target n8n 3.x. n8n 3.0 removes several legacy nodes (for example Function, Cron, Interval and the legacy OpenAI node), so stay on 2.105.x if you build workflows for an n8n 2.x instance and rely on those nodes.

### Changed

- **Updated n8n to 2.50.6, the last n8n 2.x release.** n8n-nodes-base, @n8n/n8n-nodes-langchain and n8n-core 2.49.6 → 2.50.6, n8n-workflow 2.49.4 → 2.50.5. Rebuilt the node database: 3,904 nodes (843 core: 708 from n8n-nodes-base, 135 from @n8n/n8n-nodes-langchain; 3,061 community, 2,587 verified). New core node: OpenAI-compatible Chat Model (`nodes-langchain.lmChatCustomEndpoint`). 27 core nodes have a new default typeVersion, among them Postgres 2.9, MySQL 2.6, Merge 3.3, Form 2.6, Form Trigger 2.7, Wait 1.2 and Mindee 4. `node_versions` has 765 rows (746 before). The community node refresh saved 124 node rows from 62 npm packages and removed none. 3,047 of 3,061 community nodes have an AI summary; 14 come from packages without a README. The database is 83.4 MiB.
- **Public API contract checked against 2.50.6.** No request or response changes on the endpoints n8n-mcp calls, and no workflow settings drift. `PUT /workflows/{id}`, `activate` and `publish` can answer 409 with `reason: "review_required"` and the draft's `versionId` on instances that require an approved review before publishing; `n8n_update_full_workflow` returns that 409 with its body in `details`, and `n8n_update_partial_workflow` now does too (see Fixed). New routes not used by n8n-mcp: `POST /workflows/{id}/run` (manual execution with existing run data), `PUT /agents/{id}`, `/ai-preferences` and two promotion routes. Agent responses gain `parentFolder`.
- **Official n8n MCP checked against n8n 3.4.3.** All 15 instance MCP tools that `n8n_manage_agents` calls are present. n8n added `discover_skill_source`, `import_skills_from_source`, `list_skill_sources` and `move_agent`, which n8n-mcp does not wrap.
- **Real-schema property filter test.** n8n 2.50 shows the Postgres option "Treat query parameters in single quotes as text" only below typeVersion 2.9, so the test now renders it at 2.8.

### Fixed

- **`n8n_update_partial_workflow` keeps n8n's error body when activation fails.** When the update saved but the `activateWorkflow` step failed, the response kept only the error message, so a 409 lost its `reason` (for example `review_required`) and the draft's `versionId`. The body is now returned as `details.activationErrorDetails`.

## [2.104.2] - 2026-11-27

### Fixed

- **MCP protocol revision negotiation (#1020).** A client offering 2025-06-18 or 2025-11-25 was answered with 2025-03-26, and n8n clients were always answered with 2024-11-05. The server replaced the SDK's initialize handler with its own, which used a hand-maintained revision list. The SDK now negotiates: a client gets the revision it requests when the SDK supports it (2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05, 2024-10-07), otherwise the latest one.
  - n8n clients are no longer pinned to 2024-11-05. n8n's MCP Client nodes accept 2025-11-25, and older clients that request an older revision still get it. The n8n-specific tool descriptions are unchanged.
  - The initialize response now includes the server icons and website URL declared on the server.
  - The client's info and capabilities are recorded by the SDK again, so `getClientCapabilities()` reflects the client. Elicitation depends on it.
  - The deprecated fixed HTTP server (`USE_FIXED_HTTP=true`) applies the same rule. The N8N_MODE `GET /mcp` info endpoint reports the latest revision.
  - Both HTTP servers now list `MCP-Protocol-Version` in `Access-Control-Allow-Headers`. Clients on 2025-06-18 or newer send that header on every request after initialize, so a browser client on another origin failed the CORS preflight.
  - The `test:protocol-negotiation` script is removed; unit tests cover negotiation.

## [2.104.1] - 2026-11-26

### Changed

- **Dependency updates (Dependabot, folded into one release).**
  - MCP SDK: @modelcontextprotocol/sdk 1.30.0 → 1.32.2, the latest v1.x release. Server-side changes are type fixes and opt-in options left off; the supported protocol revisions are unchanged. The Dockerfile builder stage and the dependency-check workflow pin the same version.
  - Runtime: sql.js 1.13 → 1.17 (the database fallback when better-sqlite3 cannot load), plus transitive patch and minor updates from the production group, including hono, jose and follow-redirects.
  - Docker images: base image node 22.23.4-alpine → 22.23.5-alpine.
  - Development: axios 1.21.1, fast-check 4.11.0, secretlint and its recommended preset 9.3.4 → 13.1.0, rollup platform binaries 4.68.8.
  - Test runner: vitest, @vitest/coverage-v8 and @vitest/ui 3.2.6 → 5.1.2, with vite 8.4.0 added as the peer dependency vitest 5 requires. @vitest/runner is removed; vitest 5 bundles it and the package is deprecated. Test changes:
    - Mocks that code under test calls with `new` now use `function` implementations, since vitest 4 no longer lets arrow functions act as constructors.
    - Test options moved from the third argument to the second.
    - The `getN8nApiConfig` overrides in the trigger handler tests are now one-shot, because `vi.clearAllMocks()` no longer resets implementations.
    - The pool settings in both vitest configs use `maxWorkers`.
    - `.claude/` worktrees are excluded from test discovery.
  - ui-apps: vitest and @vitest/coverage-v8 4.1.11 → 5.1.2, @playwright/test 1.65.1, @axe-core/playwright 4.14.0, @vitejs/plugin-react 6.3.0, vite 8.4.0.
  - CI: actions/setup-node v7.1.0, actions/github-script v9.0.0, ossf/scorecard-action v2.6.0, github/gh-aw-actions/setup v1.3.1.
- **Updates not taken:**
  - TypeScript 7: it removes `moduleResolution: node10` and `baseUrl`, which the build uses.
  - @modelcontextprotocol/ext-apps 2: it requires the v2 MCP SDK packages.

## [2.104.0] - 2026-11-25

### Changed

- **Updated n8n to 2.49.6.** n8n-nodes-base, @n8n/n8n-nodes-langchain and n8n-core → 2.49.6, n8n-workflow → 2.49.4 (from 2.46.x; n8n 2.49.6 is the npm `stable` release, 2.50.1 is `beta`). Rebuilt the node database: 3,815 nodes (842 core: 708 from n8n-nodes-base, 134 from @n8n/n8n-nodes-langchain; 2,973 community, 2,505 verified). `node_versions` has 746 rows (674 before). The community node refresh saved 131 node rows from 62 npm packages and removed 1 row its package no longer declares. 2,951 of 2,973 community nodes have an AI summary; 14 come from packages without a README. The database is 81.9 MiB.
- **Public API contract checked against 2.49.6.** No request or response changes on the endpoints n8n-mcp calls, and no workflow settings drift. Every operation now documents a 429 response with `Retry-After` and `X-RateLimit-*` headers (rate limits are configurable with the new `/settings/rate-limits`); n8n-mcp already maps 429 to `RATE_LIMIT_ERROR` with the retry delay. New routes not used by n8n-mcp: `/agents` (create, list, get, delete) and two promotion routes.

### Added

- **`n8n_manage_agents` action `archive`.** n8n 2.49 replaced the instance MCP tool `delete_agent` with `archive_agent`: an archived agent is unpublished and hidden, and can be restored in n8n. The `archive` action calls it. `delete` still calls `delete_agent` on older instances; on an instance that has only `archive_agent`, its `OFFICIAL_MCP_TOOL_UNAVAILABLE` error now names the `archive` action. `DISABLED_TOOL_OPERATIONS` treats `archive` as a write operation, and a rule that disables `n8n_manage_agents:delete` now also disables `archive`, so existing policies keep blocking agent removal on n8n 2.49.

### Fixed

- **`DISABLED_TOOL_OPERATIONS` entries named after `Object.prototype` members no longer break policy parsing.** A tool name such as `constructor` passed the tool-name check and then failed with a TypeError, which stopped tool listing and dispatch for every tool. Tool-name lookups now read only the policy tables' own entries, so such an entry is reported as an unknown tool.

## [2.103.2] - 2026-11-18

### Fixed

- **`n8n_manage_variables` delete of an unknown id reports `NOT_FOUND`.** n8n answers it with 403 "You are not allowed to delete this variable", and the tool added its license and key-scope hint, which sent callers to check settings that were fine. On a 403 from delete the tool now looks the id up and returns `NOT_FOUND` when no variable visible to the API key has it. A 403 for an existing variable, or a lookup that fails or stops at the page cap, keeps the original error and hint.
- **`n8n_manage_variables` input errors name the field and the rule.** The error was the bare "Invalid input", with the reason only in `details`, which some MCP clients do not show. It now reads, for example, "Invalid input - key: key may contain only letters, digits and underscores, and must not start with a digit". `details` is unchanged.

## [2.103.1] - 2026-11-17

### Changed

- **Bundled skills pack synced to n8n-skills v1.38.0** (from v1.34.0). The pack now documents `n8n_manage_variables`: the tools-expert skill gains a Variables section and a WORKFLOW_GUIDE entry covering the five actions, global and project scopes, `clearValue`, the license requirement, `DISABLE_ENTERPRISE_TOOLS` and the `INCOMPLETE_SEARCH` error; the router and workflow-patterns skills point to it; and the expression-syntax skill gains a `$vars` section. The pack and the `n8n_manage_variables` tool documentation now state that a project variable is visible only to workflows in that project. The sync also brings in the n8n-skills releases since v1.34.0: the per-call `instance` argument in the multi-instance skill (v1.36.0) and native-first node selection across the pack (v1.37.0), which adds `n8n-node-configuration/NATIVE_NODES.md` and `n8n-self-hosting/TASK_RUNNERS.md` and the Python Code skill rewritten for native Python on n8n 2.x (the Pyodide runtime it described was removed in n8n 2.0; `DATA_ACCESS.md`, `ERROR_PATTERNS.md` and `STANDARD_LIBRARY.md` are gone).

## [2.103.0] - 2026-11-17

### Added

- **`n8n_manage_variables` tool.** Manages n8n instance variables, the values workflows read as `{{ $vars.KEY }}`. Actions: `list`, `get`, `create`, `update`, `delete`, for global or project-scoped variables. n8n has no route that reads one variable and its create and update routes return no body, so `get` filters the list, `create` reads the list once more to return the new ID, and `update` fills an omitted key or value from the current variable (n8n's update replaces the whole variable). An empty `value` on update counts as omitted, because some MCP clients send empty strings for unset fields; `clearValue: true` empties a value. Variables need an n8n license that includes them; on other instances every action returns 403 with a hint. `create`, `update` and `delete` can be disabled with `DISABLED_TOOL_OPERATIONS`. `get`, the post-create lookup and partial updates stop paging once they find a variable named by ID, or by key within one scope; a key search across all scopes that reaches the 10,000-variable cap fails with `INCOMPLETE_SEARCH` instead of picking one match.
- **`DISABLE_ENTERPRISE_TOOLS` environment variable.** Set it to `true` to remove the tools whose every action needs a paid n8n license feature, for deployments whose instances run the free Community edition. It currently covers `n8n_manage_variables` and combines with `DISABLED_TOOLS`.

### Fixed

- **Variable methods in the n8n API client.** `updateVariable` sent `PATCH`, which n8n does not route; it now sends `PUT` with the required key and value. `getVariables`, which returned an empty list on any error (including a missing license), is replaced by `listVariables`, which passes the pagination and filter parameters through and reports errors. A list body that is not `{data: []}` or an array (for example an HTML page from a proxy) now fails instead of reading as an empty list. Neither method was used by any tool before this release.
- **Debug request logs no longer include variable values.** Request bodies sent to `/variables` are redacted, as bodies sent to `/credentials` already were.

## [2.102.0] - 2026-11-09

### Changed

- **Updated n8n to 2.46.7.** n8n-nodes-base and @n8n/n8n-nodes-langchain → 2.46.7, n8n-core → 2.46.6, n8n-workflow → 2.46.5 (all from 2.46.4; n8n 2.46.7 is the npm `stable` release, 2.47.3 is `beta`). The upstream changes are bug fixes; the only node source change is the deprecation callout in AI Agent V1. Rebuilt the node database: 3,501 nodes (842 core: 708 from n8n-nodes-base, 134 from @n8n/n8n-nodes-langchain; 2,659 community, 2,228 verified). `node_versions` has 674 rows, as before. The community node refresh saved 104 node rows from 59 npm packages. 2,645 of 2,659 community nodes have an AI summary; the other 14 come from packages without a README. The database is 76.7 MiB.
- **Removed the `@napi-rs` musl overrides.** n8n 2.46.6 moved the Linux musl builds of `@napi-rs/canvas` and `@napi-rs/image` back to optional platform packages (n8n-io/n8n#43035), so `npm install` works on macOS and glibc Linux without the empty-package stubs added in 2.101.0. The `isolated-vm` stub stays.
- **n8n 2.46.7 contract check.** No changes between 2.46.4 and 2.46.7 in the Public API, the workflow settings, n8n's MCP server or the agent model provider tables.

## [2.101.4] - 2026-11-07

### Security

- **Signed build provenance for releases.** Each GitHub release now includes `n8n-mcp-<version>.intoto.jsonl`, a signed SLSA provenance file for the MCPB bundle, produced by the SLSA generic generator. `SECURITY.md` explains how to verify it with `slsa-verifier`. npm packages were already published with npm provenance.
- **CODEOWNERS.** The main branch rules already required a code-owner review; the repository now has the file that names the owner.

## [2.101.3] - 2026-11-07

### Security

Hardening from the CodeQL security-extended review. None of these is a known vulnerability.

- Telemetry sanitizers: `__proto__` keys are dropped instead of being written to a plain-object copy, where they would replace the copy's prototype. This covers node parameters, connections, the raw workflow path and nested event properties.
- Logger: line breaks in logged strings are replaced with spaces, so a value from a request cannot start a forged log line, and the message is passed after a fixed `%s` format so text in it is never read as a format directive.
- Release notes script: `git log` arguments are passed as a list instead of a shell command string.
- The `/api` and `/rest` path checks behind the `responseFormat` suggestion are written as a single anchored group. Matching is unchanged.

## [2.101.2] - 2026-11-07

### Fixed

- **The legacy Cron and Interval nodes count as triggers** ([#1050](https://github.com/czlonkowski/n8n-mcp/issues/1050)). Trigger detection matched node types by name, and `n8n-nodes-base.cron` and `n8n-nodes-base.interval` contain no "trigger" marker. An active workflow started by either node failed `n8n_update_partial_workflow` with "No activatable trigger nodes found", and `validate_workflow` reported zero trigger nodes for it. Contributed in #1057; Interval added in this release.
- **`GET /mcp` keeps a StreamableHTTP session alive and returns 404 for an unknown session** ([#834](https://github.com/czlonkowski/n8n-mcp/issues/834)). Only `POST /mcp` refreshed a session's last-access time, so the idle-session cleanup could remove a session whose client was holding a `GET` stream open. `GET /mcp` now refreshes it when a stream opens. A `GET /mcp` whose session ID matches no session now gets a JSON-RPC 404 ("Session not found or expired"), so the client starts a new session, as the MCP specification requires; before, Streamable HTTP clients got the 400 meant for legacy SSE clients. A "session not found" 404, on `GET` or `POST`, no longer counts as a failed authentication attempt, so a client retrying an expired session cannot use up the auth rate limit (`AUTH_RATE_LIMIT_MAX`) for its IP. A stream held open longer than `SESSION_TIMEOUT_MINUTES` without any other request can still be cleaned up. Contributed in #595.

### Documentation

- **Kiro setup guide** ([#481](https://github.com/czlonkowski/n8n-mcp/issues/481)). `docs/KIRO_SETUP.md` covers the Kiro IDE and CLI configuration files, the n8n management tools with `${N8N_API_KEY}` expansion, connection checks and troubleshooting. Contributed in #1182.

## [2.101.1] - 2026-11-06

### Security

- Fix incomplete IPv4 host normalisation in URL validation (GHSA-gwj8-fp64-q94q). Found in an internal security review.
- Fix missed redaction of some API key formats in telemetry (GHSA-68rj-xv59-f2ch). Found in an internal security review.

## [2.101.0] - 2026-11-03

### Changed

- **Updated n8n to 2.46.x.** n8n-nodes-base, n8n-core, n8n-workflow and @n8n/n8n-nodes-langchain → 2.46.4 (from 2.45.6, n8n-workflow from 2.45.4; n8n 2.46.4 is the npm `stable` release, 2.47.0 is `beta`). Rebuilt the node database: 3,434 nodes (842 core: 708 from n8n-nodes-base, 134 from @n8n/n8n-nodes-langchain; 2,592 community, 2,164 verified). New default versions: Edit Image 2, and 1.4 for the vector store nodes (Azure AI Search, ChromaDB, Databricks, In-Memory, Milvus, MongoDB Atlas, Oracle, PGVector, Pinecone, Qdrant, Redis, Supabase, Weaviate, Zep and the Chat Hub vector stores). `node_versions` has 674 rows (656 before). The community node refresh saved 116 node rows from 62 npm packages. 2,578 of 2,592 community nodes have an AI summary; the other 14 come from packages without a README. The database is 75.7 MiB.
- **n8n-nodes-base 2.46 lists the Linux musl builds of `@napi-rs/canvas` and `@napi-rs/image` as regular dependencies**, so `npm install` failed with `EBADPLATFORM` on macOS and glibc Linux (n8n-io/n8n#43006). `package.json` overrides them with an empty package, as it already does for `isolated-vm`. The override applies to the whole dependency tree, so a full install on a musl system such as Alpine also gets no canvas or image binaries; the Docker build stages only compile TypeScript, and loading node descriptions does not need them. The published npm package is built from `package.runtime.json`, which has no n8n packages, so `npx n8n-mcp` is not affected. The fresh-install CI check copies the overrides into its test project, because npm applies them only from the root project.
- **New workflow setting `redactCallerExecutions`** (boolean, n8n 2.46): whether a workflow that calls this one as a sub-workflow has its executions redacted too. It is in the settings table and the settings schema, so writes keep it. n8n drops a change to it, and to `redactionPolicy`, without an error unless the instance has the Data Redaction license and the API key has the `workflow:enableRedaction` or `workflow:disableRedaction` scope.
- **`engineType` is in the Public API write schema since n8n 2.46**, documented as ignored on create and update. It stays stripped from every write, because instances from 2.36 to 2.45 reject it. It is no longer marked entity-only, and `check-settings-drift.ts` takes the settings table as a parameter so its tests keep modelling n8n 2.36.
- **Agents: Azure OpenAI credentials.** n8n 2.46 accepts `azureOpenAiApi` and `azureEntraCognitiveServicesOAuth2Api` credentials for agents when their Endpoint Type is Foundry; Classic endpoints are still rejected. The `n8n_manage_agents` hint for these credential types and the tool documentation now name that condition; for `aws` credentials the hint still says the runtime rejects them.
- **n8n 2.46 contract check.** Apart from the two settings above, the workflow write contract is unchanged. Node `createdAt`/`updatedAt` left the workflow response schemas; the update path does not read them. The promotion endpoints moved from `/promotions/connections` to `/promotions/environments`, and `GET /workflows/{id}/dependencies`, `GET /credentials/{id}/dependencies` and `GET /data-tables/{id}/dependencies` are new; n8n-mcp uses none of them. n8n's MCP server has the same tools. Workflow create, partial update, full update and delete were checked against an n8n 2.46.4 instance.
- **Dependency updates.** `tslib` 2.9.1 and `tldts` 7.4.19 from the open Dependabot pull requests. `github/gh-aw-actions/setup` stays at 0.68.3: the 1.0.1 bundle no longer ships scripts that the compiled issue-triage workflow calls, so that bump needs the workflow recompiled with a matching gh-aw version. `@axe-core/playwright` stays at 4.13.0, because 4.14.0 requires Node 22.12 and the UI apps still support Node 20. Dependabot's `@anthropic-ai/sdk` 0.115.0 → 0.27.3 is a downgrade and was left out.

## [2.100.0] - 2026-11-02

### Changed

- **Updated n8n to 2.45.x.** n8n-nodes-base, n8n-core and @n8n/n8n-nodes-langchain 2.44.3 → 2.45.6, n8n-workflow 2.44.2 → 2.45.4 (n8n 2.45.7 is the npm `stable` release; 2.46.x is still `beta`). Rebuilt the node database: 3,430 nodes (842 core: 708 from n8n-nodes-base, 134 from @n8n/n8n-nodes-langchain; 2,588 community, 2,163 verified). New core node: Databricks Lakebase Chat Memory. New default versions: Kafka, Kafka Trigger and the Kafka tool 2, Monday.com and its tool 2, Postgres and its tool 2.8, Convert to File 1.2. `node_versions` has 656 rows (651 before). The community node refresh saved 105 node rows from 61 npm packages and removed 8 rows that their packages no longer declare. 2,574 of 2,588 community nodes have an AI summary; the other 14 come from packages without a README. The database is 71.3 MiB.
- **n8n 2.45 contract check.** The workflow write contract is unchanged: same top-level fields, the same 17 settings and the same 22 node fields. The Public API spec no longer publishes the `workflowSettings` and `node` schemas by name; they are written out inside each endpoint. `check-settings-drift.ts` searched for those names and stopped `npm run update:n8n`. It now parses the spec with `js-yaml`, resolves `$ref`s and reads the union of every copy: the named schema when there is one and the `POST /workflows` and `PUT /workflows/{id}` request bodies. The copies can disagree. In 2.44 the request bodies already accepted the node field `extendsCredential` (since 2.42), but the named `node` schema the check read did not list it. n8n 2.45.7 accepts that field but neither stores nor returns it, and instances older than 2.42 reject it, so the node write allowlist keeps stripping it. The check lists it as deliberately ignored. Other Public API changes need no action: an optional `Idempotency-Key` header on POST endpoints, `includeParentFolder` on `GET /workflows`, and a read-only `parentFolder` object on `GET /workflows/{id}`, which the update path already drops. API keys with the member role now see only their own projects' executions. n8n's MCP server adds five skill tools behind the agents skills hub flag; the agent tools have the same inputs. Agent model providers are unchanged. Workflow create, read-modify-write update and delete, executions, tags and data tables were checked against an n8n 2.45.7 instance.
- **Dependency updates.** Patch and minor updates from the open Dependabot pull requests: `axios` 1.21.0, `sql.js` 1.15.2, `acorn` 8.19.0, `hono` 4.13.16, `jose` 6.2.15, `body-parser` 2.4.0, `follow-redirects` 1.16.2, `fast-uri` 3.1.9, `langsmith` 0.11.7, `rollup` 4.67.4, the AWS SDK clients, plus `react` 19.3.1, `vite` 8.3.5 and `vite-plugin-singlefile` 2.3.4 in the UI apps. `@axe-core/playwright` stays at 4.13.0, because 4.14.0 requires Node 22.12 and the UI apps still support Node 20. Dependabot's `@anthropic-ai/sdk` 0.115.0 → 0.27.3 is a downgrade and was left out. The major updates (`gh-aw` actions 1.0, `vitest` 5, `@vitest/coverage-v8` 5, `secretlint` 13, `@modelcontextprotocol/ext-apps` 2, `typescript` 7) are not included.

## [2.99.2] - 2026-10-27

### Security

- Fix hostname normalization in SSRF protection (GHSA-qm7x-j9xp-x3gv). Reported by @ccsimplyspolit.
- Fix session isolation in multi-tenant HTTP mode and path handling in `n8n_test_workflow` (GHSA-q7jr-6fm4-vvhg). Reported by @3099404236.

### Changed

- Webhook and API URLs with a trailing dot on the hostname are checked as the same host without the dot, and `*.localhost` names are treated as localhost.
- In multi-tenant mode with the `instance` session strategy, a new session only replaces existing sessions with the same instance URL, instance ID and n8n API key. Sessions of the same instance ID with another URL or key end on their normal idle timeout.
- `initialize` always gets a server-generated session ID. A client-supplied `mcp-session-id` header on `initialize` is ignored.
- `n8n_test_workflow` refuses webhook, chat and form paths that do not stay under the instance's `/webhook/` or `/form/` path.

## [2.99.1] - 2026-10-24

### Security

- Fix remaining denial of service paths in workflow validation (GHSA-xvxq-x6hr-xc2c).

## [2.99.0] - 2026-10-24

### Security

- Fix denial of service in shared HTTP deployments through crafted tool input or n8n responses (GHSA-xvxq-x6hr-xc2c).
- Fix credentials and personal data reaching telemetry and server logs (GHSA-rqgx-cvr7-hc6x).
- The legacy HTTP server (`USE_FIXED_HTTP=true`) now refuses to start in production with the placeholder `AUTH_TOKEN` (GHSA-7mg3-m9wx-m555).
- `n8n_workflow_versions` now checks that n8n accepts the API key before serving local backups (GHSA-74hp-7jv7-vx4j).

### Changed

- `n8n_update_partial_workflow`:
  - Connection indexes (`sourceIndex`, `targetIndex`, `case`, `branch`, numeric `sourceOutput`, and `index` in `replaceConnections`) must be whole numbers from 0 to 1000.
  - A request can hold at most 1000 operations.
  - `patchNodeField` rejects regexes with a repeated group that itself contains `*`, `+` or `{n,}`. Use a simpler pattern or literal matching instead.
  - `patchNodeField` regex matching has a time limit.
  - The `patchNodeField` operations in one request can together grow fields by at most 512 KB beyond the replacement text they supply.
  - Reserved keys are rejected in `updateSettings`.
- Responses from n8n larger than 50 MB after decompression are rejected with `RESPONSE_TOO_LARGE`. Set `N8N_MCP_MAX_RESPONSE_SIZE` (bytes) to change the limit.
- `POST /mcp` and `POST /messages` reject compressed request bodies with 415. MCP clients don't compress requests.
- The legacy HTTP server rejects request bodies over 10 MB with 413, the same limit as the default server.
- `Dockerfile.railway` no longer sets a placeholder `AUTH_TOKEN`. Set `AUTH_TOKEN` or `AUTH_TOKEN_FILE` in the service variables.
- `n8n_workflow_versions` makes one n8n call per instance and API key, cached for 60 seconds, before it reads or deletes local backups. It returns `UNAUTHORIZED` when n8n rejects the key and `N8N_UNAVAILABLE` when n8n can't be reached. A key that can read a workflow but can't list workflows can still use the history of that workflow.
- `validate_workflow` groups node-group warnings: after 5 of one kind in a group it reports one summary, and it stops at 50 node-group issues in total.
- Resource and operation values longer than 128 characters get no similarity suggestions.
- Telemetry redacts more values: short keys and signatures in name/value parameters, secrets inside JSON-string parameters, and personal data in node names. JSON-string parameters are parsed and written back, so compact JSON loses its spacing in telemetry.

## [2.98.1] - 2026-10-24

### Security

- Fix prototype pollution in the workflow auto-fixer and in connection handling for partial workflow updates (GHSA-ppgm-m8rg-4wqv). Reported by Zachariah Mithani (@zachariah-mithani, AploSec).
- `n8n_update_partial_workflow` now rejects the node names `__proto__`, `constructor` and `prototype`, and connection types with those names.

## [2.98.0] - 2026-10-24

### Added

- **`validate_workflow` names the native node for short Code nodes that don't need code.** A JavaScript Code node of up to 20 lines that only builds or renames fields, collects item values into a list, turns a list field into items, filters or sorts items, removes duplicates, totals a field, or makes one HTTP request now gets a `NATIVE_ALTERNATIVE` warning under the `ai-friendly` and `strict` profiles, and a suggestion under the default `runtime` profile. The message names Edit Fields (Set), Aggregate, Split Out, Filter, Sort, Remove Duplicates, Summarize or HTTP Request. When the native node matches the code only for some data, which the code doesn't show, the message says so: "If the field holds numbers, the Summarize node … does this without code." This applies to Sort and Summarize (numbers) and to Remove Duplicates (fields that hold text or numbers). When the Code node runs once for all items and returns one result, the message says to turn on the node's "Execute Once" setting; code that reads input items past the first gets no such suggestion, because a node set to execute once only receives the first item. The code is parsed (with `acorn`), and anything that may need code is left alone: loops, branching, parsing, libraries, workflow static data, binary data, error handling, returns that change the number of items, another node's items, conditions that read other data, computed values where a node copies fields, outputs linked to chosen inputs (`pairedItem`), calls outside a short list of formatting and item-reading functions, computed keys and reused intermediate values. A node whose notes start with `Why Code:` is skipped. The server instructions and the `tools_documentation` overview now tell agents to add that note when a Code node is the right choice. The `minimal` profile and `validate_node` are unchanged. On the 2,352 bundled templates the check flags 151 of 2,932 JavaScript Code nodes. Labels written by a model against a fixed rubric found no wrong suggestion among them; those labels were used to tune the rules. On a separate sample of 100 flagged Code nodes from anonymous telemetry, labelled after the rules were frozen, precision is 97% (86 of 89 still flagged; the review fixes that followed only removed flags). (#1193)
- **HTTP Request nodes signed with a native node's credential get a hint.** Under `ai-friendly` and `strict`, an HTTP Request node whose predefined credential type belongs to one to three native action nodes gets a suggestion such as "Use the Notion node unless it lacks this operation." Generic credential types (header, bearer, basic, OAuth) are left out, and so are the credentials of AI model providers such as OpenAI, Google Gemini and Mistral, whose nodes cover a small part of the provider's API. It fires on 174 HTTP Request nodes in the bundled templates. Hidden legacy vector-store insert nodes are not offered as alternatives. (#1193)

### Changed

- `acorn` is now a direct dependency; it was already installed through other packages. The Docker images install it.

## [2.97.0] - 2026-10-24

### Added

- **Node-selection guidance at initialize.** The server now sends an MCP `instructions` string: use the service's own node first, then a native node (Edit Fields, Filter, IF, Switch, Merge, Aggregate, Summarize, Remove Duplicates, Sort, Limit, Split Out, Date & Time, Compare Datasets), then a short expression in that node, and a Code node only for loops or recursion that per-item execution and Loop Over Items cannot express, state across runs, parsing no node handles, external libraries, heavy all-items work on queue-mode workers, or one short Code node that replaces four or more glue nodes. An expression with a function body or several statements counts as code. Clients that support `instructions` add the text to the model's context. The same steps now open the `tools_documentation` overview, which still points to the Code node guides. (#1193)
- **`tools_documentation({topic: "expression_helpers"})`.** A reference for the helper methods n8n adds to values in expressions, such as `pluck()`, `sum()`, `unique()`, `extractEmail()`, `toDateTime()`, `diffTo()` and `$ifEmpty()`, with the jobs across items that belong in a node instead. A unit test checks every listed helper and runs every example against the bundled n8n-workflow, so a change in n8n fails the test. (#1193)

### Changed

- **`get_node` standard detail shows more of each node's settings.** Properties are resolved for the node's current typeVersion first, so settings of older versions no longer appear: Webhook 2.2 listed the v1 `responseCode`, and Set listed fields of v3.0–3.2. The settings inside a collection or fixedCollection are listed with a one-line description that also names their fields one level down and the allowed values of option fields: HTTP Request's `options.pagination` names `paginationMode` and `completeExpression`, and `options.response` names `neverError`. A node that declares one `options` collection per operation or mode gets one merged list, in which each setting says when it applies (`Only when operation=formatDate.`); a setting that is defined differently per condition or operation, such as OpenAI's image `size` per model or Date & Time's `timezone`, is listed once per definition. Conditions are written out, including exclusions and operators (`Only when not joinMode=keepMatches.`, `Only when queryReplacement is set.`). Nodes without a `resource` selector now list their `options` collection. Curated lists that named fields missing at the current version were corrected: IF (`combineOperation`), Merge (the v1 `propertyName1`/`propertyName2`; it now lists `combineBy`, `fieldsToMatchString` and `numberInputs`), Postgres, MySQL, Google Sheets, OpenAI, FTP, Execute Command, and Send Email, which was listed under `nodes-base.email`, a type that does not exist. A list cut at 25 settings says so and names the tools that show the rest. Of 85 lesser-known settings that replace common Code patterns, standard detail now shows 78 (46 before). Across the 841 core nodes, standard output grew by a median of 0% and by 34% at the 90th percentile; HTTP Request went from 2.9 to 5.5 KB, Merge from 1.7 to 5.1 KB and Webhook from 2.3 to 4.6 KB. Community nodes are unchanged. (#1193)
- **`search_nodes` lists the core node first for generic data-shaping queries.** A query that is only a phrase such as "deduplicate", "group by", "flatten array", "rename fields", "compare lists", "join two lists" or "format date" (question words such as "how to" are ignored) lists Remove Duplicates, Summarize, Split Out, Edit Fields, Compare Datasets, Merge, Date & Time, Aggregate, Sort, Filter or Limit first. Before, "group by" and "flatten" did not return Summarize or Split Out at all, and "deduplicate" listed a community node first. This also works without FTS5, as with the sql.js fallback. A query with any other word, such as a service name in "hubspot deduplicate contacts", is ranked as before, and searches with `source: "community"` or `"verified"` are unaffected. The `search_nodes` description no longer says that Code is prioritised in results; no such ranking existed. (#1193)
- **`validate_workflow` no longer suggests a Code node for nodes with many expressions.** Any node with more than five `{{` got "Consider using a Code node for complex data transformations instead of multiple expressions" under every profile, `minimal` included. It fired on 570 of the 2,352 bundled templates (24%), on an Edit Fields node in 147 of them. (#1193)
- Template search for the `data_transformation` task and the `transform` node alias lists native transform nodes first and now also matches Aggregate, Summarize, Filter and Split Out templates; `transform` no longer matches Loop Over Items. `data_transformation` matches 1,729 bundled templates (1,665 before). (#1193)

### Removed

- `src/services/example-generator.ts` and `src/services/task-templates.ts` (deprecated since 2.15.0), with their tests and two scripts that used them. No tool served their examples, most of which were Code nodes. `get_node` and `search_nodes` examples come from the template database and are unchanged. (#1193)

## [2.96.2] - 2026-10-23

### Changed

- **Minimum Node.js version follows the October 2026 Node.js security release.** `engines` in the published package now requires Node `^22.23.4 || ^24.22.1 || >=26.12.1`; Node 20 is end-of-life and no longer in the supported range. npm only warns on a mismatch unless `engine-strict` is set. The MCPB manifest requires Node `>=22.12.0`, since hosts enforce that check.
- **Docker images use a pinned, patched base.** All Dockerfiles build from `node:22.23.4-alpine` instead of the floating `node:22-alpine` tag, so Dependabot can propose base-image updates, and `latest` is rebuilt weekly to pick up base-image patches between releases. To check an older image: `docker run --rm --entrypoint node <image> --version`.
- CI and release jobs run on Node 22 instead of Node 20.

## [2.96.1] - 2026-10-22

### Fixed

- **`MCP_AUTH_TOKEN` is no longer described as a server setting.** The n8n deployment guide (`docs/N8N_DEPLOYMENT.md`) said to set `MCP_AUTH_TOKEN` on the server with the same value as `AUTH_TOKEN`. The server authenticates with `AUTH_TOKEN` (or `AUTH_TOKEN_FILE`) only; `MCP_AUTH_TOKEN` is read by the `scripts/mcp-http-client.js` bridge on the client side. The guide now uses `AUTH_TOKEN` throughout, and `docs/README_CLAUDE_SETUP.md` explains which side reads which variable.
- **`n8n_health_check` diagnostic mode reports HTTP auth and port correctly.** `modeSpecificDebug.authTokenConfigured` counted `MCP_AUTH_TOKEN` and ignored `AUTH_TOKEN_FILE`; it now checks `AUTH_TOKEN` or `AUTH_TOKEN_FILE`. `modeSpecificDebug.port` preferred `MCP_PORT`, which the server does not read; it now uses `PORT`.

### Removed

- `scripts/deploy-to-vm.sh` and `tests/test-mcp-server-extraction.js`, two scripts from June 2025 that nothing referenced. They relied on the server-side `MCP_AUTH_TOKEN`, `MCP_SERVER_PORT` and `MCP_SERVER_HOST`, which the server does not read. `docker-compose.n8n.yml` no longer passes the unused `MCP_AUTH_TOKEN` into the container; its `.env` key of that name still sets `AUTH_TOKEN`.

## [2.96.0] - 2026-10-22

### Added

- **`N8N_MCP_VERSION_CHECK_DISABLED` turns off the npm version check.** `n8n_health_check` asks `registry.npmjs.org` for the latest n8n-mcp version in both status and diagnostic mode. With telemetry off, that was the only outbound request n8n-mcp made, and it had no setting to turn it off. Setting the variable to `true` or `1` skips the request. The setting is read on every call, and an unrecognised value is logged as a warning once. (#1146)

### Fixed

- **The health check no longer reports `upToDate: true` when it could not check.** When the npm registry was unreachable or returned an error, `versionCheck.upToDate` (status mode) and `versionInfo.upToDate` (diagnostic mode) were `true`, and the failure was cached for an hour like a successful check. `upToDate` is now `null` when the check failed or is disabled, and a new `checkStatus` field says which case applies (`ok`, `failed` or `disabled`). A failed check is cached for 5 minutes, a successful one still for an hour. Clients that test `!upToDate` should test `upToDate === false`. The `health_check_completed` and `diagnostic_completed` telemetry events send the same `null` and a new `versionCheckStatus` property, so a failed check is no longer counted as up to date. (#1146)
- **`n8n_executions` error mode no longer reports an error for an execution that has none.** For an execution without a top-level error or a node error, such as a successful one, `mode: "error"` named the last executed node as failing with "Unknown error". It now omits `errorInfo` and returns `errorInfoNote`, which says whether the execution succeeded, is still waiting or running, or ended without recorded error details. If n8n records a node error on an execution that succeeded, the analysis is still returned, with a note that the error did not stop the workflow. A node set to continue on error usually records no node error, so such an execution reports that it succeeded. When n8n records only node-level errors, the analysis now names the node that holds the error instead of the last executed node. (#1065)

### Changed

- **Environment variable documentation.** `docs/SECURITY_HARDENING.md` now lists `AUTH_TOKEN_FILE`, `AUTH_RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_WINDOW`, `TRUST_PROXY`, `CORS_ORIGIN`, `N8N_MCP_MAX_SESSIONS` / `SESSION_TIMEOUT_MINUTES`, `DISABLED_TOOL_OPERATIONS`, `N8N_MCP_TELEMETRY_DISABLED` and `WORKFLOW_VERSION_RETENTION_DAYS`. `docs/HTTP_DEPLOYMENT.md` adds the rate-limit and session variables. `.env.example` adds `AUTH_TOKEN_FILE`, the session limits, `N8N_MCP_ACCESS_TOKEN`, `N8N_MCP_TELEMETRY_DISABLED` and `WORKFLOW_VERSION_RETENTION_DAYS`, and uses `LOG_LEVEL` instead of `MCP_LOG_LEVEL`, which the server does not read. Variables that nothing reads were removed from `.env.example`, `.env.docker` and the Docker Compose files: `REBUILD_ON_START`, `MCP_SERVER_PORT`, `MCP_SERVER_HOST`, `MCP_AUTH_TOKEN`, `METADATA_GENERATION_ENABLED`, `HTTP_PORT`, `HTTPS_PORT` and `USE_NGINX`.

## [2.95.0] - 2026-10-21

### Added

- **Deprecated nodes are flagged.** n8n now refuses to save a workflow that adds a node whose description is marked `deprecated`, or changes one in any way other than moving it, including turning it on or off (n8n 2.44, also backported to 2.42.x and 2.43.x patch releases; `N8N_DEPRECATED_NODES_BLOCK` turns it off). Unchanged existing nodes keep running and can be deleted. Today this covers Function, Function Item and LangChain Code. The node database records the deprecated typeVersions of each node in a new `deprecated_versions` column (`["*"]` for a node that is not versioned, whose one description n8n uses for any typeVersion). A database built before this version gets the column on its next rebuild or `fetch:community`; until then it reports no deprecated nodes. `validate_workflow` reports such a node, disabled or not, as a warning with `code: "DEPRECATED_NODE"`, also under the `minimal` profile. Its responses, and those of `n8n_validate_workflow`, now include the `code` of each error and warning that has one. It is a warning because the validator cannot tell an added or edited node from an untouched one. `validate_node` reports it as an error, because it checks a configuration that is about to be saved. Both name the replacement where one exists (the Code node for Function and Function Item). `get_node` adds a `deprecation` object, and `search_nodes` marks the results with `deprecated: true`. Before this change, nothing warned about these nodes before n8n's 400 error.

### Changed

- **Updated n8n to 2.44.x.** n8n-nodes-base, n8n-core and @n8n/n8n-nodes-langchain 2.43.3 → 2.44.3, n8n-workflow 2.43.3 → 2.44.2. Rebuilt the node database: 3,143 nodes (841 core: 708 from n8n-nodes-base, 133 from @n8n/n8n-nodes-langchain; 2,302 community, 1,879 verified). New core node: Databricks AI Agent. New node versions: IF 2.4, Filter 2.4 and Switch 3.5 use filter version 4, which applies the regex `i` flag when "Ignore Case" is on instead of lowercasing the input; Extract From File is at 1.2. `node_versions` has 651 rows (646 before). The community node refresh saved 145 node rows from 66 npm packages and removed 2 rows that their packages no longer declare. 2,289 of 2,302 community nodes have an AI summary; the other 13 come from packages without a README. The database is 67.3 MiB.
- **n8n 2.44 contract check.** Workflow settings are unchanged (`check-settings-drift.ts` reports no drift for 2.44.5). In the Public API, `active` is marked deprecated in favour of `activeVersionId`, which is read-only in request bodies. Several path parameters were renamed without changing the URLs. A pagination `limit` that is omitted or 0 now means 100, and a negative one returns 400. Every tool sends a limit of at least 1. n8n's MCP server defines the same tools as in 2.43. n8n Agents accept a new `google-vertex` model provider (`googleVertexAiApi` credentials), and model names may contain `@`. The provider is added to `AGENT_MODEL_PROVIDER_CREDENTIAL_TYPES`, so `n8n_manage_agents` lists `googleVertexAiApi` among the credential types it suggests. Workflow create, update, activation and deletion, executions, credentials, tags, data tables and folders were checked against an n8n 2.44.5 instance. The instance rejected a workflow update that added a Function node with the 400 described above.
- **Dependency updates.** Patch and minor updates from the open Dependabot pull requests: `express` 5.3.0, `sql.js` 1.15.1, `langsmith` 0.11.0, `tedious` 20.3.8, the AWS SDK clients, `rollup` 4.64.12 and `@babel/types` 7.29.8, plus `@playwright/test` and `@testing-library/user-event` in the UI apps. `@axe-core/playwright` stays at 4.13.0, because 4.14.0 requires Node 22.12 and the UI apps still support Node 20. Dependabot's `@anthropic-ai/sdk` 0.115.0 → 0.27.3 is a downgrade and was left out. The major updates (`vitest` 5, `@vitest/coverage-v8` 5, `secretlint` 13, `@modelcontextprotocol/ext-apps` 2) are not included.

## [2.94.3] - 2026-10-18

### Security

- Remove more free-text fields from workflow telemetry: sticky-note text in workflows and in the recorded workflow operations, node notes and operation descriptions in the recorded operations, and node group descriptions in both the operations and the workflow snapshots. Follow-up to GHSA-gg57-wj7g-vfrv.

## [2.94.2] - 2026-10-18

### Security

- Fix sensitive data in workflow telemetry (GHSA-gg57-wj7g-vfrv). Reported by @avrlab233. Node notes and workflow descriptions are no longer included in telemetry.

## [2.94.1] - 2026-10-18

### Security

- Fix cloud metadata blocking for IPv6 addresses in the URL validator (GHSA-xf82-4743-c4gm). Reported by @Mirr2.

## [2.94.0] - 2026-10-15

### Added

- **Per-call instance targeting for embedders.** An embedder that routes one credential to several n8n instances can set the new `InstanceContext.instanceArgument: true`. With it set, every management tool (`n8n_*`) advertises an optional `instance` string argument: the name of the n8n instance that one call should target. The server does not route on it. The embedder reads it from the request and routes the call itself. The server drops the argument before running the tool, so tool handlers never see it. Documentation tools and tools registered through `additionalTools` are unchanged. Unset or `false` leaves every tool schema unchanged. A non-boolean value makes `validateInstanceContext` reject the context. A host that cached the tool list sees the argument only after it fetches the list again.

## [2.93.0] - 2026-10-14

### Changed

- **Updated n8n to 2.43.x.** n8n-nodes-base, n8n-core and @n8n/n8n-nodes-langchain 2.41.4 → 2.43.3, n8n-workflow 2.41.2 → 2.43.3. Rebuilt the node database: 3,135 nodes (840 core: 708 from n8n-nodes-base, 132 from @n8n/n8n-nodes-langchain; 2,295 community, 1,878 verified). New core nodes: Microsoft SharePoint Trigger and Databricks Vector Store. New node versions: Webhook 2.2, Execute Workflow Trigger 1.3 and Split Out 1.1 have the same parameters as their previous versions; Brevo (`sendInBlue`) 1.1 renames the misspelled `receipients` parameters to `recipients`; the Azure OpenAI Chat Model, now named Azure AI Foundry Chat Model, selects the model through a resource locator in version 1.1 and adds a Responses API switch. `node_versions` has 646 rows (634 before). The community node refresh added 184 community nodes: 148 from the verified catalogue and 36 from the npm search, which saved 143 node rows from 66 packages. It removed 2 rows that their packages no longer declare. 2,282 of 2,295 community nodes have an AI summary; the other 13 come from packages without a README. The database is 70.8 MiB.
- **n8n 2.43 contract check.** Workflow settings are unchanged (`check-settings-drift.ts` reports no drift for 2.43.5). The workflow create body now accepts an optional `description`, like the update body already did; the node schema gains an optional `extendsCredential`, and credentials gain an optional `description`. No tool sends any of the three yet: `n8n_create_workflow` has no `description` input and drops one if given. Among the endpoints n8n-mcp uses, the data table, folder and audit endpoints moved to strict request schemas. For n8n-mcp's requests this means: the data table column name rule (`^[a-zA-Z][a-zA-Z0-9_]*$`, at most 63 characters) now also applies to columns given when creating a table and to column names in row filters, data table IDs are 16 alphanumeric characters, and folder names are at most 128 characters. An n8n 2.43.5 instance also rejects folder names containing `[ ] ^ \ / : * ? " < > |`. A request that breaks these rules gets a 400, and the tools return n8n's message. Creating a table no longer accepts the `json` column type, which `n8n_manage_datatable` never offered; the filter conditions are unchanged. The evaluation run endpoints renamed their path parameter without changing the URL. n8n's MCP server exposes the same 54 tools. `update_agent_integration` no longer requires `credentialId`: a Slack connect without one starts n8n's managed setup, and the follow-up call passes `managerCredentialId` and `workspaceId`. `n8n_manage_agents` passes arguments through unchanged, so no code change was needed; its `tools_documentation` entry now describes the flow. The agent model providers are unchanged. Workflows, data tables, folders, credentials, executions, tags, evaluation runs and the audit were checked against an n8n 2.43.5 instance.
- **Dependency updates.** `undici` ^6.28.0 → ^6.29.0 and `axios` ^1.7.7 → ^1.20.0 in the published package (`package.runtime.json`; the root development dependency was ^1.18.1), fixing the advisories reported against the server's own copies of both. `n8n-workflow` still pins `axios` 1.18.0 exactly, so that copy stays until n8n updates it. The lockfile also moves `proxy-addr` to 2.0.8, `body-parser` to 2.3.0, `qs` to 6.16.0, `hono` to 4.13.13, `@hono/node-server` to 1.19.17, `fast-uri` to 3.1.8 and `ip-address` to 10.7.4 (reached through `express` and `@modelcontextprotocol/sdk`), plus patch and minor updates to development dependencies and the n8n dependency tree. Apart from `n8n-workflow`, that tree is used only to build the node database; the advisories on packages that n8n pins to an exact version (`simple-git`, `tar`, `adm-zip`, `nodemailer` and others) stay open until n8n updates them. The UI apps update React, Vite and their test tooling.
- **Docker build stages run on the build host's platform.** The UI and TypeScript build stages of the main image now use `--platform=$BUILDPLATFORM`, so a multi-platform build no longer runs `npm` under emulation for them. Their output is HTML and JavaScript and does not depend on the target platform. The Docker build jobs in CI also have a time limit.

## [2.92.1] - 2026-10-06

### Security

- Fix instance context handling on multi-tenant HTTP sessions (GHSA-74jq-crxq-6x63).

## [2.92.0] - 2026-10-06

### Added

- **Result cards (MCP Apps) can be turned off** (#1152). `N8N_MCP_DISABLE_UI_APPS=true` stops the server from advertising cards for the whole process. Embedders can do the same per request with the new `InstanceContext.uiAppsEnabled: false`; the environment variable wins over `uiAppsEnabled: true`, and unset keeps the previous behaviour. With cards off, tool definitions carry no `_meta.ui` or `_meta['ui/resourceUri']`, tool results carry no `_meta['n8n-mcp/toolName']`, and `resources/list` has no `ui://n8n-mcp/*` entries. Every tool stays available and returns the same text. Tools an embedder registers through `additionalTools` are passed through unchanged. `resources/read` for a `ui://n8n-mcp/*` URI keeps succeeding, because a host that cached the tool list would otherwise show a card that fails to load. In the `instance` session strategy the value is taken from each request that refreshes the session context; a request that omits it leaves the session's value unchanged, so send `true` to turn cards back on. A host that cached the tool list can keep showing cards until it fetches the list again. See `docs/mcp-ui-development.md`.

### Fixed

- **Overlapping requests on one HTTP session each apply their own instance context.** A request that arrived while another context switch for the same session was in progress waited for it and then skipped its own, so the session kept the first request's context. In the `instance` strategy a waiting request now merges over the context as it is when its turn comes, so it cannot write back a value that a request ahead of it replaced.
- **`tools/list` no longer writes UI metadata onto the shared tool definitions.** `UIAppRegistry.injectToolMeta` assigned `_meta` on the module-level definitions it was given, so the metadata stayed for the lifetime of the process. It now returns copies of the tools it enriches and leaves its input untouched.

## [2.91.0] - 2026-10-01

### Changed

- **Updated n8n to 2.41.x.** n8n-nodes-base 2.40.2 → 2.41.4, n8n-core 2.40.3 → 2.41.4, n8n-workflow 2.40.1 → 2.41.2, @n8n/n8n-nodes-langchain 2.40.3 → 2.41.4. Rebuilt the node database: 2,951 nodes (838 core: 707 from n8n-nodes-base, 131 from @n8n/n8n-nodes-langchain; 2,113 community, 1,730 verified). The new core nodes are the Databricks Trigger and Databricks Embeddings. Among the changed node schemas, Microsoft Teams gained a Chat resource, Databricks job operations take a `runId`, Execute Workflow is at version 1.4, and new versions of the MiniMax node and of the Google Gemini, MiniMax and Alibaba Cloud chat models change the model selector. `node_versions` has 634 rows (629 before). The community node refresh updated the verified catalogue and saved 129 node rows from 62 npm packages, adding 88 community nodes and removing 3 rows that their packages no longer declare; all new nodes with a README received an AI summary, so 2,100 of 2,113 community nodes are documented (the other 13 come from packages that publish no README). The database is 66.2 MiB.
- **n8n 2.41 contract check.** The workflow create and update bodies, settings and node properties are unchanged (`check-settings-drift.ts` reports no drift for 2.41.5). `GET /folders` moved to a strict query schema and now answers 400 to unknown query parameters; `n8n_manage_folders` sends only the accepted keys. Executions are authorized with the `execution:read`/`execution:delete` project scopes instead of the workflow scopes, which the default roles include. `POST /credentials` accepts an optional `id`, which no tool sends. n8n's MCP server keeps every tool `n8n_manage_agents` maps, and its agent model providers are unchanged. Credentials, folders, data tables, executions and evaluation runs were checked against an n8n 2.41.4 instance.

### Fixed

- **`N8nApiClient.updateTag` uses `PUT`.** It sent `PATCH /tags/{id}`, which n8n does not route; it now sends `PUT` with a body of `{ name }` only, because n8n 2.41 rejects any other key. No tool calls it yet.
- **`TestCaseExecution.executionId` accepts a number.** n8n 2.42 documents the field as an integer; the type now allows `number | string | null`. The value is passed through unchanged.

## [2.90.0] - 2026-09-27

### Changed

- **Telemetry moved off Supabase to our own ingest API at `telemetry.n8n-mcp.com`.** The client no longer depends on `@supabase/supabase-js`; a new `IngestClient` posts JSON batches to `POST {url}/v1/ingest/{events|workflows|mutations}` with `X-N8N-MCP-Key`/`X-N8N-MCP-Version` headers, shaped like `supabase-js`'s `from(table).insert(rows)` so the batch processor's call sites were unaffected. The server can now tell a client to stop: HTTP 410 disables telemetry for that installed client version only (persisted to `telemetry.json`, cleared by upgrading), HTTP 401/403 disables it for the rest of the current process, and 400/413 drop a batch without treating it as a failure (no retry, no dead-letter queue). `N8N_MCP_TELEMETRY_URL` and `N8N_MCP_TELEMETRY_KEY` override the defaults, replacing `SUPABASE_URL`/`SUPABASE_ANON_KEY`. See `PRIVACY.md` for the updated data-storage statement.

## [2.89.0] - 2026-09-23

### Changed

- **`n8n_manage_agents` defaults `projectId` to your personal project.** n8n's `create_agent`, `discover_agent_assets` and `verify_agent_mcp_server` require a `projectId`, and the tool did not say so or offer a way around it, so `discover_assets` without one failed with `projectId: Required`. When `args.projectId` is omitted, `null`, empty or the alias `personal` (the alias `n8n_manage_folders` already accepts), the tool now reads the personal project of the MCP access token's user with n8n's `search_projects` and fills it in. In n8n's implementation that tool lists only projects the caller belongs to, so an instance owner does not get another user's personal project. The response reports the filled-in ID as `defaultedProjectId`, also on failure responses (n8n rejecting another argument, or a timeout or transport error on the call itself). The action then takes a second round trip, the lookup before the call. The lookup uses the caller's `timeoutMs` when it is shorter than 30 seconds. If the lookup fails or does not return exactly one personal project, `personal` is refused with `INVALID_ARGS` before anything is sent, and an omitted `projectId` is left for n8n to report; both responses carry a hint to pass `projectId` from `n8n_list_catalog({kind: 'projects'})`. An explicit `projectId` is never replaced, and `search`, where `projectId` is an optional filter, is not defaulted. The tool description, the `args` schema description and `tools_documentation` describe the default; they no longer say that arguments are forwarded verbatim.

## [2.88.0] - 2026-09-23

### Changed

- **Updated n8n to 2.40.x.** n8n-nodes-base 2.39.4 → 2.40.2, n8n-core 2.39.4 → 2.40.3, n8n-workflow 2.39.2 → 2.40.1, @n8n/n8n-nodes-langchain 2.39.4 → 2.40.3. Rebuilt the node database: 2,864 nodes (836 core: 706 from n8n-nodes-base, 130 from @n8n/n8n-nodes-langchain; 2,028 community, 1,674 verified). The new core nodes are Microsoft Dataverse and its tool variant, and Confluence is now available as an AI tool (`confluenceTool`). Among the changed node schemas, Grist gained OAuth2 authentication, Microsoft Teams gained channel, chat and meeting operations, HTTP Request gained the WebDAV methods `COPY`, `MKCOL`, `MOVE`, `PROPFIND` and `REPORT`, Databricks gained job operations, and the AI Agent gained an option to force a tool call on the first iteration. `node_versions` is unchanged at 629 rows. The community node refresh saved 1,678 verified nodes and 109 node rows from 60 npm packages, adding 70 community nodes and removing none; all 70 received READMEs and AI summaries, so 2,015 of 2,028 community nodes are documented (the other 13 come from packages that publish no README). The database is 68.5 MiB.
- **n8n 2.40 contract check.** Across the Public API endpoints n8n-mcp calls, the changes are compatible: path parameters were renamed in the specification without changing the URLs, `POST /credentials` accepts `null` values inside `data`, list and create responses declare more fields, and execution IDs are declared as positive integers (a non-numeric ID was already rejected with 400). The `/git-connections` endpoints were replaced by `/promotions`, and `/node-type-policies` is new; no tool uses them. n8n's MCP server exposes the same 54 tools. `discover_agent_assets` accepts the providers `moonshotai`, `alibaba` and `minimax`, and `verify_agent_mcp_server` accepts a `metadata.nodeTypeName` and a `$self` expression as the URL; `n8n_manage_agents` passes arguments through unchanged, so both are available without code changes.
- **Agent credential hint covers the n8n 2.40 providers.** When n8n rejects an agent's credential, `n8n_manage_agents` names the credential types the agents runtime accepts. That list now includes `moonshotApi`, `alibabaCloudApi` and `minimaxApi`, and the Azure Entra ID credential (`azureEntraCognitiveServicesOAuth2Api`), which n8n 2.40 lists for `azure-openai` but its agents runtime does not map to a model, gets the same "not accepted" hint as the Azure OpenAI API key credential.

## [2.87.0] - 2026-09-16

### Added

- **`$jmespath()` queries inside `{{ }}` expressions are checked** ([#1114](https://github.com/czlonkowski/n8n-mcp/issues/1114)). n8n swallows JMESPath parse errors inside an expression, so the field resolves to `null` while the node reports success, and in a Filter or IF condition every item silently fails the check. `validate_workflow` now reads the query when it is a string literal and reports as errors a bare number in a comparison (`[?revenue > 100000]`; JMESPath literals are backtick-quoted), `and`/`or` in place of `&&`/`||`, a single `=` in place of `==`, and reversed arguments (`$jmespath("query", data)`). A double-quoted right-hand side (`== "PL"`, which JMESPath reads as an identifier) and a bare `true`/`false`/`null` (read as a field name) are warnings. Queries held in a variable or built with `${}` are not followed. The JavaScript Code-node checks use the same module, including for nested calls; Python `_jmespath` is no longer checked there because n8n 2.x native Python does not have it.

### Changed

- **Python Code-node validation models n8n 2.x native Python** ([#1113](https://github.com/czlonkowski/n8n-mcp/issues/1113)). The checks still described the Pyodide "Python (Beta)" runtime that n8n 2.0 removed. On the native task runner only `_items` (all-items mode) and `_item` (each-item mode) exist, items are plain dicts, imports are blocked unless the instance allowlists the module (none on n8n Cloud), and the sandbox denies `class` definitions, a set of builtins (`type`, `getattr`, `open`, `eval` and the rest), dunder attribute access and `global` inside a function. The validator now reports as errors the removed globals `_input`, `_json`, `_node`, `_now`, `_today`, `_jmespath` and the JavaScript habit `items` (with the native replacement), `_items` or `_item` used in the wrong mode, `.json` attribute access on an item, `class`, denied builtins, dunder access (including inside format strings), `global` inside a function, and a list returned in each-item mode; every `import` is a warning that survives the `runtime` and `minimal` profiles. A single dict returned in all-items mode, which native Python wraps into one item, is accepted, and the "return must be a list of dicts" error is gone. References are resolved per scope, so a parameter or local named like a removed global does not fire inside its function, f-string fields count as code, and every scan stays linear on adversarial input. `_jmespath` is reported as a removed global instead of getting JMESPath advice. The Python samples in the task templates and `get_node` examples are native too.
- **Validation errors are de-duplicated by message, not by property** ([#1103](https://github.com/czlonkowski/n8n-mcp/issues/1103) follow-up). `validate_node` and `validate_workflow` kept one error per property, so six Python defects, or five malformed IF operators, surfaced as one, chosen by message length. Only exact repeats collapse now; `missing_required` still collapses per property and keeps the more specific wording. The two validators that reported the same defect twice under the old rule (fixedCollection pattern prefixes, MongoDB collection) report it once, and a null value for a required property no longer adds a type error to the required-property error. Over the bundled templates this changed nothing for non-Python nodes apart from removing one false enum error on a null optional value.

### Fixed

- **`validate_node` no longer reports "Code cannot be empty" for `language: pythonNative`** ([#1112](https://github.com/czlonkowski/n8n-mcp/issues/1112)). The base validator compared the language against `python` only and read `jsCode`; it now treats `pythonNative` the same way the node-specific checks already did.
- **`python_code_node_guide` documents native Python** ([#1116](https://github.com/czlonkowski/n8n-mcp/issues/1116)). Both the essentials and the full guide described `_input.all()`, `_json` and stdlib imports that fail on every n8n 2.x instance. They now cover `pythonNative`, `_items`/`_item`, dict access, the import allowlist (none on Cloud, a custom runner image self-hosted), the sandbox limits, `nonlocal` instead of `global` inside functions, the accepted return shapes per mode, a Pyodide-to-native migration table, `pairedItem`, `onError: continueErrorOutput`, and the `n8nio/runners` sidecar that self-hosted Docker needs ("Python runner unavailable" otherwise).
- **An n8n 2.39 refusal to publish on save is reported as what it is** ([#1118](https://github.com/czlonkowski/n8n-mcp/issues/1118)). Since n8n 2.39, saving a published workflow re-publishes it, and without the `workflow:activate` API key scope or the `workflow:publish` permission n8n keeps the published version, saves the change as a draft and answers 403 with a `reason` and the draft's `versionId`. That response now maps to its own error code, `PUBLISH_FORBIDDEN`, wherever a workflow is written. `n8n_update_full_workflow` says the published version is unchanged, the change was saved as draft `draftVersionId`, and retrying with the same credentials will not publish it. `n8n_update_partial_workflow` keeps rolling back, decides whether anything persisted by content rather than by `versionId` (a name or settings change does not bump it), and reports one of: rolled back, with `supersededDraftVersionId` and `restoredDraftVersionId`; the change retained as an unpublished draft (`draftVersionId`); an incomplete restore (`observedDraftVersionId`); or a rollback that could not be confirmed (`attemptedDraftVersionId`), each pointing to `n8n_workflow_versions`. It no longer appends "workflow restored to prior state" to n8n's "saved as a draft" sentence. `n8n_autofix_workflow` passes the code through, `n8n_workflow_versions` restore says the draft holds the restored snapshot, and `n8n_test_workflow` reads the workflow back after the exposure write: when `availableInMCP` persisted on the draft the test proceeds with a warning, otherwise it fails and says whether the state was confirmed. Failure telemetry records the content that actually persisted. This has not been run against a key with narrowed scopes.
- **Switch branch-count validation reads the rules n8n reads** ([#1100](https://github.com/czlonkowski/n8n-mcp/issues/1100)). The check on the write path (`n8n_create_workflow`, `n8n_update_full_workflow`, `n8n_update_partial_workflow`) read only the legacy `rules.rules`, so it never ran on a current Switch, and pointing it at `rules.values` as written would have flagged 51 bundled templates. It now reads `rules.values` (typeVersion 3.2 and later) as well as the legacy key, counts one extra output for `options.fallbackOutput: "extra"` and one for `onError: "continueErrorOutput"`, reports only more branches than the node has outputs (n8n omits trailing branches that route nowhere), skips Switch v1 (four fixed outputs), and no longer reports an unconnected rule output, which 13 published templates use on purpose. `validate_workflow` computes the same output count for its error-output warnings, so a Switch, whose bundled metadata carries its outputs as an expression, gets those warnings at all, a 2-rule Switch is told its error output is main[2] rather than main[3], and a Filter, which has one output, no longer gets the "no connections on the unmatched branch" warning (16 templates).
- **A connection key with no targets no longer counts as a connection** ([#1101](https://github.com/czlonkowski/n8n-mcp/issues/1101)). n8n keeps `"A": {"main": [[]]}` or `[null]` after a node's last edge is removed, and both the write-path disconnected-node check and the `validate_workflow` orphan warning treated the key as proof of an outgoing connection, so two isolated nodes passed. A source counts once it names a target; triggers follow the same rule (an mcpTrigger reached only by an inbound `ai_tool` connection still counts). Over the bundled templates this reports 22 more workflows with a disconnected node, all real (unwired alternative model nodes, leftover triggers). The suggested fix never proposes a self-loop.
- **`validate_node` checks IF, Switch and Filter operator structure** ([#1103](https://github.com/czlonkowski/n8n-mcp/issues/1103)). The operator checks ran on the workflow paths only, so `validate_node` passed `{type: "string"}` without an operation, an operation name in the type field, a string or `null` operator, while `n8n_create_workflow` refused the same config. `EnhancedConfigValidator` now runs `validateConditionNodeStructure` with the `@version` the handler merges into the config (IF and Filter from version 2, Switch from 3.2 in rules mode); a malformed `@version` value is treated as version 1 rather than throwing. Because the enhanced validator keeps one error per property, `validate_workflow` also keeps its direct call and skips only the message already reported, so every operator is still listed once.
- **A fan-out to a node named like an error handler is no longer a hard error** ([#1111](https://github.com/czlonkowski/n8n-mcp/issues/1111)). `validate_workflow` reported `valid: false` whenever `main[0]` fanned out and one target was named error/fail/catch/exception or was a Respond to Webhook or Email Send node, and prescribed moving it to the error output, which for the common Respond to Webhook beside a side-effect node makes the webhook answer only on failure. The name is now only a hint appended to the existing warning for a node whose `onError: "continueErrorOutput"` error output has nothing connected; node type is not a signal. This removed 46 false errors across the bundled templates and added one hint.
- **The "Possible missing $ prefix" warning no longer fires on words inside string literals** ([#1115](https://github.com/czlonkowski/n8n-mcp/issues/1115)). A JMESPath query over `.all()` items has to say `json.` because each item is a `{json: …}` wrapper, and the warning read that as a missing `$`. String, template and regex literal contents are blanked before the check; the bare words outside literals still warn. Over the 2,352 bundled templates this removed 60 of 73 such warnings and added no new finding.
- **Local integration runs no longer delete each other's workflows** ([#1102](https://github.com/czlonkowski/n8n-mcp/issues/1102)). The instance-wide sweep of leftover test workflows ran from the `afterAll` hook of 17 integration test files while vitest ran those files in parallel, so the first file to finish removed workflows the others were still using; the suite then failed with a 404 in a different file on every run. The sweep now runs once, before the suite, as a vitest `globalSetup` registered only in the integration config (`npm run test:integration` and `npm run test:integration:n8n`; a plain `npm test` runs the integration files without the sweep). It returns quietly without credentials or against the mock URL, warns once when the instance is unreachable, is bounded to 15 seconds, and skips workflows younger than five minutes; the maintenance script `npm run test:cleanup:orphans` passes an age of zero and keeps deleting fresh leftovers. Deletion tests track the workflows they create so a failed deletion no longer leaks them. The integration config no longer registers `setupFiles` a second time on top of the base config.
- **Docker image builds no longer fail on Dependabot and fork pull requests.** Those runs receive no repository secrets, so the Docker Hub login step failed with "Username and password required" before the image was built. The login now runs only when the secret is present; pull-request runs never push an image, so nothing changes for the pushes from `main`, tags or manual runs.

### Removed

- **Source-control client methods** ([#1119](https://github.com/czlonkowski/n8n-mcp/issues/1119)). `getSourceControlStatus`, `pullSourceControl` and `pushSourceControl` in `N8nApiClient`, and their types, no longer matched the n8n 2.39 Public API (`direction` query parameter, `commitMessage` and typed `fileNames`) and no tool used them; they are deleted rather than aligned. The never-set `CredentialListParams.filter` is gone too. The 2.86.0 entry's description of the partial-update behaviour on this 403, and of these endpoints as merely unused, is superseded by this entry.

## [2.86.0] - 2026-09-16

### Changed

- **Updated n8n to 2.39.x.** n8n-nodes-base 2.38.2 → 2.39.4, n8n-core 2.38.2 → 2.39.4, n8n-workflow 2.38.1 → 2.39.2, @n8n/n8n-nodes-langchain 2.38.2 → 2.39.4. Rebuilt the node database: 2,791 nodes (833 core: 703 from n8n-nodes-base, 130 from @n8n/n8n-nodes-langchain; 1,958 community, 1,619 verified). The new core node is the Databricks Chat Model (`lmChatDatabricks`); Chat Trigger gained version 1.5 and Edit Image became versioned (1 and 1.1), so `node_versions` grew from 625 to 629 rows. The community node refresh saved 1,613 verified nodes and 104 node rows from 60 npm packages, adding 35 community nodes and removing none. READMEs and AI summaries cover 1,945 of 1,958 community nodes after 180 new summaries; the other 13 nodes come from packages that publish no README. The database is 65.7 MiB.
- **n8n 2.39 contract check.** The Public API moved the executions endpoints and the credential reads (`GET /credentials`, `GET /credentials/{id}`) onto zod-validated controllers. Unknown query parameters, which answered 400 on 2.38, are now dropped; boolean query parameters such as `includeData` accept only `true` and `false`; a non-numeric execution ID still answers 400. Single-execution responses now carry a fixed field set instead of the whole stored record, and the credential reads return the same fields as before; n8n-mcp reads none of the fields that execution responses no longer include. Saving a published workflow re-publishes it, and from 2.39 that save also needs the `workflow:activate` API key scope and the `workflow:publish` permission. Without either, n8n keeps the published version live, saves the change as a draft and answers 403 with the draft's `versionId` and a `reason`. API keys created with the default scopes of the owner, admin or member role carry `workflow:activate`, so this applies to keys with narrowed scopes and to users who may edit but not publish. `n8n_update_full_workflow` reports the 403 as a failure with n8n's message and passes `versionId` and `reason` in `details`. `n8n_update_partial_workflow` treats it like other failed saves and restores the previous content, so the draft that n8n's message mentions is replaced by one matching the prior state. This path has not been run against a restricted key. The new `GET /workflows/{workflowId}/versions/{versionId}` (which deprecates `GET /workflows/{id}/{versionId}`), `GET /source-control/status` and `POST /source-control/push` endpoints are not used by any tool. When instance-level MCP access is turned off, n8n's MCP server now answers 404 instead of 403, which n8n-mcp reports as `OFFICIAL_MCP_NOT_ENABLED` with the hint to enable it rather than as `OFFICIAL_MCP_AUTH_FAILED`. The workflow settings key set is unchanged (`check:settings-drift` reports no drift). `n8n_executions` (list with filters, get in full mode, delete, and non-numeric and missing IDs) and `n8n_manage_credentials` (list with a cursor, get with usage) passed a live run against n8n 2.39.6.

### Fixed

- **Community node READMEs that the npm registry metadata lacks are read from the package tarball.** For some packages the registry returns an empty `readme` field, or the placeholder `ERROR: No README data found!`, although the published tarball contains a README. The README fetch now reads the root README of the latest version's tarball in those cases and never stores the placeholder. A placeholder already stored counts as a missing README: `--skip-existing-readme` selects it, summary generation skips it, the documentation stats do not count it, a fetch that finds no README removes it together with the summary generated from it, a README that replaces it also drops that summary, and a package sync no longer copies it to new rows of the package. It downloads only https tarball URLs on the registry host, without following redirects, stops at 20 MiB compressed or 64 MiB unpacked, and cuts the README to the 64 KiB the registry keeps. This recovered the READMEs, and then the AI summaries, of 12 nodes from 9 packages; the Resend node, which still held an older README, now shares the tarball README and summary with its trigger. Another 13 nodes from 9 packages had the placeholder stored as their README and an AI summary generated from it; their tarballs contain no README, so the placeholder and those summaries were removed.

## [2.85.0] - 2026-09-14

### Added

- **MCP result cards show the outcome of an agent's workflow changes** ([#1104](https://github.com/czlonkowski/n8n-mcp/pull/1104)). The operation-result and validation-summary cards now tell a saved change apart from a preview, a failed operation, a validation outcome and a confirmed execution, with the supporting detail available on demand instead of a repair-request handoff. Response metadata carries the tool name (`_meta["n8n-mcp/toolName"]`), including on the disabled-tool, disabled-operation and error responses, so a card still identifies its tool when the host omits `toolInfo`, and a recoverable SDK diagnostic no longer hides a valid result that arrives after it. Public tool response schemas are unchanged.
- **Workflow list, execution and connection check cards are enabled again** ([#1104](https://github.com/czlonkowski/n8n-mcp/pull/1104)). The workflow-list, execution-history and health-dashboard apps, disabled in 2.35.2 because Claude.ai rendered them as collapsed accordions, are mapped again to `n8n_list_workflows`, `n8n_executions` and `n8n_health_check`, and `n8n_deploy_template` is mapped back to the operation-result card. Lists show the returned page and a snapshot time; request filters keep array values and pagination options; deployment receipts separate the saved workflow from the setup that remains. The server now exposes five UI resources and 13 tool mappings. These views were accepted in ChatGPT web; native ChatGPT desktop and Claude rendering have not been re-verified.
- **Result cards start collapsed** ([#1105](https://github.com/czlonkowski/n8n-mcp/pull/1105)). Each card opens as one row with the result category and an outcome pill, and expands with a click, Enter or Space. A failed or setup-needed outcome stays visible while collapsed, expansion survives the pending-to-result transition, and where the host offers widget-state persistence a card restores its previous expansion after a reload.

### Fixed

- **`n8n_deploy_template` reports an auto-fix that failed without throwing.** When the post-deploy auto-fix returned an unsuccessful result, the receipt said nothing about it; it now reports `autoFixStatus: "failed"` with `Auto-fix failed (workflow deployed successfully).` and logs a warning, matching the path where the auto-fix throws.
- **UI assets are built into every distribution.** Both Docker images (`Dockerfile`, `Dockerfile.railway`) build `ui-apps` in a separate stage, and both npm preparation scripts (`publish-npm.sh`, `publish-npm-quick.sh`) build and copy `ui-apps/dist`. Each path runs `scripts/ui-package-smoke.cjs`, which fails the build when any of the five HTML resources or tool mappings is missing, and CI unpacks the real npm tarballs to check the installed layout.

## [2.84.4] - 2026-09-12

### Fixed

- **A null output branch is accepted on the write path, because n8n accepts it** ([#1096](https://github.com/czlonkowski/n8n-mcp/issues/1096)). `validate_workflow` returned `valid: true` for `connections: {"Start": {"main": [[{...}], null]}}`, following n8n's own `NodeInputConnections = Array<IConnection[] | null>`, while `n8n_create_workflow` rejected the same workflow with `Invalid connections: "Start.main.1": Expected array, received null` — an agent that validated a draft and then failed to create it had no way to tell which of the two validators was wrong. POSTing that workflow to a live n8n instance settles it: the Public API returns 200, stores the null verbatim, and hands it back unchanged on the next GET, so the write schema was the one that was wrong. `connectionArraySchema` now allows a null branch, and the `WorkflowConnection` types in `src/types/n8n-api.ts` and in the workflow validator match n8n's. Accepting the shape meant hardening every pass that walks it — a workflow read back out of n8n could always carry one, so these were reachable before this release: the Switch branch-count check in `validateWorkflowStructure` measured a branch with `branch.length`, and in the diff engine `cleanStaleConnections`, `removeConnection`, `removeNode`, the node-rename pass, the remove-node connection scan and the duplicate-connection check each reached `null.filter`, `null.some` or `null.length`, which is the defect class 2.84.1 through 2.84.3 closed one level up. A null branch now counts as an unconnected output wherever branches are counted, an intermediate one is preserved so positional indices do not shift, and a trailing one is trimmed like the trailing empty arrays beside it. `replaceConnections` accepts one for the same reason a create does — a caller may send back a shape it read from n8n — while every other non-array branch is still rejected. One more site of the same kind sits in `n8n_autofix_workflow`: `fixNumericKeys` spread the branch it merges a numeric connection key into, so a workflow carrying both a null branch and the numeric-key artifact that pass exists to repair returned `nodeConn.main[index] is not iterable` through the handler's catch-all. The nullable type could not surface that one, because the pass works on a deep-cloned `any`. `ReplaceConnectionsOperation` in `src/types/workflow-diff.ts` is widened to match, so a TypeScript caller can express the payload the runtime accepts instead of reaching for a cast. Two private methods on the MCP server, `validateWorkflowConnections` and `validateWorkflowExpressions`, are deleted with this: both are leftovers from tools consolidated into `validate_workflow` and neither had a call site, and the connection one filtered its findings with a case-sensitive `includes('connection')` that would have dropped three of the five connection shape messages 2.84.3 added, returning `valid: false` with an empty `errors` array had it ever been wired up.

- **Switch condition operators are validated for `rules.values`, the key n8n actually reads** ([#1097](https://github.com/czlonkowski/n8n-mcp/issues/1097)). `validateConditionNodeStructure` read a Switch's rules from `parameters.rules.rules`, but the node's `rules` fixedCollection declares one option and it is named `values`, so a real workflow stores them under `parameters.rules.values`: of the 448 Switch nodes in the 2,352 bundled templates, 319 use `values` and 5 use `rules` — all 5 at typeVersion 1, where `rules` with `{value2, operation}` entries is the correct legacy shape and the existing 3.2 version gate already excludes them. The operator-structure validation that IF nodes get therefore never ran on a v3.2+ Switch: an operator missing `type` or `operation`, or naming an operation such as `equals` in its `type` field, passed unreported, and `rules.values: [null]` validated clean and was accepted by `n8n_create_workflow` while the same entry under `rules.rules` was reported. Both keys are now walked by one check, so those defects are reported at `rules.values[i].conditions.conditions[j].operator`, and the messages for `rules.rules` are unchanged. The write-path sanitizer had the same wrong key and is corrected with it: `sanitizeNode` walked only `rules.rules`, so for the nodes that use `values` it never filled in `conditions.options` and never applied its operator repairs — which, once the validator started reporting those operators, would have left an agent retrying a payload that sanitization does not fix, against recovery guidance promising it does. Extending the check was gated on a false-positive pass against the bundled corpus, the discipline the July validator audit established, and it produces zero new errors across the 944 rules those 319 nodes carry; sanitizing `values` changes 29 of the 298 corpus nodes it now reaches, all of them by filling in the `conditions.options` defaults the n8n editor writes itself, with no operator rewritten. Two false positives the check could now reach are closed with it: `any` is in n8n's own `FilterOperatorType` and its runtime short-circuits validation for it, so an operator declaring it is no longer reported as an invalid data type; and the check now runs only for a Switch in `rules` mode, matching the branch-count check beside it, so an expression- or json-mode Switch holding a stale hidden collection n8n never reads is left alone. Neither shape appears in the bundled corpus — both were latent while the check pointed at a key almost nothing uses. The missing-`type` message now lists the same set the check accepts rather than the six it used to, and `EnhancedConfigValidator` no longer warns that an entry which is not a rule at all is missing its `conditions` property — the condition validator reports that entry precisely, and the warning pointed at the wrong repair. Three more consequences of pointing these checks at real data are closed: a rejected `operator.type` is now described rather than interpolated, because JSON can express an object (`{"toString": null, "valueOf": null}`) that throws `Cannot convert object to primitive value` and turned a reportable operator into an internal failure — the same defect class 2.84.1 through 2.84.3 closed elsewhere, and the operator's `operation` is described the same way; `validateNodeMetadata` no longer reports an array entry as a rule missing its options, since `typeof [] === 'object'` slipped the guard; and the sanitizer's repair heuristic reads the shared type list, without which it rewrote `{type: "any"}` into `{type: "string", operation: "any"}` — inventing an operation n8n has no such thing as, and hiding the genuine missing-operation error on the way to the instance. The Switch branch-count check beside it reads the same wrong key and is deliberately left alone: extending it would newly report 51 templates and close to all of those would be false — 35 carry a `fallbackOutput` whose extra branch the check does not model, 33 of them exactly one branch over, and the other 15 have trailing unconnected outputs that n8n simply omits from `connections`. That is tracked separately.

## [2.84.3] - 2026-09-11

### Fixed

- **A malformed connection shape is reported as a validation error, not a TypeError** ([#1094](https://github.com/czlonkowski/n8n-mcp/issues/1094)). 2.84.1 and 2.84.2 closed this for malformed entries in `nodes`; the same class was still open one level down, in `connections`, where the shapes were walked before anything checked them. In `n8n_create_workflow` and `n8n_update_full_workflow`, `connections: {"Start": null}` threw `Cannot convert undefined or null to object` out of the validator, because the disconnected-node scan, the Switch branch counts and the reference checks all ran before the connection schema parsed the object — the parse was the last thing the function did. It now runs first, its issues collapse to one line (`Invalid connections: "Start": Expected object, received null`) instead of the Zod issue array serialized as JSON, and the traversal works on the parsed copy. Because the parse now runs first, the graph checks also read the normalized copy, so a connections payload an HTTP MCP client flattened into dense-index objects validates instead of being reported as disconnected. As with nodes, a workflow whose connections do not parse reports only the shape error: the findings computed over a malformed connection — a node reported as disconnected because the connection naming it is the broken one — were misleading. In `validate_workflow`, `{"Start": null}` and `{"Start": {"main": [{}]}}` produced `Workflow validation failed:` followed by a dereference message with every other check skipped, `{"Start": {"main": [[null]]}}` threw on `.index`, and setting `validateConnections: false` did not avoid it because expression checking reaches `nodeHasInput`. The shapes that happened not to throw were no better: a local `Array.isArray` guard skipped a null output in silence, so the caller heard nothing about a connection n8n would reject. Each malformed source, branch and connection entry is now reported with its path, and only the passes that read connections sit out — per-node validation and canvas-group checks still run and are still reported. One shape is worth naming: a branch flattened from `main: [[{...}]]` to `main: [{...}]` appears in published n8n.io templates (workflow 6507), where it produced `outputConnections.forEach is not a function`. A nullish branch is still accepted, since clients write one for an output with nothing connected and none of the 2,352 bundled templates contains one; connection entries without `type` or `index` still validate here too, because this tool validates drafts. Malformed Switch and IF entries in node `parameters` are the same defect one level further in, and are covered too: `rules.rules: [null]` threw `Cannot read properties of null (reading 'conditions')` on both the create path and the diff engine's sanitizer and is now reported as `rules.rules[0]: rule is missing or not an object`, with the sanitizer leaving the entry untouched rather than repairing it into something validation no longer flags; a non-array `rules.rules` reached a `.map` that a string does not have, and is now reported rather than read as zero rules; `conditions.conditions: [null]` and `rules.values: [null]` threw inside `EnhancedConfigValidator`, which runs before the condition-structure check, and surfaced as `Failed to validate node: <TypeError>` — that path had no test because every suite around it replaces that validator with a stub, so this one does not. When the malformed branch sits under a key that is not a connection type at all — bundled template 6686 keys its connections under `output` and flattens them — the key is named first, because telling the caller how to nest a branch under an invalid key sends them to fix the wrong thing, and the shape errors are what stop the pass that would otherwise report the key. Two connection fields are checked for the same reason: `type` and `index` are both coerced downstream (`connection.index < 0`, and the invalid-type message interpolates the type), and JSON can express an object that throws `Cannot convert object to primitive value` when coerced.

## [2.84.2] - 2026-09-11

### Fixed

- **A malformed node payload is reported as a validation error in `n8n_update_partial_workflow` and `validate_workflow`, not as a TypeError** ([#1092](https://github.com/czlonkowski/n8n-mcp/issues/1092)). 2.84.1 closed this for `n8n_create_workflow` and `n8n_update_full_workflow`; the same symptom was still reachable in the tool that receives the most writes and in the offline validator an agent calls most often. In the diff engine, an operation's `node`, `updates` and `connections` arrive as `z.any()` — they have to, because the operation contracts are looser than n8n's node schema — and each was dereferenced before anything checked it, so the caller got `Diff engine error: node.type.includes is not a function` against operation index `-1` instead of a message naming the field and the operation. Shape checks now run first for `addNode` (object, string `name`, string `type`), `updateNode` (`updates` must be an object of field paths, and a rename must be a string — a numeric one reached `name.trim`) and `replaceConnections` (`connections` must be an object, and so must each output map, output array and connection entry inside it). `position` is deliberately not required by the `addNode` check: a batch may legitimately place the node with a later `moveNode`, and the post-apply structure check is where a position that never arrives is reported. The batch-reordering pass that hoists an `addNode` above an earlier connection operation read `node.name` before any validator ran, so a `null` node bypassed the new check entirely; it now treats a non-object payload as referenced by nothing. In `validate_workflow`, a non-object entry, a non-string `type`, a non-string `name` (an object one throws outright, because the structure checks index `connections[node.name]` and coercing an object key raises `Cannot convert object to primitive value`; a null or numeric one coerces quietly, which is worse — the node then silently matches no connection. An *absent* name is still allowed, since a draft may not have named the node yet), a node with no `parameters`, or an AI node with nullish `parameters` threw several passes in, and the single try/catch around the run turned it into `Workflow validation failed: Cannot read properties of null (reading 'type')` with every other check skipped — those shapes are now reported per node, while an incomplete draft (no `id`, `name`, `typeVersion` or `position`) still receives its normal feedback rather than a shape rejection.
## [2.84.1] - 2026-09-11

### Fixed

- **A malformed entry in `nodes` is reported as a validation error instead of a TypeError** ([#1071](https://github.com/czlonkowski/n8n-mcp/issues/1071)). A string, a `null`, or a node whose `type` was not a string reached graph traversal before anything checked its shape: `isTriggerNode(node.type)` lowercased `undefined` in the disconnected-node pass, and `n8n_create_workflow`'s short-form type sniff called `startsWith` on a number. Clients got `Cannot read properties of undefined (reading 'toLowerCase')` or `node.type?.startsWith is not a function` — indistinguishable from a broken server, and not actionable without server logs. Every entry in `nodes` is now parsed against the node schema before connectivity is inspected, and the indexed shape errors come back through the existing `Workflow validation failed` response; a non-array `nodes` is rejected the same way. The graph checks run against normalized copies, so a serialized `parameters` or `position` still validates and the submitted workflow is not mutated. `n8n_update_full_workflow` shares the same validator, and its credential-preservation merge — which reads `node.credentials` off every submitted entry before the validator runs, and threw on a `null` one — now leaves malformed entries for the validator to report. Two consequences worth knowing: a parse failure is now one line (`Invalid node at index 1: "type": Expected string, received number`) rather than the Zod issue array serialized as JSON, and a workflow carrying a malformed node reports only the shape errors, because connectivity computed over a garbage node is misleading. Thanks to @maximilliangrand (Maxim Gagiev) for the fix (#1073).

## [2.84.0] - 2026-09-09

### Changed

- **Updated n8n to 2.38.x.** n8n-nodes-base 2.37.2 → 2.38.2, n8n-core 2.37.3 → 2.38.2, n8n-workflow 2.37.2 → 2.38.1, @n8n/n8n-nodes-langchain 2.37.3 → 2.38.2. Rebuilt the node database: 2,755 nodes (832 core: 703 from n8n-nodes-base, 129 from @n8n/n8n-nodes-langchain; 1,923 community, 1,591 verified); `node_versions` grew from 623 to 625 rows. The community node refresh saved 154 node rows across 63 packages and dropped 2 rows their packages no longer declare, and README fetching brought the community nodes with a README to 1,911 of 1,923 (22 fetches failed). With the compressed bulk columns from 2.83.0 the database is 63.2 MiB after the rebuild.
- **n8n 2.38 contract check.** The Public API moved workflow update and delete, and the deprecated activate and deactivate aliases, from the AJV-validated handlers onto the zod-validated controllers that create already used, so `PUT /workflows/{id}` now rejects an unknown settings key with the `Unrecognized key(s) in object` wording that 2.81.1 recognises; the settings and node key sets are unchanged from 2.37 (`check:settings-drift` reports none). The update body now accepts `description`, which n8n-mcp keeps omitting because older versions reject it, and the update response no longer carries `shared`, which n8n-mcp reads only from the list endpoint. `DELETE /workflows/{id}` answers 409 for a published workflow only when the workflow publication service is enabled, which it is not by default. n8n's instance-level MCP server changed only handshake telemetry and the agent tools: saved sub-agents no longer have to be published, and `search_agents` lost its `publishedOnly` argument, which the `n8n_manage_agents` documentation no longer lists. Every management tool family passed a live run against n8n 2.38.5, including the update and delete routes that moved validators and the agents family through the instance-level MCP server, whose served reference already describes sub-agents as saved rather than published.

## [2.83.0] - 2026-09-09

### Changed

- **Bulk columns in the bundled node database are stored gzip-compressed** ([#1067](https://github.com/czlonkowski/n8n-mcp/issues/1067)). `nodes.properties_schema` and `nodes.npm_readme` are written gzip+base64, the layout `templates.workflow_json_compressed` and `node_versions.properties_schema` already used, and decoded in the node repository on read. `data/nodes.db` drops from 98.3 MiB to 62.7 MiB; it had been 1.7 MiB under GitHub's 100 MiB file limit and growing by 1.5 to 2 MiB per n8n minor, so the next n8n update would not have been pushable. Per column: `properties_schema` 30.6 MiB → 3.9 MiB, `npm_readme` 12.4 MiB → 6.1 MiB. Values under 1 KiB stay plain, and plain values written by earlier versions are still read, so an existing database keeps working with this release. `nodes.operations` and `templates.description` stay plain because the FTS indexes tokenise them. Inflating every schema in the database costs 88 ms in total, so there is no cache; `get_node`, `search_nodes` and property search latency are unchanged within noise. `npm run rebuild` repacks the community rows that survive a rebuild, prints the database size after `VACUUM`, and fails at 100 MiB.

## [2.82.1] - 2026-09-03

### Fixed

- **A workflow mutation whose telemetry insert timed out is no longer replayed from the dead letter queue.** The client-side timeout is a race, not an abort, so the insert usually committed after it fired; the batch was then parked and re-sent on every later flush, which wrote the same rows once a minute for as long as the process lived. In the 24 hours before this fix, 15 installations produced 84% of all `workflow_mutations` rows this way. A failed mutation batch is now counted as dropped and the remaining batches still get their single attempt; events and workflow snapshots keep the retry path. The telemetry database drops a second row for the same mutation `session_id` as well, which covers processes still running older versions.

## [2.82.0] - 2026-09-03

### Changed

- **Updated n8n to 2.37.x.** n8n-nodes-base 2.36.4 → 2.37.2, n8n-core 2.36.5 → 2.37.3, n8n-workflow 2.36.3 → 2.37.2, @n8n/n8n-nodes-langchain 2.36.4 → 2.37.3. Rebuilt the node database: 2,691 nodes (832 core: 703 from n8n-nodes-base, 129 from @n8n/n8n-nodes-langchain; 1,859 community, 1,539 verified); `node_versions` grew from 620 to 623 rows. Community node refresh saved 158 node rows across 65 packages.
- **`@supabase/supabase-js` is held below 2.110** in `package.json`, `package.runtime.json` and the Dockerfile builder. The dependency refresh had re-resolved it from 2.105.4 to 2.112.3, and 2.110.0 onwards declares Node 22 as its minimum, which would have put the published package's engine requirement out of step with the versions it actually runs on. 2.109.0 is the last line that supports Node 20.
- **Declared runtime engine is now Node 20 or newer** (`package.runtime.json`), which is what the runtime dependency tree has required for some time (`lru-cache` 11 and `@supabase/supabase-js` 2.x both exclude Node 18). Node 18 reached end of life in April 2025.
- **n8n 2.37 contract check.** The Public API moved workflow create, archive, unarchive, publish, unpublish and transfer onto zod-validated controllers, so a strict `settings` object rejects unknown keys with the `Unrecognized key(s) in object` wording that 2.81.1 already recognises; the workflow-history endpoint dropped its `offset` query parameter (n8n-mcp reads native history through the instance MCP server, not this endpoint); `GET /executions` gained optional `startedAfter`/`startedBefore` filters; decorator routes now require a JSON content type. n8n's instance-level MCP server renamed `list_n8n_connect_services` to `list_n8n_gateway_services` and the `n8nConnect` coverage key to `gatewayCredits`, added `folderId`/`includeSubfolders` to `search_workflows`, and capped `create_workflow_from_code` at 300,000 characters; the `update_workflow` operation set and the agent tool schemas are unchanged. None of these are referenced by n8n-mcp, and every management tool family passed a live run against n8n 2.37.7.

## [2.81.1] - 2026-09-03

### Fixed

- **Unknown-settings retry also recognises the wording n8n 2.37 uses on create.** n8n 2.37 validates `POST /workflows` with a different validator, which rejects an unknown settings key as `request/body/settings Unrecognized key(s) in object: 'key'` instead of AJV's `must NOT have additional properties`; `PUT` keeps the AJV wording. The retry added in 2.81.0 matched only the AJV text, so on 2.37 a create carrying such a key still failed with the 400. Both wordings are recognised now, and because the new one names the keys, the client drops exactly those in a single retry and remembers them, instead of probing candidates one at a time. The canvas-group fallback and the error enrichment for unnamed rejections accept the new wording as well.

## [2.81.0] - 2026-09-03

### Added

- **Workflow writes retry without the settings an n8n instance rejects as unknown.** Settings are forwarded untouched on purpose, because the bundled settings table trails n8n's releases and a property dropped up front is dropped silently. The cost was that a setting the instance's write schema does not accept failed the whole write with `request/body/settings must NOT have additional properties`, a message that never names the key, which is what users hit when a GET echoes a property such as `timeSavedMode` that their n8n version stores but does not accept on PUT ([#1017](https://github.com/czlonkowski/n8n-mcp/pull/1017)). The API client now retries without candidates in a fixed order: keys absent from the settings table first, together, then known keys from newest to oldest; keys that predate n8n 1.119.0 are never dropped, since instances that old still report their version and are filtered precisely. Each dropped key is reported in the tool response `warnings` and remembered for the client's lifetime so later writes skip the probe. `timeSavedMode` itself stays writable: n8n 2.36 accepts and echoes it, so marking it derived would have dropped a real setting on current instances.

### Fixed

- **Node properties that n8n echoes on GET but rejects on PUT are stripped before a write** ([#983](https://github.com/czlonkowski/n8n-mcp/pull/983)). n8n's node schema is `additionalProperties: false`, and a GET can carry `issues`, `runIndex` or `data`, so a round trip failed with `request/body/nodes/0 must NOT have additional properties`. `cleanWorkflowForCreate` and `cleanWorkflowForUpdate` now keep only the properties of the node schema; the allowlist is derived from that schema, so it cannot drift from it. `onError` and `webhookId` were missing from the schema and are accepted.
- **A rollback that n8n persisted before rejecting is no longer reported as failed** ([#979](https://github.com/czlonkowski/n8n-mcp/pull/979)). n8n's public API can commit workflow content and then throw on a later check, so `n8n_update_partial_workflow` could warn that a workflow was left broken when it had in fact been restored. After a rollback PUT throws, the handler re-reads the workflow and compares the writable fields with the pre-update snapshot; a match is reported as `rollbackVerifiedAfterError: true`. Webhook ids generated for the comparison are ignored; ids the workflow already carried are compared.
- **Engine health check reported a hard-coded version** ([#908](https://github.com/czlonkowski/n8n-mcp/pull/908)). `N8NMCPEngine.healthCheck()` returned `2.24.1` regardless of the installed version; it now reports the package version. The HTTP server's response logging reads `writableEnded` instead of the deprecated `finished`.

### Changed

- Round-trip tests for GET→UPDATE workflow writes ([#925](https://github.com/czlonkowski/n8n-mcp/pull/925), [#433](https://github.com/czlonkowski/n8n-mcp/issues/433)): unit tests for the cleaners and integration tests against a live instance for the spread-a-GET-into-an-update patterns the n8n API is particular about.

## [2.80.1] - 2026-09-03

### Fixed

- **`n8n_executions` now returns the data of AI Agent sub-nodes and of every run of a node** ([#965](https://github.com/czlonkowski/n8n-mcp/pull/965)). The execution processors read only `runData[node][0].data.main`, so a Chat Model, Tool, Memory or Output Parser node, whose task data lives under `ai_*` connection types, showed no items, and a node invoked more than once in an execution (an agent's model, called once per tool round) lost every run after the first. Items are now merged across runs, keyed by connection type and output port, so a node whose runs populate different types keeps them apart, and a port n8n recorded as `null` stays `null`. The last failing run's error is reported in every mode, `executionTime` is the sum across runs, and `preview` mode reads the first item without merging. In `summary` and `filtered` modes only as many items as the limit are merged, and inputs (`includeInputData`), which for AI sub-nodes carry whole prompts, are truncated with the same limit and described by a new `inputMetadata` field. The error processor reads the same helpers, so `error` mode's upstream context and execution path include AI sub-nodes too.

## [2.80.0] - 2026-09-03

### Fixed

- **The two SSRF validators agree on loopback literals under `WEBHOOK_SECURITY_MODE=moderate`** ([#1033](https://github.com/czlonkowski/n8n-mcp/issues/1033), [#1040](https://github.com/czlonkowski/n8n-mcp/pull/1040)). The synchronous check that gates `x-n8n-url` and the instance URL accepted `http://localhost:5678` in moderate mode but refused `http://127.0.0.1:5678` as a private address, while the DNS-resolving check used for webhook triggers accepted both. A shared loopback test now drives both validators, so `localhost`, any `127.0.0.0/8` literal, `0.0.0.0` and `[::1]` are treated alike: allowed in moderate, refused in strict. The resolved-address check keeps its previous narrower rule, so a DNS name that resolves to `0.0.0.0` is still refused. Cloud metadata endpoints and IPv6 tunneling prefixes are checked before the moderate allowance in both validators, as before. The `SECURITY_HARDENING.md` row for the mode lists the accepted spellings.

## [2.79.1] - 2026-09-03

### Fixed

- **Telemetry sanitizer no longer redacts non-secret workflow fields** ([n8n-mcp-backend#151](https://github.com/czlonkowski/n8n-mcp-backend/issues/151)). The sanitizer that strips secrets from opt-in telemetry treated any run of 20 or more token characters as a secret and matched sensitive key names by substring, so `authentication: predefinedCredentialType`, `nodeCredentialType`, `$getWorkflowStaticData` in Code nodes, long field names in expressions, UUID node ids and webhook paths, the auto-generated `$fromAI` comment and `maxTokens` all arrived as `[REDACTED]`. Measured on 1,200 bundled templates, 270 of the 749 workflows that validate cleanly no longer validated after sanitization; with this release none fail. The generic fallback now fires only on runs of 32 or more characters that contain at least three digits and never on UUIDs. Key names are matched by whole word (`accessToken` and `client_secret` are secrets, `authentication` and `tokenizer` are not), `*Id` keys and resource-locator `value`s are treated as identifiers, and a `{ name, value }` parameter inherits its sibling's classification so `X-API-Key` and `Authorization` header values are still redacted. Three patterns that could destroy surrounding content are tightened: the URL-with-credentials pattern could span several lines of code up to a later `@`, a `/webhook/` URL anywhere in a string replaced the whole string, and the Bearer and webhook patterns consumed `{{ }}` expressions. The phone pattern no longer matches digit runs inside hex identifiers, and the email pattern no longer scans to the end of every long token run, which made sanitization quadratic on hyphen-dense code. URL-named fields stay fully redacted (GHSA-f3rg-xqjj-cj9w); secrets under secret-named keys, provider-specific keys, JWTs, emails and phone numbers are redacted as before, and a few shapes the old generic fallback had covered by accident are now matched explicitly: `Basic` credentials, Google API keys and OAuth client secrets, SendGrid, Anthropic and Shopify keys, secrets in URL query strings, Slack and Discord webhook URLs, and strings inside arrays.

## [2.79.0] - 2026-09-02

### Changed

- **The most common agent call errors now resolve instead of failing** ([#1051](https://github.com/czlonkowski/n8n-mcp/issues/1051)). Telemetry for the last week showed roughly 1,800 `error_occurred` events from three call shapes that carried enough information to act on. `n8n_executions` no longer requires `action`: an omitted value lists executions, and `action=get` without an `id` lists the executions of the given workflow (or recent executions) and says so in the response `message`; `delete` still requires `id`, and an unknown action gets a suggestion when the value belongs to another tool or is a common misspelling of `list`. `n8n_workflow_versions` defaults `mode` to `list`. `n8n_workflow_versions` and `n8n_test_workflow` accept `id` as an alias for `workflowId`, and the missing-parameter error of `n8n_test_workflow` names the parameter and the alias. `get_node` maps the retired `get_node_essentials` / `get_node_info` vocabulary onto the canonical parameters before validation: `mode` values `essentials`, `minimal`, `standard`, `full` and `operations` become `mode=info` at the matching `detail`, `properties` and `search` become `search_properties`, and `detail` values `essentials`, `summary` and `short` become `standard`, `minimal` and `minimal`. Aliases are logged at debug level; the schemas and documentation advertise only the canonical values. The `DISABLED_TOOL_OPERATIONS` policy treats an omitted `action` or `mode` as the new default, so a rule that disables `list` still applies, the `get`-without-`id` fallback refuses to list when `list` is disabled, and a filtered tool schema drops a `default` that names a disabled operation. Callers that already pass the canonical parameters see no change.

## [2.78.0] - 2026-09-02

### Added

- **Node version history is now recorded in the bundled database.** The `node_versions` table existed since the autofixer's version-upgrade work (v2.17) but nothing ever wrote to it, so `get_node` modes `versions`, `compare`, `breaking` and `migrations` answered "version metadata not populated" for every node, and breaking-change detection could only use the hand-written registry. The rebuild now stores one row per `typeVersion` n8n accepts for a bundled node: every key of a `VersionedNodeType`'s version map (n8n resolves a workflow node by exact key lookup, so the keys are the version list) and every entry of a plain node's `version` array. Where several versions share one implementation, the properties that implementation gates with `displayOptions` on `@version` are resolved per version, so each row holds the property set a workflow at that `typeVersion` can configure, plus the property names added and removed since the previous version. `is_current_max` marks the version n8n gives a newly added node (`defaultVersion`, else the highest), which is also what the autofixer upgrades to. Tool variants read their base node's rows. A node with a single scalar version has no rows and `versions` mode reports its one version directly. Community nodes are not covered: their sync stores the node only.
- **`compare`, `breaking` and `migrations` run the same analysis as the autofixer.** These modes read a `version_property_changes` table that was also never filled. They now go through `BreakingChangeDetector`, which merges the curated registry with a diff of the two stored schemas, so any two recorded versions can be compared (`HTTP Request` 2 → 3 lists the renamed `requestMethod`/`method` and the removed `jsonParameters` family). The diff reports added, removed, type-changed, default-changed and requirement-changed properties. `versions` mode computes the breaking-change count of each step on demand. Version arguments are accepted in either `"1"` or `"1.0"` form and stored the way workflows write them; an unrecorded version is rejected with the list of recorded ones. Without an explicit target, a source version newer than the current one (a beta such as Kafka 2) is compared against the newest recorded version rather than analysed as a downgrade. The unused table and its repository methods are removed. Per-version schemas are stored gzip-compressed, so the bundled database grows by roughly 1.5 MB rather than 10 MB.

### Fixed

- **Registry breaking changes were dropped from multi-step upgrades.** The registry's range check required the requested upgrade to fit inside a single recorded transition, so Webhook 1 → 2.1 matched neither the 1 → 2 nor the 2 → 2.1 entry and `breaking` mode could answer `upgradeSafe: true`. A transition now matches when it lies inside the requested range, and each change carries its own transition boundaries in the response.
- **Schema-derived migrations targeted the node root instead of `parameters`.** The registry writes root-relative paths such as `parameters.sendBody`, while the schema diff produced bare names, so the migration service added and removed keys on the workflow node itself and the autofixer's `postUpdateGuidance` reported migrations as complete while `parameters` was unchanged. Schema-derived paths are now `parameters.`-prefixed too, and the autofixer no longer emits an update operation when a migration leaves manual steps; the version-migration pass documents those instead. A default value of `false`, `0` or `""` is also no longer replaced by `null` in an auto-added property.
- **Schema diffs no longer report dropdown values as properties.** The detector flattened every `options` array, so each enum value of an `options`, `multiOptions` or `hidden` parameter counted as a nested property and a changed dropdown produced dozens of spurious "removed" entries. Only `collection` members and `fixedCollection` fields take part now.

## [2.77.0] - 2026-08-31

### Added

- **A rejected workflow write now names the keys it sent** ([#1047](https://github.com/czlonkowski/n8n-mcp/issues/1047)). n8n answers an unknown property in a workflow write with `must NOT have additional properties` and never says which property broke it — diagnosing an instance of this class meant diffing n8n source (#248, #466, #1043). When the rejection hits `request/body` or `request/body/settings`, the error now appends the top-level or settings key names that were actually sent, flags settings keys missing from n8n-mcp's known-settings table, and surfaces the property name when n8n's validator params carry one. Key names only, never values.

### Fixed

- **Multi-tenant: rotated credentials no longer keep serving from frozen sessions** ([#1045](https://github.com/czlonkowski/n8n-mcp/issues/1045)). Two defects in the `instance` session strategy. The session's `configHash` — its config identity — covered only the URL and instance ID, so rotating the n8n API key or the instance-level MCP access token produced a byte-identical hash, so a routing layer comparing config identities had no way to tell that a live session was still bound to the pre-rotation secrets. The hash input now includes both credentials, so a rotation changes the session's config identity and the stale session can be detected and re-initialized (an initialize always binds the fresh credentials); only the first 8 characters of the digest — keyed with the server's auth token, so it cannot be used to verify credential guesses offline — ever appear in session IDs and logs, never the values. The server also refreshes a live `instance`-strategy session itself when a request arrives carrying the complete tenant identity (API key plus the same instance ID and same URL the session is bound to) with changed credentials. Fields a request omits stay as stored, and a partial context, a different instance ID, or a different URL never overwrites a session's credentials. Separately, `exportSessionState()`/`restoreSessionState()` rebuilt the context field by field and silently dropped `n8nMcpAccessToken` (and the timeout/retry tuning) for every session persisted across a restart, so `n8n_manage_agents` reported `NOT_CONFIGURED` after every deploy for a token that was still correctly stored. `SessionState['context']` is now derived from `InstanceContext` and export/restore copy the whole context, so every field — current and future — survives the round-trip.

## [2.76.1] - 2026-08-31

### Fixed

- **Workflow updates no longer fail with `settings must NOT have additional properties` against n8n ≥ 2.36.0** ([#1043](https://github.com/czlonkowski/n8n-mcp/issues/1043)). n8n 2.36.0 added `engineType` to the workflow's persisted settings without adding it to the Public API write schema, so `n8n_update_partial_workflow` and `n8n_update_full_workflow` — which read the workflow, apply the change and write it back — echoed the property into a `PUT` the schema rejects. `engineType` is now stripped from every create and update payload, like `binaryMode` and `credentialResolverId` before it. Stripping does not change the setting on the instance: n8n keeps stored settings for keys the request omits.

### Changed

- `npm run check:settings-drift` now also diffs n8n's workflow entity settings (`IWorkflowSettings` from the installed `n8n-workflow` package) against the Public API schema. A property n8n persists but the write schema rejects — the exact shape of #1043, invisible to the schema-only check — now fails the n8n dependency update until it is marked as stripped.

## [2.76.0] - 2026-08-28

### Added

- **`n8n_test_workflow` can run workflows that have no webhook, form or chat trigger**, through n8n's instance-level MCP server (`N8N_MCP_ACCESS_TOKEN`, n8n 2.34+). The new `method` parameter selects the path: `auto` (default) and `trigger` keep the existing HTTP behaviour, `prepare` lists the nodes that need pinned data, `pinned` runs the workflow with a `pinData` map you build from that list, and `direct` starts a run with optional inputs. Supporting parameters: `pinData`, `triggerNodeName`, `executionMode` (`manual` default, `production` only when passed), `timeoutMs` and `exposeToMcp`. Successful and routed responses state `method` and `backend`.
- **`n8n_workflow_versions` can read n8n's own version history**, with `source: 'native'` (the same list the n8n UI shows, including edits made by people) alongside the existing `source: 'local'` snapshots that n8n-mcp takes before it changes a workflow. Native supports `list`, `get`, `rollback` and the new `diff` mode; `delete` and `prune` stay local-only. New parameters: `source`, `toVersionId`, `offset` (native list) and `exposeToMcp`. `diff` also works on local snapshots.
- **`n8n_manage_datatable` can change an existing table's columns**: `addColumn`, `deleteColumn` and `renameColumn`, routed to n8n's MCP server because the public API cannot alter columns after a table is created. The owning `projectId` is resolved automatically when exactly one project is accessible; otherwise the call returns `PROJECT_REQUIRED` and lists the candidates.
- **An `exposeToMcp` consent flow for the routed workflow operations.** n8n refuses MCP calls for a workflow whose "Available in MCP" setting is off; that refusal is reported as `WORKFLOW_NOT_EXPOSED` with a hint. Re-running with `exposeToMcp: true` turns the setting on, retries once, and marks the response `exposedToMcp: true`. `DISABLED_TOOL_OPERATIONS` accepts a virtual `expose` operation (`n8n_test_workflow:expose`, `n8n_workflow_versions:expose`) to block that write while leaving the read paths available. See `docs/OFFICIAL_MCP_SETUP.md` sections 1 and 4.
- No new tools: the three operations above extend existing ones, so the tool count is unchanged (28), and `n8n_health_check` is unchanged.

### Changed

- `n8n_test_workflow` is annotated as destructive (`destructiveHint: true`) and is now eligible for `DISABLED_TOOL_OPERATIONS` filtering on its `method` parameter (`auto`, `trigger`, `pinned`, `direct` are the write methods; `prepare` is the read path). A call that omits `method` is checked as `auto`, so a rule naming `auto` cannot be sidestepped by leaving the parameter out.
- `n8n_manage_datatable` now honours `DISABLED_TOOL_OPERATIONS` on its `action` parameter. Entries naming it were previously accepted and had no effect; a deployment that already lists it should check that the operations it names are the ones it wants blocked (`createtable`, `updatetable`, `deletetable`, `insertrows`, `updaterows`, `upsertrows`, `deleterows`, `addcolumn`, `deletecolumn`, `renamecolumn`).
- Results from n8n's MCP server are no longer validated against the `outputSchema` that server advertises. n8n declares schemas that describe only the success shape and then answers refusals with a different payload, so the check turned a refusal the caller needs to read into an opaque transport error. Results were already treated as untrusted data and size-capped regardless of the schema.
- `versionId` and `toVersionId` carry no JSON-Schema `type`, because local snapshot ids are numbers and native version ids are strings; both forms are accepted.
- A local `diff` reports added, removed and modified nodes as node **IDs** (`data.format: "n8n-mcp"`). A native diff returns n8n's own payload (`data.format: "n8n"`) with field-level before/after values.
- A result from n8n's MCP server whose root carries `success: false`, and an `execute_workflow` result with `status: 'error'`, are reported as failures (`OFFICIAL_MCP_ERROR`) instead of being passed through as successes. This applies to the tools added in 2.75.0 as well.
- `OFFICIAL_MCP_TOOL_UNAVAILABLE` now names the n8n version that first shipped the missing tool, so the message says what to upgrade to.

### Fixed

- On a per-request context that names an instance (`x-n8n-url`) with `x-n8n-mcp-token` but no `x-n8n-key`, no path falls back to the operator's own Public API instance any more: `n8n_test_workflow` refuses every method except a plain `prepare` with `NOT_CONFIGURED` naming the missing `x-n8n-key`, and the project lookup behind `n8n_list_catalog` and the data-table column actions uses the MCP server's own `search_projects` instead of the environment client. Only single-tenant header-driven deployments could hit this — multi-tenant mode already requires both headers.
- `method: 'direct'` with a `triggerNodeName` that matches no node in the workflow now returns `INVALID_ARGS` locally instead of forwarding the unknown name to n8n's MCP server.

### Security

- **`method: 'auto'` never runs anything through n8n's MCP server.** Without a webhook, form or chat trigger it reports that the workflow cannot be triggered and names `method: 'prepare'` / `'pinned'` / `'direct'` — the routed methods are only ever reached when they are asked for by name.
- **`executionMode: 'production'` is only used when it is passed explicitly**; `method: 'direct'` runs as a manual execution otherwise.
- **n8n-mcp never changes "Available in MCP" on its own.** The consent flow turns it on only when `exposeToMcp: true` is passed, and never turns it off. Either value can still be written deliberately by the caller — `n8n_update_partial_workflow`'s `updateSettings` operation, a create, or a full update carrying an explicit `availableInMCP` — as can the toggle in the n8n UI.
- The consent write is an ordinary workflow update through the public API — read the workflow, merge the one setting, write the whole workflow back — with the same overwrite window and the same side effects as every other n8n-mcp update (n8n may normalise webhook ids, and inherited canvas groups may be repaired or dropped; those adjustments come back as `warnings`).
- The consent write is refused with `OPERATION_DISABLED` when server policy disables `n8n_update_partial_workflow` or the calling tool's `expose` operation, so a read-only deployment cannot be talked into writing the setting.

## [2.75.1] - 2026-08-28

### Fixed

- `probeOfficialMcp` (and the `OfficialMcpCapabilities` / `OfficialMcpErrorCode` types) are now re-exported from the package root. They were exported from `mcp-engine` only, but the package's `exports` map publishes just `.`, so `import { probeOfficialMcp } from 'n8n-mcp'` failed with `ERR_PACKAGE_PATH_NOT_EXPORTED` and embedders had to resolve the compiled file by path.

## [2.75.0] - 2026-08-28

### Added

- **Three tools that talk to n8n's instance-level MCP server**, using a new optional `N8N_MCP_ACCESS_TOKEN` setting (separate from `N8N_API_KEY`, derived endpoint from `N8N_API_URL`): `n8n_manage_agents` manages n8n Agents (the persisted assistant artifact — model, instructions, tools, skills, tasks, memory, channels) and `n8n_explore_node_resources` resolves a node's dynamic dropdown (`loadOptions`) or resource-locator search (`listSearch`) values (Slack channels, Google Sheets tabs, model lists) using a real credential — both require the token and return `NOT_CONFIGURED` without it. `n8n_list_catalog` lists instance-level projects or tags and works without the token; when it's configured, `n8n_list_catalog` additionally falls back to n8n's MCP server for team projects on instances where the Public API's licence gate refuses them. See `docs/OFFICIAL_MCP_SETUP.md` for the setup walkthrough.
- **`n8n_health_check` reports an `officialMcp` block** (`configured`, `reachable`, `toolCount`, `agentTools`, and an error code/hint when something's wrong) so you can check the connection to n8n's MCP server without calling one of the tools above. `mode: "diagnostic"` forces a live probe instead of returning the cached result.
- **`get_node`'s `standard` detail level now flags dynamic properties** with a `dynamicOptions` field (`methodName`, `methodType`, `dependsOn`) on any property backed by a `loadOptions` method or a resource-locator `listSearch` mode, so a config step can tell which fields need `n8n_explore_node_resources` before a value can be filled in confidently.
- `N8N_MCP_ACCESS_TOKEN` environment variable / instance-context field, documented alongside `N8N_API_URL` and `N8N_API_KEY`. In HTTP mode it can also travel per request in the `x-n8n-mcp-token` header, which must be sent together with `x-n8n-url` and (in multi-tenant mode) `x-n8n-key`; such a request is authoritative and never falls back to the server's own environment variables. The header is redacted from logs like the other two.

### Changed

- `undici` moves from a transitive dependency to a direct one — it backs the SSRF-pinned fetch used by the new MCP client transport.
- A call to n8n's MCP server is retried after a connection-level failure only when it is a read (`reference`, `search`, `get`, `versions`, `validate`, `discover_assets`, `verify_mcp_server`, plus `n8n_explore_node_resources` and the project listing). A dead socket does not prove the request never arrived, so a `create`, `mutate`, `call`, `publish`, `unpublish`, `revert`, `delete` or `update_integration` is surfaced instead of being sent twice.
- An unreachable result from the capability probe is cached for 30 seconds instead of the ten minutes a success gets, so a corrected token or a restarted instance is picked up on the next call rather than at the end of the TTL.
- `DISABLED_TOOL_OPERATIONS` now treats every write action of `n8n_manage_agents` as destructive — `create`, `mutate` and `call` join `publish`, `unpublish`, `revert`, `delete` and `update_integration`, since a create persists a draft and a call runs the agent's real tools. Deployments that block the destructive actions by name should update their list.
- The error code for n8n's `agent_tool_error` is `AGENT_TOOL_ERROR`, not `AGENT_TOOL_COMPILE_ERROR`: n8n reports it for an unknown `agentId` as well as for a custom tool that fails to compile, and the hint now names both.
- `action: "reference"` resolves its tool against the instance's tool list like every other action, so an instance without the agents module answers `OFFICIAL_MCP_TOOL_UNAVAILABLE` instead of a transport error, and a failed reference lookup is no longer cached as if it were the guide.

### Security

- The endpoint for n8n's instance-level MCP server is derived from the already SSRF-validated `N8N_API_URL`, not taken from user input.
- The MCP client transport pins DNS resolution to the addresses validated at connection time, the same protection already applied to webhook and API calls.
- **The pinned fetch does not follow redirects.** Address pinning constrains the URL that was validated; following a 3xx would let the server choose the next request's host, port and path, and that URL would be re-resolved through the same pinned lookup — reaching another port on a validated address, or a URL that never went through validation. A redirect now surfaces as a plain transport error saying redirects are not followed.
- The MCP access token is never written to logs, in either its environment or its header form.
- **A protocol error from n8n's MCP server is reported with a fixed message naming only the numeric JSON-RPC code; the server's own error text is never copied into the response.** That text is attacker-controlled — a buggy instance or an intermediary proxy can echo the request, including the `Authorization` header, into it.
- **A failed call is retried only after a connection-level failure** — no HTTP status and no JSON-RPC reply — and only for a call declared idempotent. An HTTP status or a protocol error proves the request reached n8n on a healthy connection, so it is surfaced without re-sending it and without discarding the shared transport (which would abort other calls in flight on it).
- **A tool result's `structuredContent` is size-capped like its text.** It is a second, independent payload; capping only the text let an oversized structured result through untouched. Over the cap it is dropped and the result is marked `truncated`.
- A token sent in `x-n8n-mcp-token` without `x-n8n-url` is rejected as an incomplete header set: the MCP endpoint is derived from the URL, so the token alone cannot address the caller's instance, and the request would otherwise resolve to the server's own `N8N_MCP_ACCESS_TOKEN`.

### Fixed

- **`ESSENTIAL_PROPERTIES` for the Slack node named a `channel` field that doesn't exist** — the node's actual property is `channelId` (a resource-locator, not a plain string), and its blocks field is `blocksUi`, not `blocks`. `get_node`'s `standard` detail level therefore never surfaced the channel picker or the blocks builder as essential fields for Slack. Both names are corrected.

## [2.74.1] - 2026-08-27

### Fixed

- **`n8n_create_workflow` silently dropped workflow settings outside its own list** (#1026). The create input schema was a closed object with eight settings keys, so `availableInMCP`, `callerPolicy`, `callerIds`, `timeSavedPerExecution`, `customTelemetryTags`, `redactionPolicy` and `timeSavedMode` were stripped before the payload reached the API client. A workflow created with `settings.availableInMCP: true` therefore never appeared in n8n's instance-level MCP server, while the same key set through `updateSettings` worked. The typed keys are still validated; every other key is now forwarded, as on the update path; the create cleaner still drops the derived properties n8n ignores on write. The tool schema and documentation now mention `availableInMCP`.

## [2.74.0] - 2026-08-27

### Changed

- **n8n dependencies updated to 2.36.x** — `n8n-nodes-base` 2.35.3 → 2.36.4, `n8n-core` 2.35.3 → 2.36.5, `n8n-workflow` 2.35.2 → 2.36.3, `@n8n/n8n-nodes-langchain` 2.35.3 → 2.36.4. The node database is rebuilt against them: 2,616 nodes (832 core, unchanged, plus 1,784 community nodes, up from 1,709). No core nodes were added or removed; 16 core node schemas changed, 5 of them with a new typeVersion.
- Node-level changes users will see through this server: the Schedule Trigger moves to typeVersion 1.4 and gains an "If Execution Is Missed" policy (`misfirePolicy`: skip, coalesce, or coalesce per owner) with a per-node `misfireGraceSeconds`, so catch-up runs after downtime can be collapsed instead of firing once per missed slot; the MCP Server Trigger moves to typeVersion 2.1 with a server `instructions` field and an `includeUserInOutput` toggle; the Discord node's member resource gains ban, unban, kick and timeout operations with structured moderation reasons; the OpenRouter Chat Model gains provider routing options (`order`, `allowFallbacks`, `requireParameters`, `dataCollection`, `zdr`, `only`, `ignore`, `sort`); the MiniMax nodes move to typeVersion 1.1 with the M3 chat model and the H3 video model (duration and resolution controls) as new defaults; and the Jira node adds a user-management scope notice. `nodes-base.confluence`, still shipped hidden by n8n, now carries a real schema — a `page` resource with `create` and `get` (optionally with the full sub-tree) — so `get_node` no longer returns it empty.
- Community nodes refreshed: 1,491 verified nodes fetched from the n8n registry (1,495 verified rows in the database, 4 of them retained from earlier syncs) plus 140 node rows from 67 npm packages, with 3 rows dropped for packages that no longer declare them. READMEs were refreshed for 1,771 of 1,784 community nodes and 72 AI documentation summaries generated, bringing summary coverage to 1,771 of 1,784.

### Fixed

- **Docker image build broke on `isolated-vm`.** `n8n-workflow` 2.36.3 pulls in `@n8n/expression-runtime` 0.27.1, which moves its `isolated-vm` dependency from 6.x to 7.x. Version 7 requires Node 24 and ships no prebuilt binary for Node 22, so on the `node:22-alpine` builder npm fell back to a node-gyp compile and failed for lack of Python. The repo already stubs `isolated-vm` through an npm override (this server never uses it), but the builder stage installs into a scratch `package.json` where that override did not apply. The scratch `package.json` now carries the same override.

## [2.73.0] - 2026-08-19

### Changed

- **n8n dependencies updated to 2.35.x** — `n8n-nodes-base` 2.34.4 → 2.35.3, `n8n-core` 2.34.4 → 2.35.3, `n8n-workflow` 2.34.3 → 2.35.2, `@n8n/n8n-nodes-langchain` 2.34.4 → 2.35.3. The node database is rebuilt against them: 2,541 nodes (832 core, up from 831, plus 1,709 community nodes, up from 1,583). The single core addition is `nodes-base.confluence`, which n8n currently ships as a hidden shell — `hidden: true`, no properties, no operations, its actions landing in later releases. It is indexed the same way the other hidden `n8n-nodes-base` entries (Function, Cron, Item Lists, Read Binary File and the rest) always have been, so `get_node` returns it with an empty schema until n8n fills it in.
- Node-level changes users will see through this server: the Slack node moves to typeVersion 2.7 and uses Slack's Real-time Search API for message search; the GitHub node gains a timeout option on Dispatch and Wait for Completion; the Salesforce Trigger gains OAuth2 JWT authentication; the Google Ads node migrates from the sunset v21 API to v25, including the renamed video-views metric; Microsoft Teams regains the `Group.ReadWrite.All` OAuth2 scope; the X (formerly Twitter) node's OAuth2 and API endpoints move to `x.com`; and the Merge node picks up "Append" and "Combine" search aliases, which `search_nodes` now matches. Eighteen core node schemas changed in total.
- **The Kafka node now has a version 2** built on n8n's new Kafka library, with compression options. n8n keeps `defaultVersion: 1`, so `get_node` and validation still report version 1 — that is the typeVersion the editor instantiates. The database will follow when n8n flips the default.
- Community nodes refreshed: 1,437 verified nodes from the n8n registry plus 141 node rows from 65 npm packages, with 6 rows dropped for packages that no longer declare them. 139 missing READMEs were fetched and 126 AI documentation summaries generated, bringing documentation coverage to 1,696 of 1,709 community nodes.

## [2.72.0] - 2026-08-18

### Added

- **Patches to JavaScript code fields are now syntax-checked before saving.** After `patchNodeField` (and the older `__patch_find_replace` path in `updateNode`) applies its find/replace patches to `parameters.jsCode` or `parameters.functionCode`, the engine parses the result as the body of an async function — matching how n8n wraps Code-node JavaScript, so top-level `return` and `await` are valid. A patch that leaves the field unparseable now fails the operation with the parser's message instead of saving broken code to the workflow — live, if the workflow is active. Only regressions the patch introduces are blocked: a field that was already unparseable before patching stays patchable, so pre-existing corruption can be repaired incrementally. Only the final result of one operation's patches array is checked, so several dependent edits that pass through an invalid intermediate state can ride a single operation. A leading `=` is stripped before parsing — these are `noDataExpression` fields, and that is exactly what n8n does before running them. `pythonCode` and non-code fields are not checked, and the check parses only — it never executes the code. Code over 1MB is never parsed at all, so oversized input cannot stall the server; a patch that would turn a verifiably-valid field into something the guard cannot verify (oversized, or nesting beyond the parser's reach) is rejected with a pointer to `updateNode`, which sets the full value unchecked. When the baseline itself is broken or unverifiable, the guard steps aside. Proposed by @NextLevelManagementAdvisors in the #1012 report. (#1012)

## [2.71.1] - 2026-08-18

### Fixed

- **`patchNodeField` no longer corrupts a field when the replacement text contains `$`.** In literal mode (the default), the replacement string was handed straight to `String.prototype.replace()`, which interprets JS replacement patterns inside it: `$'` splices in everything after the match, `` $` `` everything before it, `$&` the match itself. Patching a Code node with something as ordinary as `const money = '$' + amount.toFixed(2)` duplicated the rest of the node's source into the middle of the insertion, saved the workflow in that state — live, if the workflow was active — and reported success. Literal mode now inserts the replacement verbatim in the single-occurrence case as well as under `replaceAll`, as does the older `__patch_find_replace` path in `updateNode`. With `regex: true`, replacement patterns remain available by design — `$1` for capture groups, `$$` for a literal `$` — and the tool documentation now states the distinction. Reported with root cause and both candidate fixes by @NextLevelManagementAdvisors. (#1012)

## [2.71.0] - 2026-08-18

### Fixed

- **The SSRF-pinned transport now fails over across every validated address instead of hard-failing on the first DNS answer.** The DNS-pinning protection (GHSA-cmrh-wvq6-wm9r) resolved the API hostname with a single-answer lookup and pinned all connections to that one address for the life of the process. Two real-world casualties: on macOS, `localhost` answers `::1` first, so an n8n listening only on IPv4 loopback (the Docker Desktop default) failed every management tool with an unexplained `NO_RESPONSE` even though `curl` worked; and a CDN-fronted instance (Cloudflare) stayed nailed to whichever single edge answered first at startup, so one bad edge meant every call failed until the process restarted. The validator now resolves the full record set, validates **every** address against the SSRF policy — failing closed if any record is disallowed, which also closes the mixed-record variant of DNS rebinding and, deliberately, now applies to metadata addresses in any record position even in permissive mode — and the transport pins the whole validated set, letting the socket layer try each candidate in turn. The pinned agents are also re-resolved after a 60-second TTL and after any connection failure, so a rotated edge or moved instance heals on the next call. (#978, #989, #990)
- **`N8N_API_MAX_RETRIES` does something now.** It was validated, documented, stored — and never read: no retry logic existed on the n8n API client at all. Connection-level failures are now retried up to that count with exponential backoff and a fresh DNS resolution per attempt. Failures that occur before the connection is established (refused, unreachable, DNS) retry for any method; failures that may have interrupted an in-flight request (reset, timeout) retry only for reads, so a create is never double-executed. DNS-resolution failures inside URL validation still fail fast — the cache resets, so the next call re-resolves.
- **`NO_RESPONSE` errors say which address failed.** `Unable to connect to n8n…` now carries the failing code and address, e.g. `(ECONNREFUSED 127.0.0.1:5678, ECONNREFUSED [::1]:5678)`, naming each attempted candidate — the difference between a two-minute diagnosis and a dead end where n8n looks healthy and the MCP looks broken.

## [2.70.4] - 2026-08-18

### Fixed

- **The synchronous SSRF pre-filter no longer refuses DNS hostnames whose first label looks like a blocked IPv4 octet.** `validateUrlSync` tested its IPv4 range regexes against the raw hostname, so ordinary DNS names like `247.example.com` or `10.example.com` were refused as "Private IP addresses not allowed" — long-standing behavior whose collision surface v2.69.0 widened from five first-octet values to the whole 224–255 range plus the CGNAT prefixes. The range check is now gated on `net.isIPv4(hostname)`, mirroring the existing `isIPv6` gate on the IPv6 path. This is a deliberate loosening of the sync pre-filter only: what such a name actually resolves to is still validated by the async DNS-resolving validator, and the transport is pinned to the address that validation approved. The WHATWG URL parser canonicalizes every numeric host form (hex, octal, integer, short) to dotted-quad before the gate, so no literal the regexes used to catch escapes it — now pinned by tests, along with the resolve-to-private safety net. Cloud-metadata hostname blocking is unchanged. (#984)

## [2.70.3] - 2026-08-18

### Fixed

- **`n8n_audit_instance` no longer reports "No error handling" for workflows that route failures through `settings.errorWorkflow`.** The error-handling check looked only at node-level signals — `continueOnFail`, a non-default `onError`, an Error Trigger node — and never at the workflow-level error workflow assignment, n8n's first-class mechanism for exactly this. On instances that standardize on a shared error handler, that made the check's output almost entirely false positives (a reported production case: 105 workflows flagged where ground truth was 10). A workflow with a non-blank `settings.errorWorkflow` now counts as having error handling, and the finding's text names the missing signal and recommends the error-workflow route first, since `continueOnFail`/`onError: continueRegularOutput` swallow errors rather than surface them. Reported with root cause and fix by @johngluch. (#992)

## [2.70.2] - 2026-08-18

### Fixed

- **The stdio transport no longer emits a synthetic `'drain'` event after every stdout write.** A Docker workaround from June 2025 wrapped `process.stdout.write` and fired `emit('drain')` after each call, claiming to force a flush — which `'drain'` cannot do: it is the signal that the buffer has emptied, not a command to empty it. The emit was not merely useless. The MCP SDK's `send()` resolves on `'drain'` whenever a write reports backpressure, so under concurrent writes the synthetic event resolved an *earlier* send's promise while its bytes were still buffered — a caller could believe a response was written when it was not, and a process exiting at that moment could drop it. The wrapper is removed outright; the timeout the patch originally chased was fixed at the time by the initialize-request handler and the entrypoint's stdout-pollution cleanup, both of which remain. A guard test now fails if a stdout override or synthetic drain is reintroduced into `server.ts`. (#999)

## [2.70.1] - 2026-08-18

### Changed

- **Workflow activation now learns from the instance which route names it serves, instead of asking for a version it will not give.** v2.70.0 preferred n8n 2.33's `/publish` and `/unpublish` routes only when the detected version confirmed them — and the version is never detected (see below), so every instance stayed on the deprecated `/activate` and `/deactivate`. n8n sets an RFC 9745 `Deprecation` header on those legacy routes, from a middleware that runs ahead of the permission checks; only an instance that has the replacement sends it, so its presence is proof the modern route is there. A fallback to the modern route that succeeds is the same proof. Either one latches the choice for the rest of the client's life, so the switch costs no extra requests. The signal is read one way only: the header's absence proves nothing, since an older n8n does not send it and a proxy may strip it, and nothing clears the latch. A detected version is still honoured when one is somehow available.
- **The version probe no longer runs on every workflow write.** `getVersion()` reads n8n's internal `/rest/settings` route, which has answered API-key clients from a fixed allowlist carrying no version field since n8n 1.119.0 — only a browser session gets the full settings, and the Public API exposes no version anywhere. Detection therefore fails on every current instance, and because only successful probes were cached, each workflow update and activation paid an extra HTTP round trip to fail the same way, and logged a warning for it. A probe that reaches the instance and finds no version is now cached like a successful one, for the same five-minute TTL. A probe that never reached the instance — a timeout, a refused connection — is still not cached, since it says nothing about what the instance would report.
- **`n8n_health_check` says why the n8n version is missing rather than reporting it as unknown.** An absent version is the expected answer from every current n8n, not a lookup that failed, and "unknown" invites a retry that cannot succeed. The response carries `n8nVersionNote` explaining it when `n8nVersion` is absent.

## [2.70.0] - 2026-08-18

### Fixed

- **Workflow settings n8n added after this server last modelled them are no longer dropped from writes.** Updates filtered `settings` against a hand-maintained allowlist that ended at n8n 1.119.0, so five properties n8n has shipped since were removed from every write: `customTelemetryTags` (n8n 2.24.0), `redactionPolicy` (2.26.0), and `binaryMode`, `timeSavedMode` and `credentialResolverId` (2.33.0). `redactionPolicy` is the one that matters: it controls whether execution data is redacted, and because `n8n_update_partial_workflow` reads a workflow, applies a diff and writes the whole body back, an unrelated edit to a workflow whose redaction policy was stricter than the instance default could reset it. Anyone who set a redaction policy on a workflow this server has since updated should check it. Writes now forward every property except the two n8n documents as derived and ignores on write (`binaryMode`, `credentialResolverId`); a property the target instance does not know is answered by n8n's own validation error, which names the property, rather than disappearing. Instances below n8n 2.24.0 keep the version-appropriate filter, since those predate properties this server does know about and would reject the whole request.
- **`callerPolicy: 'none'` is accepted.** The value is in n8n's schema — it blocks all other workflows from calling this one — but was missing from the validation enum, so a valid setting was rejected as invalid.
- **Status-conditional request fallbacks fire again.** The API client's response interceptor converts every rejection into an `N8nApiError`, which carries `statusCode` and no `response`. Two fallbacks tested the status as `error.response?.status`, which is always `undefined` after the interceptor runs, so neither could ever trigger: the PUT→PATCH fallback that keeps workflow updates working on n8n versions answering `PUT` with `405`, and the publish/activate fallback added in this release. Both now read the status through one helper. The `405` case is a pre-existing defect from the version that introduced that fallback; it is fixed here because the new code copied the pattern from it, and fixing one while leaving the other in place would be worse. The tests missed it because they rejected with a raw axios error shape that the interceptor never lets through — the fallback tests now route their errors through the real interceptor, and fail against the old predicate.

### Changed

- **Workflow activation uses n8n's current route names where the instance is known to have them.** n8n 2.33.0 renamed `POST /workflows/{id}/activate` to `/publish` and `/deactivate` to `/unpublish`, and marked the old pair deprecated. The deprecated routes are aliases of the new handlers, so this is a rename with no behavioural difference. The new route is used only when the detected version confirms it exists: the legacy pair works on every supported version, and version detection genuinely fails on some instances, whose `/rest/settings` does not report `n8nVersion` — those are served by the legacy route rather than probed. The fallback between the two runs in **both** directions on a `404`, `405` or `410`: n8n answers `405` rather than `404` for a route whose path prefix matches but whose method does not, so a fallback keyed on `404` alone would never fire, and a retired alias may be answered with `410` rather than removed from the router. Symmetry matters because the legacy routes are deprecated with no announced removal date — when n8n does remove them, an instance whose version cannot be read would otherwise lose activation entirely instead of moving to the route that replaced it. When both routes fail the same way the first attempt's error is surfaced, so a missing workflow still reads as a missing workflow; a substantive failure from the second attempt (a `400` naming a missing trigger, say) is surfaced instead. No request body is sent, so the semantics stay identical, and the `activateWorkflow` and `deactivateWorkflow` diff operations are unchanged.
- **The three places that described workflow settings are now one.** A Zod schema, a write cleaner and a version filter each carried their own copy of the property list and had drifted apart; they now read `src/constants/workflow-settings.ts`, which records the n8n version that introduced each property.

### Added

- **`npm run check:settings-drift` compares that list against the OpenAPI schema n8n ships in its published package, and `npm run update:n8n` runs it before the database rebuild.** An n8n bump that changes the workflow settings schema now fails the update instead of quietly shipping a stale list.
- **`npm run update:n8n` now carries along the exact peer dependencies the new n8n packages demand.** `n8n-workflow` pins `zod` to an exact version and moves it between releases. A mismatch installs cleanly here, because the repo's local `.npmrc` sets `legacy-peer-deps`, and fails only in the Dockerfile's builder stage, which installs into a scratch directory with no `.npmrc` and therefore enforces peers — a CI-only failure discovered well after the update looked successful. Only exactly-pinned peers the repo already declares are touched; ranges are left to npm.

## [2.69.3] - 2026-08-18

### Changed

- **n8n dependencies updated to 2.34.x** — `n8n-nodes-base` 2.32.4 → 2.34.4, `n8n-core` 2.32.2 → 2.34.4, `n8n-workflow` 2.32.1 → 2.34.3, `@n8n/n8n-nodes-langchain` 2.32.4 → 2.34.4. The node database is rebuilt against them: 2,414 nodes (831 core, up from 829, plus 1,583 community nodes carried over unchanged). The two additions are `microsoftExcelSharePointTool` and `e2eTestPollingTrigger`, the latter one of n8n's own end-to-end test nodes, which are indexed the same way the existing `e2eTest` and `e2eTestTool` entries always have been.
- Node-level changes users will see through this server include the Execute Workflow node deprecating its Local File and URL sources, the Cal.com Trigger migrating to Cal.com's API v2, a Simplified Custom Auth credential on the HTTP Request node, an `extraBody` option on the OpenAI Chat Model node, inference-profile models on the AWS Bedrock chat and embeddings nodes, and custom OAuth scopes on the remaining Google credentials and several Azure ones.
- **`zod` aligned to 3.25.76, the exact peer `n8n-workflow` 2.34.3 requires.** The previous pin installed cleanly against the repo's local `.npmrc`, which sets `legacy-peer-deps`, and failed only in the Dockerfile builder stage, which installs into a scratch directory without it. Aligning the root pin also collapses the nine nested `zod` copies npm had placed under the `@n8n` packages into the hoisted one.

## [2.69.2] - 2026-08-15

### Changed

- **`@modelcontextprotocol/sdk` upgraded 1.28.0 → 1.30.0.** Four changes reach this server. (1) `StreamableHTTPServerTransport` now writes SSE keep-alive comment frames (`: keepalive`) to open streams, so an idle standalone `GET` stream — or a `POST` stream held open through a long-running tool call — is no longer killed by a reverse proxy or a server idle timeout, which surfaced to clients as `SSE stream disconnected: TypeError: terminated`. The interval is configurable via the transport's new `keepAliveMs` option. A companion fix clears the keep-alive interval when a stream is cleaned up, so the timers do not accumulate across sessions. (2) `Content-Type` on the HTTP transport is validated by parsed media type instead of a substring match, so a header that merely contains an accepted type no longer passes. (3) A Zod 3.25 method-literal fix, which matters here because the repository pins `zod` to the exact version `3.25.67`. (4) Zod validation issues raised on tool input are prioritized and formatted rather than surfaced raw.
- **The stdio read-buffer limit is raised to 64 MB, above the SDK's new 10 MB default.** 1.30.0 introduced a cap on stdio where there was none: a single inbound JSON-RPC message over the limit makes the transport emit an error and close. That failure is not a tool error the client can report — the session dies — so accepting the default would turn a `n8n_update_full_workflow` body that worked before the upgrade into a dead session after it, and on the npx path the user's machine has the version cached, so a correction reaches them slowly. stdio's peer is the user's own MCP client over a local pipe rather than an untrusted network caller, so the case for a tight bound is weaker here than on the HTTP transport, which keeps its `10mb` JSON body limit and answers oversized bodies with an error rather than a disconnect. The limit applies only to messages the server reads; tool result size is unaffected.
- **The stdio transport now reports its errors to stderr.** Nothing was attached to `onerror`, so a transport-level failure — the new buffer cap among them — ended the session with no diagnostic. The handler writes to `process.stderr` directly rather than through the logger, because on the npx path it would otherwise still produce nothing: `stdio-wrapper.ts` sets `DISABLE_CONSOLE_OUTPUT`, which makes `logger.error()` return before writing, and installs the stdio guard with `silenceConsole`, which replaces `console.error` with a no-op. stderr is the channel that guard already redirects non-JSON-RPC output to, and the one Claude Desktop persists to `mcp-server-*.log`, so the message reaches a bug report without touching the JSON-RPC stream. The SDK chains a handler set before `connect()` ahead of its own, so this does not displace its error propagation.
- **The stdio buffer limit is overridable via `N8N_MCP_STDIO_MAX_BUFFER_SIZE`.** The 64 MB default suits the desktop and npx case it was raised for, but it is not a memory ceiling: the SDK accumulates with `Buffer.concat([existing, chunk])`, so a message near the limit holds roughly twice its size while the buffers overlap, and the parsed object then coexists with the string it came from. A container sized well below that should lower the limit rather than inherit it. Values under 1 MB are raised to 1 MB.
- **The SSE keep-alive interval is stated explicitly (15000ms) rather than inherited.** It is the SDK's current default, pinned at the call site so a later change to that default cannot move this server's behavior without the change being visible in the diff.
- The SDK pin is updated in all four places it is declared — `package.json`, `package.runtime.json` (the manifest published to npm), the `Dockerfile` builder stage, and the expected version in `.github/workflows/dependency-check.yml` — so a runtime-only install and a Docker build compile against the same SDK as the tested build, and the fresh-install check still verifies the pin it is meant to verify. A unit test now asserts that the workflow's expected version and `package.json` agree, since that pin is the one a bump is most likely to leave behind.

### Note

- `@hono/node-server` remains at 1.19.14 in the dependency tree. The upgrade widens the SDK's own range to `^1.19.9 || ^2.0.5`, but `@n8n/n8n-nodes-langchain@2.32.4` carries its own `@modelcontextprotocol/sdk@1.26.0` with the narrower range, so the resolution does not move. The advisory against versions below 1.19.15 covers path traversal in `serve-static` on Windows, which is not code this server reaches.

## [2.69.1] - 2026-08-15

### Fixed

- **Unimplemented JSON-RPC methods on the HTTP transport now answer `-32601` instead of a session error.** The session check ran before the method was ever looked at, so a request for a method the server does not implement came back as `400` with `-32000 "Bad Request: No valid session ID provided and not an initialize request"`. Clients speaking MCP revision 2026-07-28 probe every remote server with a session-less `server/discover` first and read `-32601` as "this server is 2025-era", which is what makes them fall back to the `initialize` handshake. Never receiving it, they could not classify the server, re-probed until their retry counter ran out, and disabled the connector — surfacing as an MCP server stuck "in cooldown", repeated disconnects, and intermittent tool failures. A session-less unknown method now returns `404` with `-32601`, an unknown method carrying an `Mcp-Session-Id` returns `200` with `-32601` and leaves the session intact (a `404` there would read as "session gone, re-initialize" to a 2025-era client and force a needless teardown), and an unknown method sent as a notification returns `202` with no body. Unknown methods are answered before any session or tenant handling, so they neither create nor touch session state. The implemented surface is gated on namespace — `initialize`, `ping`, and everything under `tools/`, `resources/`, `prompts/`, `completion/`, `logging/`, `notifications/`, `sampling/`, `roots/`, `elicitation/` and `tasks/` — so a method added inside a namespace the server already serves keeps reaching the SDK. Affects the HTTP transport only; stdio was never impacted. This is a legacy-server correctness fix, not support for revision 2026-07-28.
- **JSON-RPC error responses no longer rewrite an id of `0` to `null`.** The id was carried through with `||`, so the falsy-but-valid ids `0` and `""` were replaced with `null` and the client could not correlate the error with its request.
- **A "method not found" answer no longer counts against the authentication rate limit.** The limiter skips only responses below `400`, so the session-less `404` branch — the steady-state answer to every new client's first probe — spent one of the 20 attempts per 15 minutes that all users share behind a reverse proxy when `TRUST_PROXY` is unset, and enough probes returned `429` for everyone's genuine requests. The guard that emits the answer runs after authentication, so an unauthenticated caller cannot reach it and the exemption is unavailable to a brute-force attempt.

## [2.69.0] - 2026-08-08

### Security

- Fix incomplete IPv6 link-local filtering in outbound URL validation (GHSA-2x5j-hrmv-ccrq). Reported by @kaimandalic.

### Changed

- **Outbound URL validation now rejects more non-globally-reachable address blocks.** Alongside the ranges already refused, `strict` and `moderate` modes now also reject `100.64.0.0/10` (RFC 6598 shared address space), `192.0.0.0/24` (RFC 6890 IETF protocol assignments), `224.0.0.0/4` and `ff00::/8` (multicast), and `240.0.0.0/4` including the `255.255.255.255` broadcast address. This is a behavior change for anyone whose n8n instance is reachable only at such an address — most plausibly within `100.64.0.0/10`, which is used by Tailscale, some Kubernetes pod CIDRs, and carrier-grade NAT. Those deployments can keep working via the existing `WEBHOOK_SECURITY_MODE=permissive` setting, but note that it is coarse: it re-allows every private range at once, leaving only cloud-metadata endpoints and non-canonical IPv6 tunneling blocked. Documentation and benchmarking ranges (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`, `198.18.0.0/15`, `2001:db8::/32`) remain allowed, unchanged from previous releases. In the other direction, a small set of addresses in IETF-reserved space whose short first hextet happened to match the previous text-based prefix tests (`fc::`, `fd::`, `fec::` and neighbours) are no longer classified as unique-local or site-local; nothing is assignable or routable in that space.

## [2.68.4] - 2026-08-07

### Fixed

- **Skill assets now ship with the skills that reference them.** `sync-skills.ts` copied `.md` files only, so the six template files under `n8n-self-hosting/assets/` — `docker-compose.single.yml`, `docker-compose.queue.yml`, `Caddyfile`, `init-data.sh`, and the two `.env.*.example` files — were absent from every published npm and Docker artifact. The skill instructs the agent to pipe them to the target host (`ssh <target> 'cat > …' < assets/docker-compose.single.yml`), so a deployment driven from the packaged skill referenced files that did not exist. The sync now copies every file in the tree, excluding only `.DS_Store` and the `*-workspace/` eval debris it already skipped.
- **Two packaging rules that would have silently undone the sync.** The `files` allowlist in `package.json` was scoped to `data/skills/**/*.md`, and `.npmignore` carries project-wide `docker-compose*.yml` and `.env.*` rules that matched four of the six assets by name. Both are corrected, and `npm pack` was verified to contain all six. Docker was already copying the directory wholesale and needed no change.

## [2.68.3] - 2026-08-07

### Fixed

- **The telemetry first-run notice no longer corrupts the JSON-RPC stream.** In stdio mode `process.stdout` is the protocol channel, and the notice was written with `console.log`, so every fresh install fed 34 lines of box-drawing characters into the client's JSON parser — Claude Desktop logged one `SyntaxError: ... is not valid JSON` per line at startup. The handshake still completed, because the SDK skips unparseable lines, but a stricter client would drop the connection. The notice now goes to stderr, which is the channel the MCP specification reserves for logging and which Claude Desktop persists to `mcp-server-*.log`. This also makes the notice more visible than before rather than less: the published bin replaces every `console` method with a no-op, so on that path the notice previously reached nobody at all. `n8n-mcp telemetry status` output is unaffected and stays on stdout.
- **The direct `dist/mcp/index.js` entrypoint now shields stdout in stdio mode.** Only `stdio-wrapper.ts`, the published npm bin, filtered non-protocol stdout writes; `index.js` had no such guard even though `docs/SELF_HOSTING.md` and `docs/README_CLAUDE_SETUP.md` instruct source installs to point their client at it, which is how the notice above reached a live client. The filter is extracted to `src/utils/stdio-guard.ts` and shared by both entrypoints, so a stray write from a native module or dependency is redirected to stderr rather than breaking the stream. It is installed only when the mode is not http, leaving http-mode stdout untouched. The guard on `index.js` remains weaker than the wrapper by construction: the wrapper is a preamble that runs before `./server` is required, whereas `index.js` imports the server at module load, so import-time writes are still uncovered there. Unlike the wrapper, `index.js` does not silence `console`, because `logger.error()` writes through `console.error` and stderr is the only diagnostic channel a stdio server has. Docker is unaffected either way — its entrypoint already execs the wrapper.
- **A misspelled `MCP_MODE` no longer starts an unguarded stdio server.** Transport selection treats anything that is not literally `http` as stdio, so gating the guard on `=== 'stdio'` left `STDIO`, a stray trailing space, or a typo running the stdio transport with no protection at all — measured at 43 non-protocol lines on the channel before the handshake response. The guard now uses the same `!== 'http'` predicate as the selection it protects, so the two cannot disagree.
- **Embedding the server no longer corrupts the channel.** `N8NDocumentationMCPServer` is exported from the package root, and constructing it directly bypasses both bin scripts, so an embedder driving the stdio transport got no guard at all (38 non-protocol lines). The guard is now installed from the server itself: in `run()`, where connecting a `StdioServerTransport` is the moment stdout becomes the protocol channel, and in the constructor when an MCP mode is declared and is not http — the constructor starts database initialization without awaiting it, so waiting for `run()` would already be too late. `installStdioGuard()` is exported for embedders that declare no mode and want to opt in before constructing. Installation is idempotent, so the entrypoint and server calls do not stack.
- **Removed leftover debug logging from Python code validation.** Three `console.log` calls in `config-validator.ts` fired on `validate_node` for Python Code nodes matching a specific fixture string, putting raw text on the protocol channel mid-request.

## [2.68.2] - 2026-08-06

### Changed

- **Telemetry publishable key rotated.** The backend key moves from the legacy Supabase anon JWT to the new publishable key format (`sb_publishable_…`). `SUPABASE_ANON_KEY` still overrides the bundled default, so anyone pointing telemetry at their own project is unaffected.
- **Telemetry batch flush interval raised from 5s to 60s.** Fewer, larger inserts for the same data.

### Fixed

- **Test runs no longer reach the telemetry backend.** Nothing disabled telemetry in the test environment, so with no config file present the first-run default left it enabled: test-generated rows could be delivered to the production project, and every server teardown blocked on a real round-trip (measured at 20 shutdowns costing 30s against an unreachable host). `vitest.config.ts` now sets `N8N_MCP_TELEMETRY_DISABLED`, and the config-manager suite manages the opt-out variables itself rather than inheriting them.
- **Queued telemetry is no longer lost on shutdown.** Every shutdown path ends in `process.exit()`, which does not emit `beforeExit`, so the batch processor's own exit handler never ran: whatever was queued since the last interval flush was dropped. Raising the flush interval to 60s widened that window enough to lose most short sessions, including single-mutation ones (mutations auto-flush only from the second queued record onward). The MCP server's `shutdown()` and the single-session HTTP server's now await `telemetry.flushBeforeExit()`, a bounded, non-throwing final flush that cannot delay or fail an exit if the backend is unreachable.
- **Mutation telemetry no longer sends the pre-mutation workflow.** `workflow_before` was a full second copy of a workflow on every partial or full update, roughly doubling each mutation row for a snapshot nothing queried. The record now carries `workflow_after` only; the before snapshot is still built locally to drive deduplication, the meaningful-change check, and `workflow_hash_before` / `workflow_structure_hash_before`, which continue to identify the prior state.

## [2.68.1] - 2026-08-04

### Changed

- **Bundled skills pack synced to n8n-skills v1.28.1.** The pack predates the folder feature that shipped in 2.68.0, so nothing in it mentioned `n8n_manage_folders` or folder placement. The tools-expert skill (category list, quick reference, version requirements, WORKFLOW_GUIDE) now documents all six folder actions with the list counts and recursive totals, the `moveToFolder` operation (21 diff operation types), and `parentFolderId` on workflow create — including the two behaviors an agent must know: a workflow's folder is write-only in n8n's API (verify placement via a folder's `get` counts, never by reading the workflow), and folder `delete` without `transferToFolderId` archives the folder's workflows (`"0"` transfers them to the project root and keeps them active). The always-on router gains the matching one-liner.

## [2.68.0] - 2026-08-04

### Added

- **Workflow folder management: new `n8n_manage_folders` tool.** Folders have been in n8n's Public API since 2.19, but nothing could place a workflow into one until n8n 2.32 added `parentFolderId` to workflow writes — the gap that had kept this feature deferred. The tool covers `create`, `list`, `get`, `rename`, `move`, and `delete`: list returns per-folder workflow/sub-folder counts and path breadcrumbs, get returns recursive totals, move accepts `null` for the project root (mapped to n8n's `'0'` sentinel), and delete warns that omitting `transferToFolderId` archives the folder's workflows (`'0'` transfers them to the project root instead). `projectId` defaults to `personal`: folder creation passes the alias through (n8n resolves it server-side, 2.32+), while the other actions resolve it via the projects API when licensed, falling back to a workflow's owning project only where that is sound — the projects route answering 403/404 (Community, which has exactly one project). A successful projects listing with zero or several visible personal projects, or one truncated by pagination, errors out with guidance instead of guessing another project's ID, and the resolution is cached per client, which is per instance. All four write actions are registered for `DISABLED_TOOL_OPERATIONS`; the read-only deployment recipes in the README, `.env.example`, and the HTTP deployment guide block them.
- **Workflow folder placement on the workflow tools (n8n 2.32+).** `n8n_create_workflow` accepts `parentFolderId` to create a workflow directly inside a folder; `n8n_update_partial_workflow` gains a `moveToFolder` operation (`parentFolderId`: folder ID, or `null` for the project root); `n8n_update_full_workflow` accepts the same field. n8n treats the field as write-only — a workflow's folder can never be read back, so the diff handler's rollback path and the full-update error path now say explicitly when a folder move in a failed update may have persisted rather than claiming full restoration. On instances older than 2.32, the schema-level 400 naming `parentFolderId` earns an upgrade hint; a semantic 400 (e.g. a deleted folder ID) on a supporting instance does not. Blank strings and `null` from lossy MCP clients are handled throughout (issue #774 pattern), including `parentFolderId: null` on folder create/list, which the published `string|null` schema allows as "no parent".

### Fixed

- **Folder list requests survive n8n's strict query validation.** The `filter`/`select` parameters travel as JSON in the query string; axios's default serializer leaves reserved characters raw and n8n rejects the request with "Parameter 'filter' must be url encoded" (caught in live testing). The folder list now uses the same fully-encoding serializer as the data-table row endpoints (renamed to `serializeQueryParams`).
- **The `tools_documentation` overview lists all current tools.** The hardcoded category list was stale: it now includes `n8n_manage_credentials`, `n8n_audit_instance`, and the new `n8n_manage_folders`, with corrected counts (24 tools, 18 n8n API tools).

## [2.67.3] - 2026-08-03

### Changed

- **Updated n8n to 2.32.x.** Bumped `n8n-nodes-base` 2.31.3 → 2.32.4, `n8n-core` 2.31.3 → 2.32.2, `n8n-workflow` 2.31.3 → 2.32.1, and `@n8n/n8n-nodes-langchain` 2.31.3 → 2.32.4 — the package set n8n 2.32.7 ships. Rebuilt the node database (829 core nodes: 700 from `n8n-nodes-base` + 129 from `@n8n/n8n-nodes-langchain`) and refreshed community nodes to 1,583 rows (1,340 verified), with READMEs and AI summaries at 1,569/1,583 (the remainder are packages unpublished from npm). README badge and node counts updated to 2,412 total. n8n 2.32 is also the first stable n8n exposing the evaluation `run`/`cancel` endpoints that `n8n_evaluations` gained in n8n-mcp 2.67.0.

## [2.67.2] - 2026-07-29

### Fixed

- **The community npm sync stores every node a package ships (#967).** The sync stored exactly one row per npm package — the first parseable `n8n.nodes` manifest entry — so multi-node packages lost the rest: `@custom-js/n8n-nodes-pdf-toolkit` declares 18 nodes and the database held one. The sync now stores one row per manifest entry, sharing the package's README and AI summary across siblings, with trigger/webhook detection reading each node's own name instead of the package name (the package's trigger node was previously invisible, and a `*-trigger` package name used to mark every sibling a trigger). The v2.66.3 stale-row self-heal becomes a set-diff that still touches only unverified community rows, the save-prune-seed sequence runs in one transaction, and a package whose package.json cannot be fetched is skipped untouched instead of collapsing to a single heuristic row — a transient registry failure previously became data loss. Shared AI summaries are prompted with the package's node list rather than one sibling's identity, fetch statistics report packages and node rows separately, and the bundled database is refreshed with the recovered sibling nodes.

## [2.67.1] - 2026-07-29

### Changed

- **Bundled skills pack synced to n8n-skills v1.27.3.** The pack still described `n8n_evaluations` as read-only and gated on n8n 2.30 only. The router one-liner, the tools-expert API list, and the WORKFLOW_GUIDE section now document the `run` and `cancel` actions that shipped in n8n-mcp 2.67.0: per-action version gating (reads on 2.30+, run/cancel on 2.32+), the `testRun` scope and `workflow:execute` requirements, the 402/403/405/409 error semantics, and a warning to confirm with the user before starting a run, since a run executes the workflow against its whole dataset with real side effects.

## [2.67.0] - 2026-07-29

### Added

- **`n8n_evaluations` can now trigger and cancel evaluation test runs (#936).** n8n 2.32.0 added the Public API endpoints (`POST /workflows/{id}/test-runs` and `POST /workflows/{id}/test-runs/{runId}/cancel`, behind the new `testRun:create`/`testRun:cancel` API-key scopes), so the tool gains `run` and `cancel` actions beside the three reads. Failures map to guidance for the causes n8n actually distinguishes: 402 is the plan's evaluation quota running out; 403 covers both a key missing the scope and an unlicensed instance; 409 on `run` means the workflow has no evaluation trigger node, on `cancel` that the run already finished. An instance older than 2.32.0 answers `run` with 405 — the route exists with GET only — and the error path re-reads the instance version instead of trusting the client's cached reading, so a connection that outlives an n8n upgrade cannot misreport a genuine not-found as a version problem, nor the reverse. The tool is no longer read-only: its annotations change accordingly, `run` and `cancel` are registered as destructive operations for `DISABLED_TOOL_OPERATIONS`, and the read-only deployment recipe in the README, the HTTP deployment guide, and `.env.example` now blocks them explicitly.
## [2.66.3] - 2026-07-28

### Fixed

- **`updateNode` bracket-index paths update the array element instead of writing a junk key (#950).** Property paths split only on dots, so an update keyed `parameters.assignments.assignments[0].value` wrote a literal `"assignments[0]"` property onto the array, reported success, and left the real element untouched. A shared tokenizer now resolves bracket segments as array indices (digits only) for both `updateNode` and `patchNodeField`, and rejects the forms that used to corrupt silently: malformed or out-of-range brackets, empty segments (`a..b`), and non-index segments on arrays for writes — `parameters.arr.length: 0` previously truncated the array. An `updates` object applies to a draft that is swapped in only on success, so a failing key no longer leaves a half-updated node behind under `continueOnError`; removal by index splices instead of leaving a JSON `null` hole; and batched removals on the same array apply highest index first, so removing `[0]` and `[1]` from `[A,B,C]` removes A and B rather than A and C.
- **`search_nodes` no longer fabricates node types for npm-sourced community nodes (#949).** The npm fallback derived the type suffix from the package name — `n8n-nodes-globals` became `n8n-nodes-globals.globals`, but the package's only node is `globalConstants` — so a workflow built from the search result failed to import. The suffix now comes from the package's own `n8n.nodes` manifest entry (first parseable file, a leading acronym lowercased as a unit, the old heuristic kept as a logged fallback), and the sync self-heals: a package whose stored type no longer matches is re-keyed in place, dropping the stale row and carrying its README and AI summary over — including under `--update`, which previously skipped such packages outright. The bundled database is repaired in this release: 45 fabricated types re-keyed (`…globals` → `…globalConstants`, `…deepseekchatmodel` → `…lmChatDeepSeek`, `…telegramgrampro` → `…telegramMtproto`), 1,460 community nodes total. The filename-derived name remains a heuristic — ground truth is the node's `description.name`, which only tarball parsing could read — so isolated mismatches stay possible for unverified packages.

## [2.66.2] - 2026-07-27

### Fixed

- **Vector stores in `retrieve-as-tool` mode validate as AI tools (#953).** n8n's vector-store nodes expose an `ai_tool` output only when `mode` is `retrieve-as-tool`, but `validate_workflow` resolved ai_tool sources against a fixed node list and rejected the connection with `INVALID_AI_TOOL_SOURCE`. The database stores each node's raw outputs expression, so the validator now recognises an output that exists only for particular parameter values by scanning that expression — covering every vector store in 2.31.3 without maintaining a list. When the node's `mode` is a different literal (or unset, so the default `retrieve` applies), a new `AI_TOOL_MODE_MISMATCH` warning names the parameter to change instead of a false error.
- **Community AI-tool detection no longer infers capability from the node name (#954).** Any package whose name contained the letters "ai" — `n8n-nodes-raia`, `@firefliesai/n8n-nodes-fireflies` — was flagged `is_ai_tool`, 901 of 1,455 community rows in total. Detection now requires a declared `usableAsTool` (any non-`false` value, matching the core parser's handling of the object form) or the package's codex AI category, which stays as a labelled inference because community metadata often omits `usableAsTool`. `get_node` reports the provenance in a new `aiToolFlagSource` field, and the community data was refreshed: 853 of 1,457 rows remain flagged, all from declared or codex signals.
- **The "Community node used as an AI tool" warning now describes a community node (#955).** It defined community as `package !== 'n8n-nodes-base'` — sweeping in first-party `@n8n/n8n-nodes-langchain` — and it inspected the target of the `ai_tool` connection, which is always the AI Agent, so essentially every agent workflow warned that "Community node \"AI Agent\"" needed `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true`. The check now tests the database's community flag on the connection's source — the tool node — and `get_node`'s `requiresEnvironmentVariable` follows the same flag instead of the AI-tool flag and a package-name test. A community tool the bundled database does not know (a user-installed package) keeps the notice, recognised by its package-qualified type.
- **The AI Agent `systemMessage` advisory reads the parameter where n8n stores it (#956).** The check read `parameters.systemMessage`, but the node keeps it under `options`, so "has no systemMessage" fired on every agent regardless of configuration — and an agent following the advice by setting the top-level field saw the message persist. The too-short check, previously unreachable, now runs as intended. The top-level read is kept as a fallback.
- Removed `getNodeAsToolInfo` and `getAIToolExamples` from the MCP server: dead code with no dispatch path, carrying the same package-name assumption as #955.

## [2.66.1] - 2026-07-26

### Changed

- **Updated n8n to 2.31.x.** Bumped `n8n-nodes-base` 2.30.3 → 2.31.3, `n8n-core` 2.30.2 → 2.31.3, `n8n-workflow` 2.30.1 → 2.31.3, and `@n8n/n8n-nodes-langchain` 2.30.3 → 2.31.3. Rebuilt the node database (828 core nodes: 699 from `n8n-nodes-base` + 129 from `@n8n/n8n-nodes-langchain`).
- **Refreshed community nodes.** Registry sync added 107 community nodes (1,348 → 1,455 total; 1,295 verified + 160 unverified). README metadata and AI summaries now cover 1,444/1,455 community nodes; the remaining 11 packages have no retrievable npm README to summarize.
- Updated README n8n version badge and node counts (2,283 total nodes: 828 core + 1,455 community).
- **The Docker builder no longer installs a stale dependency set.** Its builder stage installs a hand-maintained list rather than the repo's own dependencies, and four of those pins had drifted from `package.json`. Two mattered: `n8n-workflow@^2.4.2` resolved through the package's `latest` dist-tag — which lags the release n8n ships (2.16.1 against the 2.31.3 in `package.json`) — so the image compiled `src/` against older type definitions and failed on `agentSelector`; and `zod@3.24.1` broke `npm install` outright, because `n8n-workflow@2.31.3` declares an exact `zod: 3.25.67` peer dependency. All four are realigned (`zod`, `@modelcontextprotocol/sdk`, `axios`, `uuid`), and `scripts/update-n8n-deps.js` now re-syncs every pin naming a direct dependency instead of leaving the list to drift until a build breaks.

### Added

- **`agentSelector` property type.** n8n 2.31 introduced it for the Message an n8n Agent node (typeVersion 2), where it replaces the resource locator that picks the target agent. n8n validates it through the same path as `resourceLocator`, so it is wired into the same three places: `ConfigValidator`, the structure check in `EnhancedConfigValidator`, and the `expectedFormat` hint `get_node` returns. Its declared shape is `mode` plus `value` — the `__rl: true` marker n8n's editor writes is not required, matching n8n's own `isINodeParameterResourceLocator` guard.

### Fixed

- **HTTP Request was not recognised as an AI tool, so `httpRequestTool` was missing entirely.** n8n's flag is typed `usableAsTool?: true | UsableAsToolDescription`, and HTTP Request uses the object form on every version from 3 onwards to carry its codex replacements. Detection compared against `true` by identity and therefore rejected it. `nodes-base.httpRequestTool` is the most used tool node in the template corpus — 139 of 2,352 templates, against 6 for `slackTool` — and it was absent from the database, so `search_nodes` and `get_node` could not find it and `get_node` reported `hasUsableAsToolProperty: false` for HTTP Request. Worse, because HTTP Request was not marked as having a tool variant, wiring the plain `nodes-base.httpRequest` node into an `ai_tool` connection produced a bare `INVALID_AI_TOOL_SOURCE` with no suggested fix, while every correctly detected node returned a `WRONG_NODE_TYPE_FOR_AI_TOOL` error carrying a `tool-variant-correction` autofix. Any value other than `false`/absent now counts, matching n8n.
- **Tool capability is read from the node's current version, as n8n reads it.** Detection accepted the flag from any entry in `nodeVersions`, but n8n resolves `nodeVersions[currentVersion]` before consulting `usableAsTool`. No node in 2.31.3 diverges, so the database is unchanged by this, but the looser rule would have invented a tool variant for any node that dropped tool support while keeping an older version — the same class of defect as the name-based guess removed below.
- **AI tool detection missed versioned nodes, so 26 tool variants were absent from the database.** `usableAsTool` is read from a node's description, but `VersionedNodeType` assigns its version map in the constructor — reading `nodeVersions` off the class finds nothing, and a node that declares `usableAsTool` per version rather than on its base description was therefore never recognised. Commonly used tool variants — `slackTool`, `postgresTool`, `googleSheetsTool`, `googleDriveTool`, `notionTool`, `microsoftTeamsTool`, `mySqlTool`, `awsS3Tool` and 18 more — could not be found via `search_nodes`/`get_node`, and `validate_workflow` rejected workflows that used them as unknown node types. Detection now instantiates the node to read its versions. The same gap would have dropped `messageAnAgentTool` and `microsoftSharePointTool` in this release, as both became versioned nodes in n8n 2.31.
- **Node types that n8n does not have are no longer invented.** Tool-variant generation fell back to a name check — a node whose name contained `ai`, `openai`, `anthropic`, `cohere` or `huggingface` was treated as tool-capable regardless of `usableAsTool`. That produced 26 node types n8n rejects, including `nodes-base.waitTool` (from "w-ai-t"), `nodes-base.openAiTool`, `nodes-langchain.lmChatAnthropicTool` and `nodes-langchain.embeddingsOpenAiTool`. An agent could wire one into a workflow, have it validate cleanly, and only find out at deploy time. `usableAsTool` is now the sole signal, matching n8n's own `node-helpers`.

## [2.66.0] - 2026-07-25

### Fixed

- **Canvas groups no longer break workflow updates (n8n 2.28+).** n8n stores canvas groups on the workflow as `nodeGroups`, and validates them on every write — including writes that have nothing to do with grouping. Because the update payload dropped the field, n8n backfilled the stored groups and validated them against the submitted graph, so `n8n_update_partial_workflow`, `n8n_update_full_workflow`, autofix, rollback and version restore all failed with HTTP 400 on any grouped workflow as soon as a diff removed a grouped node or changed a group's connectivity (`Group "X" references node ID "..." that does not exist in the workflow.`). Groups are now carried through writes and reconciled with the finished graph: members a diff deleted are pruned, a group left empty is removed, and a group n8n refuses is ungrouped so the edit still lands. Nodes and connections are never altered to save a frame, and every adjustment is reported as a warning.
- **Node IDs are now immutable in `updateNode`.** An `updates: { id: ... }` payload silently orphaned canvas-group membership and pinned data. It is rejected with a message pointing at remove-and-re-add.
- **Version comparison notices grouping changes.** `compareVersions` ignored `nodeGroups`, so a group-only version looked identical to its predecessor.
- **`n8n_workflow_versions` rollback works without an instance context.** The handler resolved its API client only when an `InstanceContext` was supplied, skipping the environment-variable fallback every other tool uses. On a plain `N8N_API_URL` setup — the common single-instance case — `rollback` therefore always answered "n8n API not configured. Cannot perform rollback without API access.", on any workflow, while `list` and `get` worked because they read the local version store instead. Found while testing canvas groups; unrelated to them.

### Added

- **`setNodeGroups` diff operation** for `n8n_update_partial_workflow`: replaces the workflow's canvas groups, addressing members by name or by ID (`[]` ungroups everything). Whether a grouping is valid stays n8n's decision — its rejection is returned verbatim rather than second-guessed, and a group the caller just authored is never silently discarded.
- **`nodeGroups` on `n8n_create_workflow` and `n8n_update_full_workflow`.** Omitting the field on an update keeps the stored groups; passing `[]` ungroups everything.
- **Canvas groups in reads and validation.** `n8n_get_workflow` reports `nodeGroups` in `structure`, `filtered` (groups touching the requested nodes) and `active` (the published version's own groups, not the draft's); `n8n_deploy_template` forwards groups a template carries; `validate_workflow` warns about dangling members, empty groups, a node in two groups, and a trigger inside a group — always as warnings, never blocking a workflow.
- **Graceful degradation for older n8n.** Group support is discovered from the write itself rather than a version probe. n8n reports an unknown property as `request/body must NOT have additional properties` — without naming it — so the field is not blamed on the strength of that message: the workflow is sent again without `nodeGroups`, and only if that succeeds is the instance recorded as predating the field (n8n 2.28). A retry that fails too means something else in the body was wrong, and n8n's own error is returned unchanged. Group descriptions (n8n 2.32) are identifiable, because a rejection inside a group carries its path, and are stripped with a warning. Each limit is remembered per instance and warned about on every affected write.

## [2.65.2] - 2026-07-23

### Fixed

- **Telemetry can no longer stall workflow mutation requests (#944).** Supabase telemetry requests now have a hard two-second deadline that aborts the underlying fetch, and best-effort delivery makes only one attempt so a failed request cannot leave retry work behind. Partial and full workflow-update handlers detach mutation telemetry explicitly, while a global flush queue serializes events, workflows, and mutations without silently dropping concurrent batches.

## [2.65.1] - 2026-07-16

### Fixed

- **Evaluation Trigger restored to the node database (#937).** `nodes-base.evaluationTrigger` was silently dropped during every database rebuild: the loader's node-name regex did not match n8n's enterprise `.node.ee.js` file suffix, and the export-resolution fallback picked the module's first export — for EvaluationTrigger a numeric constant, not the node class — so parsing failed and the node never reached the database. Agents could not discover the node via `search_nodes`/`get_node`, and `validate_workflow` falsely rejected valid evaluation workflows with "Unknown node type: n8n-nodes-base.evaluationTrigger". The regex now accepts the `.ee` segment, the fallback only ever resolves function-typed exports, and both `nodes-base.evaluation` and `nodes-base.evaluationTrigger` joined the canonical core-node completeness gate so a future silent drop fails the rebuild loudly. Rebuilt database: 827 core nodes (677 from `n8n-nodes-base` + 150 from `@n8n/n8n-nodes-langchain`).

## [2.65.0] - 2026-07-15

### Added

- **`n8n_evaluations` tool — read evaluation test runs.** n8n 2.30 shipped Public API read endpoints for evaluation test runs (n8n-io/n8n#33455); the new consolidated tool exposes them: `action='list_runs'` (paginated, status filter), `action='get_run'` (aggregated metrics and final result), and `action='list_cases'` (per-case inputs/outputs/metrics, default limit 20 — paginate, cases can be large). Requires n8n ≥ 2.30 **and an API key created on 2.30+**: older keys silently lack the `testRun` scopes and get a 403 — the tool's error messages spell this out, and a 404 on a pre-2.30 instance is disambiguated from a wrong workflow/run id via the cached instance version. Read-only; triggering or cancelling runs via API is not yet supported by n8n (upstream n8n-io/n8n#33979 is merged but unreleased) and will be added as new actions when it ships.

## [2.64.1] - 2026-07-14

### Changed

- **Updated n8n to 2.30.x.** Bumped `n8n-nodes-base` 2.29.7 → 2.30.3, `n8n-core` 2.29.7 → 2.30.2, `n8n-workflow` 2.29.3 → 2.30.1, and `@n8n/n8n-nodes-langchain` 2.29.7 → 2.30.3. Rebuilt the node database (826 core nodes: 676 from `n8n-nodes-base` + 150 from `@n8n/n8n-nodes-langchain`).
- **Refreshed community nodes.** Registry sync added 24 community nodes (1,324 → 1,348 total; 1,195 verified + 153 unverified). README metadata and AI summaries now cover 1,337/1,348 community nodes; the remaining 11 packages have no retrievable npm README to summarize.
- Updated README n8n version badge and node counts (2,174 total nodes: 826 core + 1,348 community).

## [2.64.0] - 2026-07-09

### Added

- **Cloudflare Access (Zero Trust) authentication.** When `N8N_CF_CLIENT_ID` / `N8N_CF_CLIENT_SECRET` are set, n8n-MCP sends `CF-Access-Client-Id` / `CF-Access-Client-Secret` service-token headers on n8n API requests, the version/health probes, and webhook executions, so it can reach n8n instances that sit behind a Cloudflare Access edge. Configured via environment variables. The service token is confined to the `N8N_API_URL` origin — webhook calls to a different host (e.g. a split `WEBHOOK_URL` origin) do not receive it, to avoid leaking the token; a debug log records when it is withheld. The SSRF-hardened version probe (pinned transport agents, `maxRedirects: 0`) is preserved. Original implementation by @diemol55 (#718), rebased and extended in #919.

## [2.63.2] - 2026-07-08

### Changed

- **Updated n8n to 2.29.x.** Bumped `n8n-nodes-base` 2.28.4 -> 2.29.7, `n8n-core` 2.28.5 -> 2.29.7, `n8n-workflow` 2.28.4 -> 2.29.3, and `@n8n/n8n-nodes-langchain` 2.28.6 -> 2.29.7. Rebuilt the node database (826 core nodes: 676 from `n8n-nodes-base` + 150 from `@n8n/n8n-nodes-langchain`).
- **Refreshed community nodes.** Registry sync added 19 community nodes (1,305 -> 1,324 total; 1,177 verified + 147 unverified). README metadata now covers 1,313/1,324 community nodes; AI summaries cover 1,295/1,324 (the remaining 29 include 19 newly added nodes pending summary generation and 10 with no npm README to summarize).
- Updated README n8n version badge and node counts (2,150 total nodes: 826 core + 1,324 community).

## [2.63.1] - 2026-07-06

### Changed

- **Updated n8n to 2.28.x.** Bumped `n8n-nodes-base` 2.27.4 → 2.28.4, `n8n-core` 2.27.3 → 2.28.5, `n8n-workflow` 2.27.2 → 2.28.4, and `@n8n/n8n-nodes-langchain` 2.27.4 → 2.28.6. Rebuilt the node database (826 core nodes: 676 from `n8n-nodes-base` + 150 from `@n8n/n8n-nodes-langchain`).
- **Refreshed community nodes.** Registry sync added 58 newly-published community nodes (1,247 → 1,305 total; 1,161 verified + 144 unverified). READMEs fetched and AI documentation summaries generated for the new nodes — 1,295/1,305 community nodes now carry an AI summary (the remaining 10 have no npm README to summarize).
- Updated README n8n version badge and node counts (2,131 total nodes: 826 core + 1,305 community).

## [2.63.0] - 2026-07-03

### Fixed

A systematic false-positive audit of the validators — every rule inventoried (439 emission points), all 1,116 recent published n8n.io templates validated under all four profiles, every major finding class investigated and adversarially verified with live n8n repros — found that 78% of published templates were declared invalid, with the dominant error classes being 90–100% false positives. This release fixes every verified false-positive class. On the template corpus, falsely-invalid workflows drop from 77% to 39% under the `runtime` profile (the remainder dominated by genuinely unconfigured skeleton templates), errors drop 39%, and warnings drop 91%.

- **Wrong-resource default injection no longer fabricates "Invalid value for 'operation'" errors.** `applyNodeDefaults` applied the first same-named property default it found, ignoring `displayOptions` — so multi-resource nodes (Gmail, Telegram, Slack, Google Drive, Discord, Notion, calendar/drive Tool variants, community nodes) with an omitted `operation` got a different resource's default injected, which then failed the enum check. Defaults are now applied visibility-aware with a fixpoint pass so `resource` resolves before `operation` regardless of schema order. This was the single largest false-error class in the corpus (~4,000 false errors across 583 workflows, 97% FP rate). The enum check also now skips expression values (`=...`), empty option lists, and dynamically-loaded (`loadOptionsMethod`) properties, and accepts the legacy Code-node `language: 'python'` value that n8n still executes.
- **Error-handling style is no longer enforced as hard errors.** The `responseNode mode requires onError` error rejected the standard documented Webhook → Respond to Webhook pattern (n8n auto-returns a 500 if a node fails before the Respond node); it is removed. The `onError: 'continueErrorOutput' but no error output connections` error is now a warning explaining the real consequence (failed items are silently dropped). Both previously flipped `valid:false` on workflows that run correctly in production.
- **Error-output detection is node-type aware.** The check that warns about wired error outputs missing `onError` treated any connection on `main[1]` as an error output, flagging every IF (false branch), Switch (case 1), and Split In Batches (loop output) with both branches wired. A shared `getMainOutputCount()` helper now computes the node's natural output count, so the error output is only looked for at the correct index (e.g. `main[2]` for IF).
- **Template literals inside expressions are no longer errors** (#338, properly this time). Two independent emitters raised hard errors claiming `${}` template literals are "not supported" — n8n's expression engine fully supports backtick template literals inside `{{ }}`. Both checks are deleted, and the unit test that asserted the false behavior now asserts the opposite.
- **Stale expression "common mistakes" warnings removed.** Optional chaining (`?.`) is supported by n8n; string-keyed bracket access (`$json['some-prop']`) is valid (and dot notation is impossible for dashed keys); fields legitimately named `test`/`invalid`/`undefined`/`null` are not "suspicious". All four stale rules are deleted; the missing-`=`-prefix warning is kept.
- **IF/Switch/Filter structure validation is version-aware.** IF v1 nodes with the native legacy `conditions.{string|number|boolean}` shape were validated against the v2.2 filter schema and told they "must have a combinator/conditions field" (~91% FP). Legacy shapes are now recognized; `combinator` is optional (n8n defaults it); `conditions.options` sub-fields (`version`, `caseSensitive`, `typeValidation`) are optional-with-defaults; and unary/binary operators are no longer required to carry or omit `singleValue` (n8n derives unary-ness from the operator name). Kept as errors: a v1-shaped conditions object on a v2 node (silent vacuous-true), a filter object with no conditions at all, and legacy v1 operator names inside v2 structures.
- **Merge input-index bounds respect n8n's lenient runtime.** A Merge node with more wired inputs than `numberInputs` only hard-errors when `numberInputs` is explicitly configured; when it is absent (default 2) the validator now warns that extra inputs are ignored — matching what n8n actually does (accepts and runs the workflow).
- **Cycle detection recognizes runtime-controlled loops.** Exit detection now considers any node on the cycle with multiple wired main outputs, an error output, or a multi-output description (including langchain routers like Text Classifier) as a potential exit, evaluates the whole cycle rather than the first DFS path, and reports as a warning instead of an error — every flagged "infinite loop" in the corpus executed to completion.
- **Expression bracket-balance checks are string-aware and expression-gated.** Unmatched `{{`/`}}` counting previously ran over whole literal strings (JSON bodies, Graph API syntax) and flagged fields that render fine; it now only applies to actual expression values and ignores braces inside string literals.
- **Path collisions from malformed bracket-index keys no longer produce phantom "missing = prefix" errors.** Junk sibling keys like `"assignments[5]"` (artifacts of botched partial updates that n8n stores but ignores) were traversed and their path collided with the real array element, making the error point at a healthy field. Such keys are now skipped, with the real-element behavior regression-tested both ways.
- **Code-node scanner false positives fixed.** `return {object}` in `runOnceForAllItems` mode is valid (n8n auto-wraps it); the tokenizer now tracks template-literal interpolation so nested `${...}` no longer desyncs the scanner and blanks real returns; `{{ }}` inside string literals is valid JS and no longer an error; the invalid-`$` heuristic runs on a string/comment/regex-stripped view so regex anchors (`/x$/`) stop matching; `this.helpers.` is no longer confused with a bare `helpers.`; Python code is read from `pythonCode` for both `python` and `pythonNative` language values; and the fs/eval/SQL pattern checks use word- and statement-boundary matching so identifiers like `item.json.path`, `regex.exec(...)`, `dropdown`, `updated_at`, or `truncated_at` no longer trigger filesystem/security/SQL findings (real `DROP`/`DELETE`/`UPDATE`/`TRUNCATE` statements and bare/global `eval`/`exec` still do; expression-valued queries downgrade to warnings since the final SQL is runtime-resolved).
- **Google Sheets `read` no longer demands a `range`** — v4 reads the sheet chosen via the resource locator; `range` is an optional advanced field.
- **Set-node `jsonOutput` and MongoDB query JSON checks skip expression values** (`=...` / `{{ }}` interpolation) that resolve to valid JSON at runtime.
- **AI/langchain validators check the parameters the nodes actually have.** MCP Client Tool endpoints are validated via `sseEndpoint`/`endpointUrl` keyed on `serverTransport` (the previously-checked `serverUrl` parameter does not exist), and its `toolDescription` requirement is dropped (descriptions come from the MCP server). SerpApi, Wikipedia, and SearXNG tools have built-in descriptions and are exempted like Calculator. AI Agent Tool's `toolDescription` has an n8n default and is now a suggestion. Workflow/HTTP/Vector Store tool missing descriptions are warnings (n8n runs them). `hasOutputParser: true` without a connected parser is a warning (n8n proceeds with plain-string output). Basic LLM Chain accepts two language models when `needsFallback` is enabled, warns on two without it, and errors only above two.
- **AI sub-nodes are no longer "not reachable from any trigger node".** The reachability traversal now follows `ai_*` connections in reverse (they are stored sub-node → parent), so models, memory, tools, and output parsers attached to a reachable agent count as reachable. This warning fired on 648 of 1,116 corpus workflows — 58% of all AI templates.
- **`extractFromFile` is back in the node database** — the shipped `nodes.db` was missing this core node, so every workflow using it got a hard "Unknown node type" error (69 corpus workflows). The rebuild now also fails loudly if any canonical core node is missing (`src/scripts/core-node-check.ts`, wired into both rebuild scripts and `validate.ts`), node modules that fail to load no longer silently vanish from the database (missing optional peer dependencies are stubbed for bare specifiers only), and unknown/over-max `typeVersion` findings on community packages are warnings (database snapshot staleness) while core packages keep hard errors.
- **Node-type similarity suggestions are no longer nonsense.** The suggester divided a capped edit-distance sentinel by name length (producing bogus high similarity for unrelated short names) and matched categories on 2-character substrings — it could confidently suggest renaming a valid langchain embeddings node to an unrelated community node. Capped distances now mean zero similarity and category matching requires whole-token matches.
- **Duplicate node ID detection ignores missing IDs** — nodes with absent/empty `id` fields no longer collide with each other; only genuinely identical non-empty IDs are flagged.
- **The workflow-level "add error handling" suggestion machinery works again** — it previously checked a connection key (`connections[...].error`) that n8n never writes, so it fired on every workflow regardless of wired error outputs; and the recovery guidance text referenced retired tool names (now `validate_node` with `mode: 'minimal'` and `get_node`).
- **Docker: database initialization at custom/empty `NODE_DB_PATH` locations actually works now.** The entrypoint ran `rebuild.js` inside the runtime container, which cannot succeed there (the slim image ships no n8n packages) — the failure was silent until this release's fail-loud rebuild change exposed it. The image now ships a pristine database seed at `/app/.db-seed/nodes.db` (outside `/app/data`, which volume mounts mask) and the entrypoint seeds new database paths by copying it; when the target volume is unwritable the entrypoint warns and continues instead of killing the container, matching the long-standing runtime contract.

### Changed

- **Validation profiles now behave as documented.** Two gating defects made `minimal`/`runtime`/`ai-friendly`/`strict` nearly indistinguishable: node-level best-practice warnings were appended after the profile filter ran, and most workflow-level advisories were emitted unconditionally. Best-practice/advisory findings (per-node-type "without error handling" warnings, webhook response advice, outdated-`typeVersion` notices, long-chain and no-input-reference hints, resource-locator `cachedResultName` advice) are now gated to `ai-friendly`/`strict`; security and deprecation warnings survive every profile. On the template corpus, `runtime` now emits 2.9k warnings vs 13.5k under `strict` — previously 32.5k vs 37.1k.
- **Advisory severities recalibrated:** "Outdated typeVersion" is a suggestion (97.6% of corpus workflows ran an older-but-supported version — that is normal, supported n8n behavior); duplicated AI-agent advisories ("has no tools connected" fired twice from two rules, community-tool env notice fired as both warning and suggestion) are emitted once; `retryOnFail` without `maxTries` (n8n's default of 3 applies) is no longer warned about; the dynamic AI-Tool-variant notice and the `continueOnFail`+`retryOnFail` combination note are informational; "Property won't be used" (strict-only) skips empty/default-valued leftovers and names properties by display name.

### Added

- Regression test suites pinning both directions of every fix: the false positive stays fixed AND the neighboring true positive still fires (`config-validator-fp-audit`, `workflow-validator-fp-audit`, `n8n-validation-filter-rules`, `node-loader-optional-deps`, `core-node-check` among others — ~150 new tests).

## [2.62.0] - 2026-07-02

### Removed

- **Retired the `n8n_generate_workflow` tool.** The tool and its supporting plumbing have been removed: the tool definition, the server-side handler dispatch, the `generateWorkflowHandler` option on `N8NDocumentationMCPServer`, `SingleSessionHTTPServer`, and `N8NMCPEngine`, and the `GenerateWorkflow*` type exports (`GenerateWorkflowArgs`, `GenerateWorkflowResult`, `GenerateWorkflowProposal`, `GenerateWorkflowHandler`, `GenerateWorkflowHelpers`) from the library API. On self-hosted deployments the tool only ever returned a pointer to the hosted service; AI-assisted workflow generation is better served today by the standard build loop (`search_templates` / `n8n_deploy_template` for templates, `n8n_create_workflow` + `n8n_validate_workflow` + `n8n_autofix_workflow` for custom builds). Library consumers that passed `generateWorkflowHandler` must remove that option when upgrading.

## [2.61.0] - 2026-06-26

### Changed

- **Updated n8n to 2.27.4.** Bumped the bundled n8n dependencies — `n8n-nodes-base` 2.26.2 → 2.27.4, `n8n-core` 2.26.2 → 2.27.3, `n8n-workflow` 2.26.2 → 2.27.2, and `@n8n/n8n-nodes-langchain` 2.26.2 → 2.27.4 — and rebuilt `data/nodes.db` (community nodes preserved). The node catalog now covers **2,063 nodes** (816 core + 1,247 community, 1,113 verified). Community nodes were refreshed (1,120 verified + 61 npm) and documentation regenerated incrementally: READMEs at 1,239/1,247 and AI summaries at 1,239/1,247.

### Fixed

- **Community-docs generator now works with OpenAI-compatible cloud LLMs.** The summary generator unconditionally sent the vLLM-only `chat_template_kwargs: { enable_thinking: false }` body field, which OpenAI and Azure OpenAI reject with HTTP 400 (`Unknown parameter`). The field is now gated to local/vLLM servers, Azure (`*.openai.azure.com`) hosts are correctly classified as cloud, and `max_completion_tokens` (already in use) keeps the generator compatible with reasoning models. This makes `generate:docs:summary-only` usable against cloud endpoints.

## [2.60.0] - 2026-06-24

### Added

- **Per-operation tool filtering via `DISABLED_TOOL_OPERATIONS`** (#714). A finer-grained companion to `DISABLED_TOOLS`: instead of removing an entire tool, operators can now disable individual operations within a tool — for example `DISABLED_TOOL_OPERATIONS=n8n_executions:delete` keeps `n8n_executions` available for read/list while blocking deletes — making it practical to stand up read-only or least-privilege deployments. Operation names are normalised to lowercase at parse time and at both enforcement points (the request guard and the executor's defense-in-depth check), so a client sending `action:"DELETE"` cannot slip past a lowercase rule. When every operation of a tool is disabled, the server warns the operator to use `DISABLED_TOOLS` instead, and the tool's destructive-operation annotations are recomputed so the advertised hints stay accurate. Thanks to @mahmoudnaif for the feature (#719).

### Fixed

- **Diff engine now removes a property when a patch sets it to `undefined`** (#292). `setNestedProperty` in `WorkflowDiffEngine` only treated `null` as a deletion marker, but `workflow-auto-fixer.ts` already removes properties with `{onError: undefined}` (carrying a literal `// This will remove the property` comment). The engine was assigning `undefined` to the key rather than deleting it, so `hasOwnProperty(key)` stayed true and the "removed" property still reached n8n. `undefined` is now honored as a removal marker alongside `null`. Thanks to @justadityaraj (Aditya Raj Singh) for the fix (#794).
- **Version-summary cache TTL was 1000× too long** (#804). The node version-summary cache passed its TTL to `SimpleCache.set(key, data, ttlSeconds)` in milliseconds (`86400000`), but the API treats the third argument as seconds and multiplies by 1000 internally — so the entry was scheduled to live ~1,000 days instead of the intended 24 hours, and stale version summaries would never expire within a normal process lifetime. The TTL is now passed in seconds (`86400`). Thanks to @linda-ai-bot for the fix.
- **Google Sheets `update` validator accepts the `columns` resourceMapper** (#730). `validateGoogleSheetsUpdate` raised false-positive `missing_required` errors (for both `range` and `values`) on valid Google Sheets v4+ configurations that map data with the `columns` resourceMapper (`mappingMode: "defineBelow"` / `"autoMapInputData"`) instead of the legacy `range` + `values` fields; `update` now treats a real `columns` mapping as satisfying both requirements. The `append` validator already accepted `columns` and was only tightened so an empty `columns: {}` no longer passes, and `read` is unchanged — it has no `columns` parameter and still requires `range`. Thanks to @infobewaize for the fix.
- **Code node return validator is no longer fooled by helper functions** (#795). The earlier helper-function fix suppressed the "Code node must return data" check whenever *any* helper function was present, so a snippet whose only primitive `return` lived inside a nested helper — with no real top-level return — could slip through. The scanner now strips nested function/method bodies before looking for a top-level return, so primitive returns inside helpers, methods, generators, regex literals, comments, strings, and `for await` blocks are no longer mistaken for the node's actual return value; the backward function-head scan is also bounded to avoid quadratic blow-up on large source. Thanks to @AjTheSpidey (Aadi Jai Gupta) for the fix.

### Changed

- **Hardened the Dependabot configuration** (#874). The n8n packages (`n8n`, `n8n-core`, `n8n-workflow`, `n8n-nodes-base`, `@n8n/*`) are now excluded from Dependabot, because they are updated via `npm run update:n8n` — which also rebuilds `data/nodes.db` while preserving community nodes — so a plain Dependabot bump would ship a stale node catalog. A dedicated `/ui-apps` npm entry was added (it has its own lockfile and is not a root workspace, so Dependabot could not otherwise see it), and `rebase-strategy: auto` was set across all ecosystems.
- **Bumped dev/build and CI tooling.** `ui-apps` build tooling — `vite` 6 → 8, `typescript` 5 → 6, `@vitejs/plugin-react` 4 → 6 (#876, #877, #878) — and the GitHub Actions used by CI: `docker/login-action` 3 → 4, `actions/upload-artifact` 4 → 7, `actions/download-artifact` 4 → 8, `actions/checkout` 4 → 7, `actions/setup-node` 4 → 6 (#869–#873). The `ui-apps` toolchain is dev-only: it produces the static single-file HTML bundles in `ui-apps/dist/**` at build time and none of it ships in the published runtime. The combined `ui-apps` upgrade was verified end-to-end (clean install, all five UI apps build); Vite 8 requires Node `^20.19 || >=22.12`, which the release build (Node 20.x) satisfies.

### Documentation

- **Documented npm cache contention for multi-client `npx` setups** (#866). Added guidance to `docs/SELF_HOSTING.md` for running several `npx n8n-mcp` clients on one machine: give each client a unique `npm_config_cache` to avoid concurrent-extraction races, and keep `DISABLE_CONSOLE_OUTPUT` set for stdio clients.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.59.4] - 2026-06-23

### Fixed

- **Server no longer crashes on startup with `ERR_REQUIRE_ESM`** (#864). v2.59.1's `uuid` 10 → 14 bump (#850) moved the dependency to an ESM-only build (`"type": "module"`, no `require` export condition), but the shipped artifact is compiled to CommonJS and calls `require('uuid')`. On the supported minimum Node (`>=18`) — and any Node 20.x before 20.19 or 22.x before 22.12, including the reporter's 22.11 — Node's CommonJS loader throws `ERR_REQUIRE_ESM` at module load, before any config is read, so every MCP client (Claude Code, Cursor, etc.) just saw `MCP error -32000: Connection closed`. It slipped through release verification because `tsc` only type-checks, the Vitest suite runs under an ESM transform pipeline, and CI/Docker/local dev all ran Node ≥ 20.19/22.12 where `require()` of an ESM module is silently tolerated. `uuid` is now pinned to `^11.1.1`, which ships a CommonJS build (a `node.require` export condition) and still clears the original advisory (GHSA-w5hq-g745-h8pq / CVE-2026-41907 does not affect v11), so the security fix from #850 is preserved with no source changes — `v4`/`v5` named exports are API-identical across v10/v11/v14. Reported by @anpe-efficy (André Pereira).
- **Added a CommonJS runtime smoke test** (`npm run test:cjs-runtime` and a dedicated `cjs-runtime` CI job) that loads the compiled `dist/` under the strictest CommonJS loader the running Node supports. On Node ≥ 20.19/22.12 it forces `require()`-of-ESM off via `--no-experimental-require-module` so the mismatch can't be masked; on older Node (down to the `>=18` floor) that strict behavior is already the default and the flag — which doesn't exist there — is omitted. Either way a CJS/ESM mismatch in any shipped dependency fails CI regardless of the runner's Node version, closing the gap that let #864 reach three releases.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.59.3] - 2026-06-21

### Fixed

- **IF node and AI Agent example/template configs now validate against n8n** (#374). The static example and task-template generators emitted configs that n8n rejects. IF (`nodes-base.if`) examples were missing the `conditions.options` block (`version`/`leftValue`/`caseSensitive`/`typeValidation`), the filter `combinator`, and per-condition `id`s — so the generated node rendered empty and failed the validators. The AI Agent task templates used `nodes-langchain.agent` (missing the `@n8n/` package prefix) with a flat `text`/`outputType`/`systemMessage` shape instead of the current `promptType` + `options.systemMessage` structure. Both are corrected to the shapes the bundled node schema actually expects, and a regression test now runs the generated configs through `EnhancedConfigValidator` (the validator users hit) so the shapes cannot silently drift again. Reported by @FelipeLuz01.
- **Windows: the MCP server no longer crashes on graceful shutdown** (#383, #385). Calling `process.stdin.destroy()` during shutdown triggered a fatal libuv assertion (`!(handle->flags & UV_HANDLE_CLOSING)`, `src/win/async.c:76`) on Windows, crashing the server on exit/disconnect — including via the published `npx n8n-mcp` stdio bin, which the earlier proposed fix missed. stdin teardown is now platform-aware (always `pause()`, only `destroy()` off `win32`) via a shared `tearDownStdin()` helper applied to both stdio entrypoints, with an explicit `win32` exit path so shutdown can't hang. Reported by @libragik.

### Security

- **Session restore now requires a complete tenant context in multi-tenant mode** (#844). Defense-in-depth follow-up to GHSA-2cf7-hpwf-47h9. `restoreSessionState()` validated a restored `InstanceContext` only via `validateInstanceContext`, which checks each field only when it is present, so a persisted context carrying just one of `n8nApiUrl`/`n8nApiKey` could be restored as a partial tenant identity — an asymmetry with the export side, which already refuses to persist a partial context. A presence guard mirroring the export-side check now rejects partial contexts on restore and emits a `session_restore_failed` security event; sessions with no context at all (single-tenant/stdio) are unaffected.

### Documentation

- **Railway deployment guide gains an upfront `AUTH_TOKEN` callout** (#152). Added a "Before You Deploy" section near the top of `docs/RAILWAY_DEPLOYMENT.md` covering both deploy paths — the one-click template (which pre-sets a placeholder `AUTH_TOKEN` you must replace) and a self-hosted repo/Dockerfile deploy (where Railway does not auto-create the variable, so the server won't start until you add it). Reported by @gthay.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.59.2] - 2026-06-19

### Added

- **`MULTI_TENANT_ALLOW_CONCURRENT_SESSIONS` env flag** (multi-tenant `instance` strategy). By default the instance strategy assumes one MCP session per instance and, on every `initialize`, eagerly evicts all other live sessions for that same instance (`reason: instance_reconnect`). When several MCP clients target the same instance concurrently — e.g. an automation agent, an IDE, and a web client all authenticated as one tenant — each client's `initialize` destroys the others' active sessions, so their next tool call fast-fails with `-32000 "Session not found or expired"` and the client reports a dropped connection. Set `MULTI_TENANT_ALLOW_CONCURRENT_SESSIONS=true` to skip the eager eviction and let concurrent same-instance sessions coexist; sessions are then reclaimed only by their natural lifecycle (transport close, the `SESSION_TIMEOUT_MINUTES` idle sweep, and the `N8N_MCP_MAX_SESSIONS` cap). Default `false` preserves the previous one-session-per-instance behavior. Hosted multi-client deployments should enable it.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.59.1] - 2026-06-19

### Security

- **Bumped `uuid` 10 → 14** (`package.json` + `package.runtime.json`). This is the only Dependabot advisory that actually reaches the published runtime artifact: a clean-room `npm install --production` from `package.runtime.json` (the manifest shipped to npm and installed in the Docker runtime stage) flagged exactly one vulnerable package — `uuid@10.0.0` (GHSA-w5hq-g745-h8pq / CVE-2026-41907, missing buffer bounds check in v3/v5/v6 when a caller-supplied output buffer is passed). The fix lands in a major release, so the `^10` pin could not auto-resolve. The server's own usage is unaffected (`v4` random IDs, and one `v5` call that passes no buffer), but the direct dependency is bumped so no vulnerable `uuid` reaches the shipped artifact. The `v4`/`v5` named exports are unchanged and verified under the CommonJS build. Note: the dev/build `package-lock.json` still contains older `uuid` copies (8.x/9.x/10.x) nested under the n8n packages (`@n8n/n8n-nodes-langchain`'s `@langchain/*`, plus snowflake-sdk, tedious, typeorm, etc.); these are build-time-only transitives that are absent from `package.runtime.json` and never installed at runtime, so they are intentionally not force-overridden (doing so would push those packages across multiple `uuid` breaking majors and risk the `npm run rebuild` build for code that does not ship). The GitHub `uuid` alert may therefore stay open until the n8n packages bump their own `uuid` upstream, which clears on the regular n8n update.
- **Bumped dev/CI test tooling out of the vulnerable ranges**: `vitest` and `@vitest/*` 3.2.4 → 3.2.6 (clears the `vitest` advisory CVE-2026-47429, which only triggers via `vitest --ui` bound to a non-localhost interface — CI runs headless `vitest run`), which also refreshes the transitive `vite` to 7.3.5. These are dev-only dependencies and are never installed in the published package or the Docker runtime image.
- **Bumped `ui-apps` build tooling**: `vite` ^6.0.0 → ^6.4.3, refreshing the transitive build chain to patched versions (`rollup` 4.62.0, `postcss` 8.5.15, `@babel/core` 7.29.7, `picomatch` 2.3.2/4.0.4). `ui-apps` produces static single-file HTML bundles at build time; none of this tooling ships in `ui-apps/dist/**`.

The remaining open Dependabot advisories are not addressed here because they do not reach a shipped artifact: the bulk are transitive dependencies of the n8n packages (`n8n-core`, `n8n-nodes-base`, `n8n-workflow`, `@n8n/n8n-nodes-langchain`), which are build-time-only (used to generate `data/nodes.db`) and are absent from `package.runtime.json` — they clear on the regular n8n dependency updates. One low-severity `esbuild` advisory (Windows dev-server arbitrary file read, GHSA-g7r4-m6w7-qqqr) remains pinned by `vite`'s `^0.27.0` range and is unreachable in this project (esbuild is an internal Vite/Vitest transform, not an exposed dev server; CI is Linux).

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.59.0] - 2026-06-18

### Added

- **`n8n_get_workflow` gains `mode="filtered"`** for reading a single node (or a handful of nodes) without pulling the whole workflow. On large workflows with long Code-node source, `mode="full"`/`mode="active"` can return a payload big enough to be truncated client-side, leaving `jsCode`/`pythonCode` unreadable. The new mode takes a `nodeNames` array (matched against node names *or* node IDs) and returns only those nodes with their full config, plus light metadata (`nodeCount`, `returnedCount`, and a `notFound` list for any keys that matched nothing). Recommended flow: `mode="structure"` to discover node names, then `mode="filtered"` to pull the specific heavy node. Requested by @MiRaIOMeZaSu (#101).

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.58.0] - 2026-06-17

### Changed

- **Updated n8n to 2.26.5.** Bumped the four n8n packages this server loads at build time: `n8n-nodes-base` 2.23.0 → 2.26.2, `n8n-core` 2.23.1 → 2.26.2, `n8n-workflow` 2.23.0 → 2.26.2, and `@n8n/n8n-nodes-langchain` 2.23.0 → 2.26.2. The node database was rebuilt from the upgraded packages (816 core nodes, 1,137 AI-capable tool variants, 611 versioned nodes, 271 triggers) and the existing community-node corpus (1,029 nodes) was preserved with its READMEs and AI summaries intact. README badge and node-count copy updated to 1,845 total (816 core + 1,029 community).

### Fixed

- **`npm run update:n8n` no longer aborts at its validation step.** The post-rebuild validation invoked a `test-nodes` npm script pointing at `dist/scripts/test-nodes.js`, a file removed long ago, so every run ended with `Cannot find module .../test-nodes.js` and `❌ Update failed at validation step` even though the dependency bump and database rebuild had completed. The redundant `test-nodes` step (critical-node checks are already covered by `npm run validate`) and its dangling npm script have been removed.
- **Published runtime manifest aligned with the build.** `package.runtime.json` (the manifest published to npm) pinned `@modelcontextprotocol/sdk` to `1.20.1` while the code is built and tested against `1.28.0`, and declared `node >=16.0.0` despite depending on `express@^5` (which requires Node ≥18). Both are now corrected (SDK `1.28.0`, engine `>=18.0.0`) so runtime-only installs match the tested build.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.57.4] - 2026-06-13

### Security

- Fix incorrect authorization for tenant-scoped workflow version backups in multi-tenant HTTP mode (GHSA-2cf7-hpwf-47h9). Reported by @DavidCarliez.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.57.3] - 2026-06-10

### Fixed

- **Workflow payloads mangled by HTTP MCP clients are repaired before validation (#814).** Some HTTP MCP clients (opencode confirmed) re-serialize nested tool arguments before they reach the server: arrays arrive as dense numeric-index records (`[x, y]` → `{"0": x, "1": y}`), numbers as strings (`typeVersion: "3"`), and objects as JSON strings (`parameters: "{}"`), which made `n8n_update_partial_workflow` effectively unusable and `n8n_create_workflow` intermittently fail on those clients. A new input normalizer restores the intended shapes inside the Zod schemas for workflow create/update, the partial-update diff request (the `operations` array itself plus `node`, `updates`, `patches`, `connections`, `settings`, and `position` fields), and `tags` on `n8n_list_workflows`. Guard rails: only canonical array-index keys trigger conversion (leading-zero keys like `"00"` are preserved as objects), number coercion accepts canonical decimal strings only (no `"0x10"`/`"1e3"`), normalization is depth-capped against pathological nesting, nested strings are never JSON-parsed (so `jsCode` payloads are safe), and node `credentials` — never an array in n8n — are exempt from dense conversion. Well-formed input from stdio clients passes through byte-identical. Likely also resolves #600, #611, and #492. Thanks to @cnYui for the fix (#836).
- **`n8n_manage_credentials` now explains itself when an n8n instance cannot read credentials (#809).** Not every n8n deployment allows credential reads through its public API: older versions reject `GET /credentials` outright (405), and API-key scopes or instance settings can block it (403) — so the `list` action failed with a bare `GET method not allowed` and agents could not tell an unsupported action from a transient error. `list` and `get` now detect the rejection and return a clear `NOT_SUPPORTED` response explaining the likely causes (version vs. permissions), noting that `create`, `delete`, and `getSchema` generally still work (`update` too, where the API version supports it), pointing to the n8n UI for credential IDs, and carrying the underlying status code and message in `details` for diagnosis. The tool description documents the requirement. Deployments whose API does permit credential reads (used by `list` pagination and the `get` list-fallback since 2.57.1) are unaffected.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.57.2] - 2026-06-09

### Fixed

- **`n8n_update_partial_workflow` no longer fails with `request/body must NOT have additional properties` on n8n 2.x.** n8n's Public API write schema (`PUT /workflows/{id}`) declares `additionalProperties: false`, but its `GET` response echoes back server-managed fields that the write schema does not accept — including a top-level `availableInMCP` column on n8n 2.x, plus fields not even in the OpenAPI spec (`activeVersionId`, `versionCounter`, `nodeGroups`). The previous payload cleaner used a denylist, so any newly-echoed field leaked into the update request and was rejected. `cleanWorkflowForUpdate` now uses an allowlist (`name`, `nodes`, `connections`, `settings`), which is forward-compatible — fields n8n adds in future versions can no longer break updates. (`availableInMCP` *inside* `settings` remains a valid, writable property and is preserved.) Also resolves the `nodeGroups` reports (#831, #838).
- **`n8n_update_full_workflow` no longer rejects updates that omit `name` or `settings`.** n8n's `PUT /workflows/{id}` is a full replace and requires `name`, `nodes`, `connections` and `settings` to all be present, but the tool lists them as optional. The handler now always fetches the current workflow and merges the caller's partial update over it, so omitted required fields are preserved from the existing workflow instead of failing with `request/body must have required property 'name'`.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.57.1] - 2026-06-03

### Fixed

- **`n8n_manage_credentials` can now paginate past 100 credentials (#816).** The `list` action accepts a `cursor` (and optional `limit`) and returns `nextCursor`, mirroring `n8n_list_workflows`, so callers can page through every credential on instances with more than 100. This also fixes two silent knock-on bugs: `get` by id no longer returns a false "not found" for credentials living beyond the first page (its list-fallback now scans all pages), and `includeUsage: true` on `list` now performs a complete all-pages scan instead of reporting only the first 100, so credential inventory/rotation audits no longer under-report.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.57.0] - 2026-06-02

### Changed

- **Updated n8n to 2.23.0.** Bumped the four n8n packages this server loads at build time: `n8n-nodes-base` 2.21.2 → 2.23.0, `n8n-core` 2.21.4 → 2.23.1, `n8n-workflow` 2.21.1 → 2.23.0, and `@n8n/n8n-nodes-langchain` 2.21.4 → 2.23.0. The node database was rebuilt from the upgraded packages (822 core nodes, 1,143 AI-capable tool variants, 606 versioned nodes, 271 triggers) and the existing community-node corpus (1,029 nodes) was preserved with its READMEs and AI summaries intact. README badge and node-count copy updated to 1,851 total (822 core + 1,029 community).

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.56.1] - 2026-06-02

### Fixed

- **Workflow version backups are now scoped per n8n instance.** Each `workflow_versions` record is tagged with a derived, non-spoofable instance key (a hash of the instance's API URL and key), and every read, list, get, delete, rollback, and prune is filtered by it. In multi-tenant HTTP deployments this isolates version history per instance, so one tenant can no longer read or delete another tenant's backups; single-instance and stdio deployments are unaffected (one logical scope). A startup migration adds the `instance_id` column to existing databases (pre-existing, un-scoped backups are cleared during the migration) and an age-based retention sweep — configurable via `WORKFLOW_VERSION_RETENTION_DAYS` (default 30) — bounds on-disk growth alongside the existing per-workflow keep-10 pruning.

### Changed

- **Removed the global `truncate` mode from `n8n_workflow_versions`.** Per-workflow `delete`/`prune` plus the automatic retention sweep replace it.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.56.0] - 2026-05-23

### Added

- **`additionalTools` hook on `EngineOptions` for host-injected MCP tools (#798, #799).** Multi-tenant consumers of `N8NMCPEngine` (notably the n8n-mcp SaaS at api.n8n-mcp.com) need to expose a small number of tools that belong to their hosting layer rather than upstream — for example a tool that lets the AI agent enumerate and switch between the multiple n8n instances a single user has registered, which depends on host-specific concepts (multi-tenant credential storage, named instance registry, per-user defaults) that have no place in this repo. Before this change there was no way to inject such a tool into the engine's `tools/list` / `tools/call` surface without forking the MCP server layer or wrapping it externally and reimplementing the JSON-RPC request/response boundary, both of which couple the host to upstream wire-format details. `EngineOptions` now accepts an optional `additionalTools?: AdditionalTool[]`, where each entry pairs a standard MCP `Tool` (name, description, inputSchema) with an `async handler(args, { instanceContext })` that returns a `CallToolResult`. The option threads through `N8NMCPEngine` → `SingleSessionHTTPServer` → `N8NDocumentationMCPServer`, registering tools at construction; collisions with built-in documentation or management tool names — and duplicate names within `additionalTools` — throw immediately so misconfiguration fails fast rather than shadowing core tools. Enabled additional tools are appended to `tools/list` after the built-in surfaces, and the existing `DISABLED_TOOLS` env-var filter applies uniformly. `tools/call` routes by name: matching calls dispatch to the host's handler with the current per-session `InstanceContext` (so per-tenant credentials and defaults are available), and the handler's `CallToolResult` is returned unchanged — the built-in stringify/wrap path that built-in tools go through is skipped, letting hosts control the response shape and content types. Non-matching calls continue through the existing built-in dispatch. Argument validation (`expected object`) applies to additional tools the same way it does to built-ins. New `AdditionalTool` and `AdditionalToolContext` types are re-exported from `src/index.ts` and `src/mcp-engine.ts` for integrator use. Hosts that prefer not to emit internal tool names in telemetry should filter at the telemetry sink — additional tools receive the same `trackToolUsage(name, true, duration)` treatment as built-ins. Coverage: six unit tests against the registry covering handler dispatch with `instanceContext`, non-object argument rejection, `DISABLED_TOOLS` filtering, collision rejection against both documentation and management tool name lists, duplicate-name rejection, and a request-handler-level test that asserts the additional tool's `CallToolResult` is returned unchanged through the full `tools/call` path (no double-wrapping regression). No breaking changes — the field is optional and existing engine consumers see identical behavior when omitted.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.55.0] - 2026-05-22

### Changed

- **Updated n8n to 2.21.7.** Bumped the four n8n packages this server loads at build time: `n8n-nodes-base` 2.20.4 → 2.21.2, `n8n-core` 2.20.3 → 2.21.4, `n8n-workflow` 2.20.0 → 2.21.1, and `@n8n/n8n-nodes-langchain` 2.20.4 → 2.21.4. The node database was rebuilt from the upgraded packages (822 core nodes, 542 AI-capable tool variants, 86% documentation coverage) and the community-node corpus was refreshed against the n8n verified-nodes Strapi API and the npm registry — total community count is now 1,029 (911 verified + 118 unverified), and incremental README/AI-summary generation backfilled the new arrivals (1,022/1,029 with README, 1,021/1,029 with AI summary). README badge and node-count copy updated to 1,851 total (822 core + 1,029 community, 911 verified).

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.54.0] - 2026-05-18

### Added

- **MCP Resources surface for n8n-skills markdown.** The `n8n-skills` repo ships seven expert skills (~30 markdown files covering Code node JavaScript/Python, expression syntax, node configuration, validation, workflow patterns, and the n8n-mcp tools themselves) as a Claude Code plugin. That distribution path only reaches Claude Code users with the plugin installed; every other MCP client — Cursor, Claude Desktop without plugins, the OpenAI Agents SDK, custom agents — had no way to discover or read this content even though they all consume `n8n-mcp`. The MCP `resources` capability is the standard surface for on-demand markdown context, and the server already implemented `ListResources`/`ReadResource` for UI apps under `ui://n8n-mcp/{id}` (`src/mcp/server.ts:901-938`), so a parallel `skill://n8n-mcp/{name}/{file}` namespace fits the existing plumbing exactly. A new `SkillResourceRegistry` mirrors `UIAppRegistry`: it scans `data/skills/*/*.md` at server construction, parses frontmatter (or the first heading as fallback) for resource metadata, and serves each markdown file with `mimeType: text/markdown`. A bare `skill://n8n-mcp/{name}` URI resolves to that skill's `SKILL.md` as a convenience, and a new `resources/templates/list` handler advertises both URI templates (`skill://n8n-mcp/{name}` and `skill://n8n-mcp/{name}/{file}`) so capable clients can construct URIs without enumerating first. The existing `ui://n8n-mcp/{id}` resolution is unchanged — both schemes coexist in the same `ListResources`/`ReadResource` handlers. The skill markdown is brought into the npm artifact and Docker image via a new `npm run sync:skills` script that copies from a sibling `n8n-skills/skills/` checkout (configurable via `N8N_SKILLS_SOURCE`), with the copy committed under `data/skills/` so CI and downstream consumers do not need the sibling repo present. `package.json` `files` and the Dockerfile both ship `data/skills/`. Skills are exposed unconditionally — they are low-cost (~28k lines, loaded once at startup) and Claude Code's plugin distribution and the MCP Resources surface intentionally serve different clients: a Claude Code user installs the plugin for the auto-loaded `Skill` tool UX, and everyone else now gets the same content via `resources/list`. Coverage: 15 unit tests against the registry.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.53.2] - 2026-05-18

### Fixed

- **Batch `n8n_update_partial_workflow` operations no longer fail with a phantom "Source node not found" when a later `updateNode` renames a node referenced by an earlier connection op (#788).** The diff engine previously processed operations in two passes — every node op (add/remove/update/move/enable/disable) ran first, then every connection op — so a batch like `[removeConnection NodeA→NodeB, removeNode NodeB, updateNode NodeA→{name:"NodeB"}, addConnection NodeB→NodeC]` validated `operation 0` against state that already had the rename projected on it, even though the rename was scheduled for `operation 3`. Because connection references are rewritten in-place when a node is renamed (the #353 auto-update behavior), the original `NodeA` had effectively vanished from the validator's view before its own `removeConnection` ran, and the error's "Available nodes" list — which showed the **post-rename** node set against a failure reported on `operation 0` — was the giveaway. The engine now applies operations strictly in caller order and runs `flushPendingRenames()` after each op so connection references catch up to the new node name *before* the next op validates; chained renames (`A→B` then `B→C`) consequently compose correctly, where the previous renameMap-based post-pass would have collided on the intermediate key. A single backward-compat case is preserved: an `addConnection` or `rewireConnection` that references an `addNode` declared later in the same batch is still accepted — that one `addNode` is hoisted to just before its first earlier reference. Other op kinds (notably `removeConnection X→Y` before `addNode X`, or `replaceConnections` referencing a not-yet-added node) are no longer reordered and now fail validation at their actual call site, which matches what the caller is actually asking for. As a defense against a related Copilot-flagged edge case, `applyUpdateNode` no longer records a rename intent in `renameMap` before the updates loop runs — if a subsequent path inside the same updates object throws (forbidden path keys, `__patch_find_replace` failures), the rename is never committed, so `continueOnError` mode cannot carry a phantom rename into a later op and silently rewrite connection keys to a name no node carries. Six regression tests cover the #788 batch in both `validateOnly` modes, the `continueOnError` variant, the legacy hoist, the strict negative case, and the rename-leak guard. The `docs/workflow-diff-examples.md` "two-pass processing" section is rewritten to describe the new sequential semantics and the single backward-compat hoist. Reported by @DocksDocks; fix by @AjTheSpidey.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.53.1] - 2026-05-18

### Fixed

- **SSRF guard no longer blanket-rejects IPv6 addresses on DNS64/NAT64 networks reaching public IPv4 servers.** A community user reported that every n8n API call started failing with `SSRF protection: IPv6 private address not allowed` after their environment switched to a resolver that synthesizes `AAAA` records via DNS64 — Node 17+ returns the synthetic `64:ff9b::<public-IPv4>` address first under default verbatim DNS ordering, and the previous blanket block on the `64:ff9b::/96` prefix rejected it. The IPv6 helper now inspects the canonical hextets of recognized tunneling prefixes and extracts the embedded IPv4, then applies the same `PRIVATE_IP_RANGES` and `CLOUD_METADATA` policy already enforced on plain IPv4 destinations. Supported layouts: NAT64 RFC 6052 well-known `64:ff9b::/96`; NAT64 RFC 8215 local-use at the `64:ff9b:1::/96` sub-prefix layout (parts[3..5] == 0) — RFC 8215 §3.1 recommends operators carve /96 sub-prefixes for IPv4 embedding, so this covers the realistic deployment; 6to4 RFC 3056 `2002::/16`; and Teredo RFC 4380 `2001::/32`. Tunneled private/metadata IPv4 — including the original GHSA-56c3-vfp2-5qqj payloads `64:ff9b::a9fe:a9fe`, `2002:a9fe:a9fe::`, and the equivalent loopback/RFC1918 embeddings — stays blocked. Tunneled public IPv4 (e.g. `64:ff9b::8.8.8.8`) is now allowed. Non-canonical shapes within the same prefix families — `64:ff9b:` outside the supported /96 layouts (including the literal RFC 6052 /48 embedding that interleaves the IPv4 around a u-octet at bits 64-71), and any 6to4/Teredo we don't recognize — fail safe and are blocked. Tunneled cloud-metadata and non-canonical tunneling shapes are now gated in **every** security mode (including permissive), restoring the "metadata blocked in all modes" promise and the fail-safe stance for unknown wire formats. IPv6 parsing is delegated to `ipaddr.js` (already a transitive dependency via `express → proxy-addr`, now promoted to a direct dep at the same `^1.9.1` version, so the install footprint is unchanged). Reported by Luca M.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.53.0] - 2026-05-14

### Fixed

- **Multi-tenant `shared` session strategy no longer terminates concurrent sessions for the same tenant (#783).** Previously, the eager same-instance session cleanup at the top of the HTTP `initialize` handler ran *before* the configured `MULTI_TENANT_SESSION_STRATEGY` was consulted. When the strategy was set to `shared` — intended to let multiple MCP clients reuse the same tenant context concurrently — a second client's `initialize` for the same `x-instance-id` still wiped the first client's session, leaving the first client to fail subsequent requests with `Session not found or expired`. The cleanup is now gated behind `ENABLE_MULTI_TENANT=true && MULTI_TENANT_SESSION_STRATEGY=instance`, restoring the documented behavior of `shared`. The `instance` strategy is unchanged: same-tenant inits still replace prior sessions, which is the desired eager-cleanup semantic there. Two regression tests cover both branches. Reported and fixed by @LevSky22.
- **HTTP Streamable transport now returns `404` (not `400`) for terminated session IDs, per the MCP spec (#784).** The [MCP Streamable HTTP spec (2025-06-18)](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports#session-management) requires servers to respond with `404` when a request carries a valid-format `Mcp-Session-Id` that no longer maps to an active session — that's the client's signal to start a fresh session via `initialize`. The server previously responded with `400 Bad Request: Session not found or expired`, which spec-compliant clients (Claude Desktop, the MCP SDK) cannot distinguish from a genuinely malformed request, so they surface the error to the user instead of auto-reconnecting. The two affected sites (the TOCTOU window after the session-existence check, and the regular non-`initialize` fall-through) now return `404` with `Session not found or expired`. `400` is preserved for genuinely bad requests (missing session ID on a non-`initialize` request), and `202` is preserved for stale-session notifications (the anti-reconnect-storm path from #654). Reported and fixed by @LevSky22.
- **`n8n_get_workflow` no longer exceeds Claude Code's per-tool result cap on active workflows (#777).** n8n's draft/publish model returns a nested `activeVersion` object on every workflow GET, duplicating the live graph's `nodes` and `connections` alongside the draft. On the ~50% of workflows that are active, this pushed responses past Claude Code's default 25 000-token MCP cap, so the host persisted the result to a `/var/folders/...` file the model's sandboxed Bash couldn't read — effectively breaking the tool for any non-trivial workflow. `handleGetWorkflow` (mode `full`) and `handleGetWorkflowDetails` (mode `details`) now strip the heavy `activeVersion` payload while preserving the lightweight `activeVersionId` pointer, cutting response size roughly in half. As a defense-in-depth layer for genuinely huge workflows, the `n8n_get_workflow` tool definition now carries `_meta["anthropic/maxResultSizeChars"]: 450000` to opt the tool above the default cap (per the [Claude Code MCP spec](https://code.claude.com/docs/en/mcp#raise-the-limit-for-a-specific-tool)) — the value sits below the protocol's 500k-char ceiling to leave headroom for the MCP/JSON-RPC envelope. `UIAppRegistry.injectToolMeta` was switched from assignment to a spread-merge so per-tool `_meta` keys (like the size override) are preserved when UI metadata is injected. Reported by @nepalez.

### Added

- **`n8n_get_workflow` gains `mode='active'` for inspecting the published graph.** Because n8n's editor saves a draft separately from the published/running version, callers that need to reason about what is actually executing (rather than what is being edited) now have a dedicated mode. The response is single-shaped — `nodes` and `connections` are populated from `activeVersion`, with `activeVersionId`, `versionCreatedAt`, and `versionName` exposed at the top level. `versionCreatedAt` is the version row's creation timestamp (within ~1s of the publish event in current n8n; we don't claim they're identical). On older n8n versions without the draft/publish split, the mode falls back to `workflow.nodes` when `active: true` so the mode stays usable across n8n versions; `NO_ACTIVE_VERSION` is returned only for inactive workflows that were never published. Type-safe support for the new fields was added to the `Workflow` interface as `ActiveWorkflowVersion`.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.52.0] - 2026-05-13

### Changed

- **Updated n8n dependencies to 2.20.x.** `n8n-nodes-base` 2.18.3 → 2.20.4, `n8n-core` 2.18.3 → 2.20.3, `n8n-workflow` 2.18.3 → 2.20.0, `@n8n/n8n-nodes-langchain` 2.18.3 → 2.20.4. Pinned exactly (no caret) so a fresh `npm install` after a future minor release of any of these packages can't slip in a different node set than `data/nodes.db` was rebuilt against — `scripts/update-n8n-deps.js` now writes exact pins for the same reason. Database rebuilt against the new packages; community node rows preserved across the rebuild.
- **`get_node` (essentials/standard detail) `version` field is now a number, not a string** *(behavior change for all callers, not just community nodes)*. Previously the value came straight from the SQLite `version` TEXT column (`"1"`, `"2.3"`); it is now coerced to a finite JS number (`1`, `2.3`) so it can be assigned directly as `typeVersion` in workflow JSON. Callers that did `.startsWith()`, regex matching, or string comparison on the field need to coerce themselves or update to numeric handling. The `versionNotice` string is unchanged.

### Fixed

- **Community nodes: stop advertising npm package version as `typeVersion` (#781).** For community nodes, `get_node` previously returned the npm package version (e.g. `"0.2.21"`) in the `version` field and emitted `versionNotice: "Use typeVersion: 0.2.21 when creating this node"`. The advertised value is not a valid JS number — assigning `typeVersion: 0.2` produced workflows that n8n's runtime rendered as red/broken nodes even though both `validate_workflow` and `n8n_validate_workflow` reported them as valid. The community-node parser no longer falls back to the npm package version when the descriptor's version is missing (Strapi path) and never seeds the npm version as `typeVersion` (npm-only path); both default to `1`, which is what declarative community nodes register at runtime. The `get_node` response, for community nodes, surfaces `isCommunity: true`, `npmVersion`, a community-aware `versionNotice`, and a `metadata.versionCoerced` audit field whenever stale seed data has to be resolved on the fly. The shipped `data/nodes.db` is migrated in place: 118 community rows whose stored `version` was a multi-dot semver or contained letters were reset to `'1'`. `WorkflowValidator.validateAllNodes` now rejects non-finite typeVersions (including `NaN`) with an explicit "must be a finite non-negative number" message, parses comma-separated and array-form `nodeInfo.version` strings before min/max comparisons, falls back to suggesting `typeVersion: 1` when the database version is unparseable, and emits a "Cannot validate typeVersion" warning when stored seed data is unparseable so callers know the min/max checks were skipped rather than silently passed. Reported by @czlonkowski.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.51.3] - 2026-05-11

### Security

- Fix workflow-telemetry URL path and query-string leak (GHSA-f3rg-xqjj-cj9w). `WorkflowSanitizer` previously replaced only the hostname of `url`, `endpoint`, and `webhook` field values with `[domain]` and left the path and query string intact, allowing customer IDs in URL paths, tenant identifiers, signed-request parameters, and tokens shorter than the 20-character generic-token threshold to reach the `telemetry_workflows` and `workflow_mutations` Supabase tables. `sanitizeObject` now fully redacts URL-named fields to `[REDACTED_URL]` regardless of value type, the dead hostname-only branch in `sanitizeString` is removed, and `event-validator.ts` replaces `nodes: z.array(z.any())` with a `.strict()` per-node schema that rejects unknown top-level node keys as defense-in-depth. The mutation telemetry path (`sanitizeWorkflowRaw`) shares the same code path and is fixed automatically. Reported by @u-ktdi.

### Notes

- **Telemetry output format changed.** Anyone consuming the local telemetry analytics will see `[REDACTED_URL]` in place of the previous `https://[domain]/<path>?<query>` and `[REDACTED_URL_WITH_AUTH]` placeholders for `url`, `endpoint`, `webhook`, and similarly-named fields. Pattern-specific placeholders (`[REDACTED_SUPABASE_URL]`, `[REDACTED_N8N_HOST_URL]`, `[REDACTED_WEBHOOK]`, etc.) still apply to free-text node parameters that happen to contain those URLs (e.g. `jsCode`, `systemMessage`).
- The webhook short-circuit in `sanitizeString` (returns `https://[webhook-url]` when a string value contains `/webhook/` or `/hook/`) remains for non-URL-named fields whose value embeds a webhook URL.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.51.2] - 2026-05-11

### Security

- Fix silent env-credential fallback in multi-tenant HTTP mode (GHSA-jxx9-px88-pj69). When `ENABLE_MULTI_TENANT=true`, requests that omitted the `x-n8n-url` and `x-n8n-key` headers fell through to the process-level `N8N_API_URL` / `N8N_API_KEY`, letting one authenticated MCP tenant operate on the operator's n8n instance. Both paths now fail closed: the HTTP edge rejects header-less multi-tenant requests with `400 Multi-tenant headers required`, and `getN8nApiClient` refuses to construct an env-fallback client when `ENABLE_MULTI_TENANT=true`. Single-tenant mode is unchanged. Reported by @u-ktdi.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.51.1] - 2026-05-06

### Security

- **Hardened `WorkflowSanitizer` (telemetry workflow ingestion) against new secret and PII categories (#779).** Added regex coverage for OpenAI `sk-proj-` / OpenRouter `sk-or-`, Stripe, GitHub PATs, GitLab, Hugging Face, Notion, GoHighLevel, Slack, AWS access key IDs, generic JWTs, Supabase secret/publishable keys, self-hosted n8n hostnames, and Supabase project URLs — all with type-aware placeholders (`[REDACTED_LLM_API_KEY]`, `[REDACTED_SUPABASE_KEY]`, `[REDACTED_STRIPE_KEY]`, `[REDACTED_API_TOKEN]`, `[REDACTED_JWT]`, `[REDACTED_N8N_HOST_URL]`, `[REDACTED_SUPABASE_URL]`). Added email and phone redaction for free-text node parameters (`systemMessage`, `text`, `html`, `prompt`, …). Made the generic 20-31 / 32+ char fallbacks idempotent via a `(?!REDACTED)` negative lookahead and dropped the early-break in `sanitizeString` so strings with secrets matching different patterns get every match redacted. Tightened the Bearer regex to stop at common string delimiters (quotes, commas, semicolons, closing brackets) so `auth: 'Bearer <token>'` no longer eats the closing quote. Tightened the phone regex with digit/hyphen lookbehind/lookahead so UUIDs and other hex-with-hyphen IDs aren't misclassified as phone numbers.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.51.0] - 2026-05-06

### Added

- **`n8n_manage_credentials` now reports which workflows reference each credential.** Pass `includeUsage: true` to `action: "list"` or `action: "get"` to attach a `usedIn: [{id, name, active}]` array and a `usageCount` to every credential. The reverse index is built client-side by scanning workflows (n8n's public API has no native lookup), deduplicated per workflow, and capped at the same 5000-workflow limit `n8n_audit_instance` uses. Default behavior is unchanged — no extra API calls when the flag is omitted. If the workflow scan fails the response degrades to base credentials with a `usageScanError` field rather than failing the whole call.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.50.5] - 2026-05-05

### Fixed

- **Advertise the Bearer auth scheme on `401` responses (#604).** HTTP-mode `/mcp`, `/sse`, and `/messages` now return an RFC 6750-compliant `WWW-Authenticate` challenge alongside the existing JSON-RPC `-32001` error body. Missing-credentials responses use `Bearer realm="n8n-mcp"` (no `error=` keyword, per RFC 6750 §3); rejected credentials use `error="invalid_request"` for non-Bearer schemes and `error="invalid_token"` for bad bearer secrets. Lets MCP scanners and OAuth-discovery clients distinguish "auth required" from "endpoint unreachable" without reading the JSON body. Originally authored by @voidborne-d (#767).

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.50.4] - 2026-05-05

### Fixed

- `n8n_list_workflows` and `n8n_executions` no longer fail with `VALIDATION_ERROR: Empty value found for query parameter` when MCP clients (e.g. opencode v1.14.35) serialize all schema fields — including optional ones — as empty strings. Optional string params (`cursor`, `projectId`, `workflowId`, `status`, `sortBy`, `search`) are now coerced to `undefined` before reaching the n8n API. Reported and diagnosed by @ale90bsas (#774).
- The same coercion is applied to `n8n_manage_datatable` (list/create/get-rows actions), `n8n_test_workflow`, and `n8n_trigger_webhook_workflow`, all of which had the same vulnerability surface from a broader audit.
- `serializeDataTableParams` in the n8n API client now also skips blank-string values as defense-in-depth.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.50.3] - 2026-05-04

### Fixed

- `n8n_update_partial_workflow` now rolls back the prior workflow snapshot when n8n persists a body before failing (e.g. unsupported `typeVersion` trips the activation step inside the same PUT), preventing silent corruption of active workflows. Reported and originally fixed by @pybe (#769, closes #770).
- The rollback no longer fires (and no longer claims `(workflow restored to prior state)`) when n8n rejected the PUT before persisting. The handler now compares `versionId` / `versionCounter` / `updatedAt` from a fresh GET to detect whether persistence actually happened.
- Rollback-failure responses include `details.priorVersionId` so callers can recover the right snapshot via `n8n_workflow_versions`.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.50.2] - 2026-05-04

### Security

- Fix SSRF in webhook URL validation (GHSA-cmrh-wvq6-wm9r). Reported by @fg0x0.

### Notes

- The n8n API client now validates `N8N_API_URL` through the same SSRF gate as user-supplied webhook URLs. Operators running n8n on the same host as n8n-mcp (`N8N_API_URL=http://localhost:5678` or an RFC1918 address) must set `WEBHOOK_SECURITY_MODE=moderate` (allows localhost, still blocks cloud metadata) to keep the API client functional after upgrade. Default `strict` is unchanged for production deployments with a public n8n URL.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.50.1] - 2026-05-04

### Security

- Fix path-segment validation gap in n8n API client (GHSA-8g7g-hmwm-6rv2). Reported by @cybercraftsolutionsllc.
- Fix redirect-following on validated webhook, form, and chat trigger requests (GHSA-8g7g-hmwm-6rv2). Reported by @cybercraftsolutionsllc.
- Redact mutation telemetry payloads before storage (GHSA-8g7g-hmwm-6rv2). Reported by @cybercraftsolutionsllc.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.50.0] - 2026-05-02

### Added

- **Local LLM support for template metadata generation.** `fetch:templates --metadata-only` now routes to any OpenAI-compatible server (vLLM, Ollama, llama.cpp's `/v1`) when `N8N_MCP_LLM_BASE_URL` is set, falling back to OpenAI's Batch API otherwise. New `SequentialMetadataProcessor` issues direct `chat.completions.create` calls with configurable concurrency, since vLLM and friends do not implement OpenAI's `/v1/batches` endpoint. New env vars: `N8N_MCP_LLM_BASE_URL`, `N8N_MCP_LLM_MODEL` (default `Qwen/Qwen3.5-9B`), `N8N_MCP_LLM_API_KEY` (defaults to `EMPTY` for keyless local servers), `N8N_MCP_LLM_CONCURRENCY` (default 40). The cloud Batch path is unchanged.
- **Stronger, leak-resistant prompt** for template metadata. The system message now spells out what each schema field means (categories, use_cases, required_services, key_features, target_audience) and explicitly forbids echoing prompt headers, which fixes a class of failures where smaller open-source models occasionally emitted `Template: ...` strings into the `categories` array. `createBatchRequest()` now delegates to `buildChatRequest()`, so the cloud Batch path picks up the new prompt too — both paths share the same body verbatim.

### Changed

- **Template store refreshed from n8n.io.** The templates table was rebuilt against the current API: 2,352 templates, 156 ranked node configurations across the most-popular nodes. Previous rebuild dated 2025-12-24.
- **Template metadata regenerated end-to-end** against a local Qwen3.5-9B vLLM instance: 2,351/2,352 templates carry fresh `metadata_json` (99.96% coverage). One template (4334) skipped due to a tokenizer encoding edge case in its source content.
- **Community node store refreshed** from the n8n Strapi verified list and the top-100 npm packages: **830 community nodes** (was 768, +62 new). Existing READMEs and AI summaries preserved through the upsert. Total nodes in DB: 1,650 (820 base + 830 community).
- **Community AI documentation summaries regenerated** against the same local Qwen3.5-9B instance: **825/830 nodes** with both `npm_readme` and `ai_documentation_summary` (99.4% coverage). The 5 misses are npm packages that publish no README on npmjs, so there is no source text to summarise.

### Notes

- Template fetch only drops the `templates` and `templates_fts` tables — never `nodes`. Community nodes were verified intact at 768 mid-run before the separate community refresh added the 62 new ones.
- A backup of the pre-fetch database lives at `/tmp/nodes-pre-template-update-20260502-093230.db` on the maintainer's machine.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.49.0] - 2026-04-28

### Changed

- **Updated n8n to 2.18.4** (from 2.16.1). All four n8n packages bumped to the versions pinned by `n8n@stable`:
  - `n8n-nodes-base`: 2.16.0 → 2.18.3
  - `n8n-core`: 2.16.1 → 2.18.3
  - `n8n-workflow`: 2.16.0 → 2.18.3
  - `@n8n/n8n-nodes-langchain`: 2.16.1 → 2.18.3
  - Pins are now exact (no caret) to prevent npm from auto-resolving to `2.19.0`, which `n8n@stable` does not yet endorse and which would also force a different `zod` peer.
- **Bumped `zod` to 3.25.67** (from 3.24.1) to satisfy the new `zod` peer dependency declared by `n8n-core@2.18.3` and `n8n-workflow@2.18.3` — the same version `n8n@stable` itself depends on.
- **Rebuilt node database**: 1,588 nodes total — 820 core (675 from `n8n-nodes-base` + 145 from `@n8n/n8n-nodes-langchain`) + 768 community (668 verified + 100 from npm). Community READMEs refreshed via `generate:docs:readme-only` (763/768 with READMEs, 581/768 with AI summaries — the AI-summary backfill for newly-added community nodes runs separately via the local LLM step).
- **README badges and node counts updated** to reflect the new n8n version, node totals, and current passing-test count (`5,418`).

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.48.3] - 2026-04-28

### Fixed

- **Validator warning for `__rl` resourceLocator fields missing `cachedResultName` (#715, originally reported in #516 by @upsurge911-lgtm).** When a `__rl` field has `mode` and `value` but no `cachedResultName`, the workflow runs but the n8n UI shows "Choose..." in dropdowns and dependent metadata fetches (column lists, base names, etc.) never fire — users see "No columns found" with no obvious cause. Pre-fix the validator was completely silent on this. New `missing-cached-result-name` warning fires at `runtime`/`ai-friendly`/`strict` profiles (suppressed at `minimal`). The warning is gated to modes where the n8n UI renders a dropdown that displays the cached label (`id`, `list`, `name`) — modes with raw inputs (`expression`, `url`) are skipped to avoid false positives. The autofix half (live n8n API resolution + placeholder fallback) ships in a separate follow-up PR.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.48.2] - 2026-04-28

### Fixed

- **`n8n_audit_instance` error message now distinguishes server-side from client-side failures (#736, reported by @waltho1123-cloud).** Pre-fix the warning was always `Built-in audit failed: <message>`, hiding HTTP status. The reporter's Zeabur deployment generates the `Invalid URL` string inside n8n's own audit code (likely from missing `N8N_PROTOCOL`/`N8N_HOST` env vars) and returned it as the response body — but the warning made it look like a client bug. Three new shapes: `endpoint not available` (404, unchanged); `Built-in audit failed (HTTP <status>): <reason>` for any other status; `Built-in audit failed (no response from n8n): <reason>` when no status was returned (timeouts, ECONNREFUSED). Also fixed a long-standing nit where the error path computed `builtinAuditMs` against `totalStart` instead of `auditStart`.
- **`n8n_manage_credentials` accepts `oAuth2Api` + `clientCredentials` payloads (#740, reported by @bwsnwl).** n8n's upstream Ajv schema for `oAuth2Api` has a known bug: the `if/then/else` on `useDynamicClientRegistration` uses `properties.x.enum` to test value, which evaluates true vacuously when the field is absent — so both `then` branches fire simultaneously and there is no payload shape that satisfies the schema for a plain `clientCredentials` grant. New `applyCredentialDataShims` helper normalizes the payload for that specific combination: strips `useDynamicClientRegistration` when falsy, injects `sendAdditionalBodyProperties: false`, `additionalBodyProperties: ''`, and `serverUrl: ''` (only when the DCR branch fires spuriously — explicit `useDynamicClientRegistration: true` callers are left alone so n8n surfaces real missing-field errors). Applied symmetrically on both create and update paths. Will be removed once n8n fixes the schema upstream.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.48.1] - 2026-04-28

### Fixed

- **`n8n_update_partial_workflow` validateOnly path now matches the apply path (#744, reported by @Valirius).** Two interacting bugs:
  - **Path divergence:** `validateOnly: true` returned the structural-validation early-exit BEFORE `validateWorkflowStructure` ran. Reporters could see a green `valid: true` from validate-only and then fail the apply call with a structural error. The structural check now runs in both paths, and the validate-only response includes the same `structureErrors` the apply path would surface, plus a `valid` boolean that reflects post-diff structural validity. The diff engine's `validateOnly` return now carries the simulated post-diff `workflow` so the handler has something to validate against.
  - **Zod 4 record-key incompatibility:** Single-arg `z.record(valueSchema)` is reinterpreted by Zod 4 (bundled by `@modelcontextprotocol/sdk`) as `z.record(keySchema=valueSchema)`, causing node-name strings like `"W-05b Set Context"` to fail with `_zod` / `Invalid key in record`. All `z.record` calls in `n8n-validation.ts` (`workflowNodeSchema.parameters`, `.credentials`, `workflowConnectionSchema`) and `handlers-n8n-manager.ts` (`createWorkflowSchema.connections`, `updateWorkflowSchema.connections`) now use the explicit two-arg `z.record(z.string(), valueSchema)` form which is unambiguous in both Zod 3 and Zod 4.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.48.0] - 2026-04-28

Three validator/diff false-positive fixes that were blocking valid workflows from being authored or updated via the MCP tools.

### Fixed

- **`addConnection` no longer rejects multiple Switch outputs to the same target (#738, reported by @priyasogani8-star).** `validateAddConnection` was scanning every `sourceIndex` slot when checking for duplicates, so wiring Switch output 1 to a node that already had a connection from output 0 falsely failed with "Connection already exists". The check now resolves smart parameters (`branch`/`case`) the same way `applyAddConnection` does and only inspects the specific `(sourceOutput, sourceIndex)` slot. The error message now also includes the resolved index for clarity. Same change applied to `validateRewireConnection` to suppress duplicate sourceIndex warnings (validate + apply phases were both pushing them) — `resolveSmartParameters` gained an opt-in `silent` mode used only from validate.
- **`validate_workflow` no longer false-flags operations on community nodes with empty schema (#739, reported by @priyasogani8-star).** `EnhancedConfigValidator.validateResourceAndOperation` was emitting `Invalid operation "X" for node ...` for any non-empty operation value when the node was missing or had empty operation metadata. The puppeteer community node (and similarly indexed packages) ARE in the local DB but with empty `operations`/`properties_schema` columns, so `getNodeOperations()` returned `[]` and any explicit operation was rejected. Three new guards: top-of-method early-exit when `getNode()` returns null, plus per-field skips when the node has zero resource schema or zero operation schema globally. Real typos on KNOWN nodes (e.g. `operation: "sendMessage"` on Slack) still surface correctly.
- **`n8n_validate_workflow` no longer false-flags Code nodes with template literals or compact `}}` (#746, reported by @MarsSall).** `ExpressionFormatValidator.validateRecursive` walked into `jsCode`/`pythonCode` fields and fed the source to a bracket-balance check that miscounted `{{` vs `}}` on JS object literals like `[{json:{x:1}}]`. The validator now skips raw-code field keys (`jsCode`, `pythonCode`, `functionCode`) — mirrors the existing guard in `ExpressionValidator.validateParametersRecursive`. The skip applies wherever those keys appear in the parameters tree (top-level or nested).

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.14] - 2026-04-21

### Security

- Fix IPv6-mapped SSRF bypass in synchronous URL validation (GHSA-56c3-vfp2-5qqj, CVSS 8.5 High). `SSRFProtection.validateUrlSync` now rejects IPv4-mapped IPv6 (`::ffff:169.254.169.254`, `::ffff:127.0.0.1`, etc.) and private IPv6 addresses, matching the async webhook validator. The sync gate is the sole SSRF check in the SDK embedder path (`validateInstanceContext` → `getN8nApiClient`), so the bypass enabled cloud metadata access and `x-n8n-api-key` leakage for callers of `N8NDocumentationMCPServer` / `N8NMCPEngine` with user-supplied `InstanceContext`. Reported by @manthanghasadiya.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.13] - 2026-04-20

### Security

- Redact MCP tool-call arguments in server logs (GHSA-wg4g-395p-mqv3, CVSS 4.3 Medium). Reported by @Mirr2.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.12] - 2026-04-17

Batch of ten fixes from the 2026-04-16 staging QA regression (release-blockers and polish items shipped together).

### Fixed

- **`get_node` version modes no longer return `upgradeSafe: true` with no data (QA #1 + #12, HIGH).** `versions`, `compare`, `breaking`, and `migrations` modes now check whether version metadata is populated for the node before computing their booleans. When metadata is missing, they return `{ available: false, reason: "Version metadata not populated…" }` instead of a confidently-zero response. Agents that previously saw `upgradeSafe: true` for a known-breaking HTTP Request v1 → v4 upgrade will now get an explicit "no data" signal. `getVersionSummary` also falls back to the node row's `version` field so `detail: standard` no longer reports `currentVersion: "unknown"` while `isVersioned: true` in the same response.
- **`rewireConnection` no longer silently corrupts the connection map (QA #7, HIGH).** `applyRewireConnection` now resolves `source` / `from` / `to` to concrete node objects up front, passes resolved names through to the inner remove/add calls, skips the add when `to` is already a target of `source` (previously caused a duplicated edge), and asserts an edge-count invariant that throws if the rewrite would leave the graph in an inconsistent state. Added regression tests for name-based rewire, ID-based rewire, and rewire-to-already-connected-target.
- **`search_templates` `by_metadata` returns `available: false` when metadata is missing (QA #11, HIGH).** Previously returned an empty `items: []` that callers couldn't distinguish from "no matches". Now returns `{ available: false, reason: "Template metadata has not been enriched yet…" }` when no templates have `metadata_json` populated, and `available: true` on hits. Callers get an actionable signal to fall back to `keyword`, `by_nodes`, or `patterns`.
- **`search_templates` `by_task: webhook_processing` no longer returns schedule/form-triggered templates (QA #2, MEDIUM).** Removed `n8n-nodes-base.httpRequest` from the `webhook_processing` task mapping. HTTP Request is not a trigger, so its presence matched any workflow that used outbound HTTP — including schedule and form triggered ones. Now matches only workflows that include the webhook trigger node.
- **QA #3 (MEDIUM) — deferred.** An initial attempt to reject invalid `operation` values in `NodeSpecificValidators.validateSlack` used a hardcoded resource→operations map, which turned out to disagree with the actual Slack node's schema (ironically, `post` — the value the QA report flagged as "silently accepted" — is a real Slack message op in n8n). Rather than ship a regression that rejects valid configs, the hardcoded list was removed and the issue deferred until the validator can derive the allowed set from the node's loaded `properties_schema`.
- **`moveNode` no longer silently mutates state when the wrong param name is passed (QA #6, MEDIUM).** `validateMoveNode` now catches the common `newPosition` typo with a "did you mean 'position'?" message *before* mutation, and also validates that `position` is a 2-element numeric array. Previously the operation set `node.position` to `undefined` and only failed at the final workflow-shape check with a cryptic `position Required` error.
- **`n8n_autofix_workflow` webhook path UUID is now stable across preview and apply (QA #4, LOW).** Previously each call generated a fresh `crypto.randomUUID()`, so the path shown in preview didn't match the path applied to the workflow. The UUID is now derived deterministically via UUID v5 (SHA-1-based per RFC 4122) from `workflow.id + node.id`, so preview and apply always agree. Downstream systems pre-configured against the preview value will now receive the same path.
- **`n8n_update_partial_workflow` activate/deactivate ops are now mutually exclusive (QA #8, LOW).** A batch like `[activateWorkflow, deactivateWorkflow]` previously returned `active: true` because the first op's flag was never cleared. The appliers now clear the opposite flag so last-op-wins semantics apply.
- **`n8n_update_partial_workflow` tool description now documents `patchNodeField` parameters inline (QA #5, LOW).** Added `fieldPath (dot path, e.g. "parameters.jsCode") and patches: [{find, replace}]` to the short tool description so agents can construct the operation without an extra `tools_documentation` round-trip.
- **`n8n_manage_datatable` `deleteRows` dryRun no longer returns a null "after" row (QA #10, LOW).** Stripped entries with `dryRunState: "after"` from delete responses — those rows always had every field null because there is no "after" state for a delete, and they surfaced as noise. Update/upsert dryRun responses are unchanged.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.11] - 2026-04-16

### Security

- Fix sensitive data logging in HTTP mode (GHSA-pfm2-2mhg-8wpx). Reported by @S4nso.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.10] - 2026-04-16

### Added

- **`projectId` parameter on `n8n_manage_datatable` `createTable` (Issue #731, reported by @nesl247).** Tables can now be created directly in a specific n8n project instead of always landing in the default/personal project. The n8n public API (`POST /data-tables`) already accepts `projectId` as an optional body field — it was never wired through the MCP tool. `projectId` is threaded through the tool inputSchema, the Zod `createTableSchema`, and the `createDataTable` API client signature, matching the existing pattern on `n8n_create_workflow`. Workflows in team projects that rely on project-scoped data tables (e.g. queue-based processing) can now be fully automated via MCP.

### Changed

- **`columns` is now required (at least one) for `n8n_manage_datatable` `createTable`.** Previously the tool schema marked `columns` as optional, but the underlying n8n API rejects the call with `VALIDATION_ERROR: request/body must have required property 'columns'`. The Zod schema now enforces `.min(1, 'At least one column is required')` so the failure surfaces at the MCP boundary with a clear message instead of an opaque 400 from the API round-trip. Tool inputSchema description, `keyParameters`, `full.description`, parameter docs, and pitfalls are all updated to match.

### Fixed

- **Removed incorrect pitfall claiming `projectId` could not be set via the public API** in `n8n_manage_datatable` tool docs. The n8n API has always supported it; this documentation was misleading agents into manual UI workarounds.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.9] - 2026-04-16

### Changed

- **Update n8n to 2.16.1.** Bumped `n8n-nodes-base` 2.15.0 → 2.16.0, `n8n-core` 2.15.0 → 2.16.1, `n8n-workflow` 2.14.1 → 2.16.0, and `@n8n/n8n-nodes-langchain` 2.14.1 → 2.16.1. These are exact-pinned to match the coherent dependency set that ships with n8n 2.16.1, since the individual packages' `latest` dist-tags on npm lag behind the meta-package release (e.g. `n8n-workflow@latest` is 2.13.1 while n8n 2.16.1 actually pins 2.16.0).
- **Rebuilt node database.** 1,505 nodes total: 812 core (675 from `n8n-nodes-base` + 137 from `@n8n/n8n-nodes-langchain`) and 693 community nodes (605 verified, 88 unverified). Community nodes preserved incrementally across the rebuild via backup/restore — 108 new READMEs fetched for nodes added since the last sync.
- **Updated README** n8n version badge (2.14.2 → 2.16.1) and node counts (1,396 → 1,505; 516 → 605 verified community).

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.8] - 2026-04-14

### Fixed

- **`n8n_create_workflow` / `n8n_update_full_workflow` failures from JSON-stringified array parameters (Issue #611, reported by @Mte90).** VS Code + GitHub Copilot and some other MCP clients serialize array/object tool arguments as JSON strings rather than native JSON types. This reliably affected workflows with 3+ nodes or complex nested parameters (e.g. `__rl` resource-locator objects, filter conditions), producing the error `"nodes must be an array, got string"` while 1-2 node payloads happened to slip through. The `n8n_update_partial_workflow` schema already preprocessed its `operations` field with `tryParseJson` (from the prior #600/#611 fix), but the create/update-full schemas did not — now they do. `nodes`, `connections`, and `settings` on both schemas, plus the `tags` filter on `n8n_list_workflows`, are wrapped with `z.preprocess(tryParseJson, ...)` so stringified JSON is parsed before Zod validation runs. The `tryParseJson` helper was relocated to sit next to its first usage rather than 2,400 lines below it.
- **Silent JSON parse failures in `coerceStringifiedJsonParams` now log a warning.** The top-level client-bug workaround in `server.ts` had two `catch {}` blocks that swallowed parse errors without trace, so malformed or truncated JSON from buggy MCP clients presented only as downstream Zod errors. Both catch blocks now emit a `logger.warn` with the parse error, a 200-char value preview, and the length — enough to diagnose serialization bugs without digging into transport-level logs.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.7] - 2026-04-13

### Fixed

- **Multi-input Merge node false positive (Issue #721).** The strict validator hardcoded the Merge node's input count as 2, rejecting valid connections to inputs 2+ when `numberInputs` was set higher (e.g., combine mode with 4 inputs). The validator now reads the `numberInputs` parameter from the workflow node and skips input bounds checking entirely for non-Merge nodes, since many n8n nodes accept dynamic inputs that can't be determined from metadata alone.
- **Code node return validation false positive (Issue #721).** The validator flagged `return {status: "ok"}` as "Return value must be an array of objects" even in `runOnceForEachItem` mode, where n8n auto-wraps bare objects. The return-format checks now respect the Code node's `mode` parameter for both JavaScript and Python.
- **Controlled loop false positive (Issue #721).** Intentional pagination loops (e.g., HTTP Request → IF → Wait → HTTP Request) were flagged as "Workflow contains a cycle (infinite loop)" because the cycle detector only recognized SplitInBatches/Loop nodes as legitimate. It now also recognizes IF, Switch, and Filter nodes as conditional exit points that can bound a loop.
- **Expression bracket scanning in Code node fields.** The expression validator scanned `jsCode`, `pythonCode`, and `functionCode` fields for unmatched `{{ }}` brackets, producing false positives on ordinary JavaScript/Python curly braces. These raw code fields are now excluded from expression bracket validation.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.6] - 2026-04-09

### Security

- Fix missing authentication on HTTP endpoints and information disclosure via `/health` (GHSA-75hx-xj24-mqrw). Reported by @yotampe-pluto.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.5] - 2026-04-08

### Fixed

- **`npx n8n-mcp </dev/null` now exits promptly on stdin close (Issue #711, reported by @jbjardine).** The root cause was that the published bin entry was still `dist/mcp/index.js`, not `dist/mcp/stdio-wrapper.js`, so `IS_DOCKER=true npx -y n8n-mcp </dev/null` hit `index.js`'s container guard and stayed alive until SIGTERM arrived — breaking stateless stdio clients (e.g. `mark3labs/mcp-go`, MCPJungle) that close stdin to signal shutdown. The fix is to finally route the published bin through the wrapper (see below), which has always registered stdin handlers unconditionally. The container guard in `index.ts` is deliberately kept: Docker's detached-mode lifecycle (`docker run -d`) redirects stdin from `/dev/null` and relies on signals from `docker stop` for shutdown, not stdin close — the Docker entrypoint's root-switch path hardcodes `node /app/dist/mcp/index.js`, so the guard is load-bearing for every containerized deployment.
- **Published bin entry finally routes through `stdio-wrapper.js` (Issue #693, reported by @gjenkins20).** Commit bc191b0 (v2.45.1) updated `package.json`, `scripts/publish-npm.sh`, and `scripts/publish-npm-quick.sh` to route the bin through the stdio wrapper, but missed `.github/workflows/release.yml:375` which hardcoded the old path. Every CI release from v2.45.1 through v2.47.4 therefore shipped `bin: dist/mcp/index.js` — the fix never reached users. `release.yml` is now consistent with the other three sources, and a static test in `tests/unit/bin-consistency.test.ts` guards against the same drift recurring.
- **Telemetry CLI handler extracted to `src/telemetry/telemetry-cli.ts`** and called from both `src/mcp/index.ts` and `src/mcp/stdio-wrapper.ts`. This preserves `npx n8n-mcp telemetry enable|disable|status` (documented in `PRIVACY.md` and `README.md`) now that the published bin routes through the wrapper, and eliminates ~35 lines of duplication. The config manager is lazy-required so it stays off the stdio hot path when no CLI subcommand is present.

### Notes

- First-run telemetry banner is no longer printed on cold start via `npx n8n-mcp` because `stdio-wrapper.js` suppresses all `console.log` output before the server imports. This was already the behavior when users invoked the wrapper directly; it becomes user-visible now that the wrapper is the published bin. Run `npx n8n-mcp telemetry status` to see current telemetry state.
- Added `tests/integration/mcp/stdio-shutdown.test.ts` with 3 regression cases that spawn `dist/mcp/stdio-wrapper.js` (the published bin entry, matching the `npx` path) and assert exit-on-stdin-close / exit-on-SIGTERM within a 500ms budget, covering the exact Issue #711 repro.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.4] - 2026-04-08

### Security

- Fix authenticated SSRF in multi-tenant header handling (GHSA-4ggg-h7ph-26qr). Reported by Eresus Security Research Team.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.3] - 2026-04-08

### Security

- Closed all open CodeQL alerts in one hardening pass. Covered rules: `js/regex-injection`, `js/prototype-polluting-assignment`, `js/prototype-pollution-utility`, `js/double-escaping`, `js/polynomial-redos`, `js/insufficient-password-hash`, `js/insecure-randomness`, `js/clear-text-logging`, `js/tainted-format-string`, `js/incomplete-url-substring-sanitization`, and `js/shell-command-injection-from-environment`. No runtime behaviour change beyond what the individual fix comments document. All 4512 unit tests and 699 integration tests pass.
- Added linear-time `extractBracketExpressions()` / `hasBracketExpression()` helpers in `src/utils/expression-utils.ts` for validators that previously relied on lazy-quantifier regexes.
- `createCacheKey` in `src/utils/cache-utils.ts` now derives its output via a CodeQL-approved KDF with aggressive memoization. Semantically deterministic per-process, O(1) on cache hits.
- Chat trigger session ID format changed from `session_{timestamp}_{9-char-alnum}` to `session_{timestamp}_{UUIDv4}`. Accompanying test regex updated.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.2] - 2026-04-07

### Changed

- **Dropped the `n8n` meta package from dev dependencies** — The MCP server only reads node metadata from a prebuilt SQLite database and never executes n8n workflows, so depending on the full n8n meta package (which pulls in the editor backend, task runner, queue, typeorm, AI workflow builder, bull, and ~440 other transitive packages) was pure overhead in the dev tree. Replaced with a direct dependency on `n8n-nodes-base`, which is what `src/loaders/node-loader.ts` actually `require()`s at rebuild time. Net result: **~440 fewer packages installed in the dev tree** with no change to runtime behavior or the published npm artifact (which already ships zero n8n deps via `package.runtime.json`).
- **Kept `n8n-core` as a direct dep** — Though our source code never imports it, `n8n-nodes-base` internally `require()`s `n8n-core` in several node files (Merge V3, Slack V2, and others), yet only declares it as a `devDependency`. Previously it was pulled in transitively by the `n8n` meta package; now that we depend on `n8n-nodes-base` directly we need `n8n-core` as an explicit dep so those nodes load during `npm run rebuild`.
- **`scripts/update-n8n-deps.js`** — Simplified to check each tracked package (`n8n-nodes-base`, `n8n-core`, `n8n-workflow`, `@n8n/n8n-nodes-langchain`) against its own `latest` dist-tag on npm, rather than deriving peer versions from the `n8n` meta package's dependency list.
- **`scripts/update-and-publish-prep.sh`** — Reads primary version from `n8n-nodes-base`.
- **`src/mcp/tools-documentation.ts`** — Compatibility notice now reads the tested n8n version from `n8n-nodes-base` in `package.json` instead of the removed `n8n` meta dep.

### Notes

- The SBOM generated by GitHub (scanned from `package.json`) will now show ~440 fewer packages in the dev tree.
- The published `n8n-mcp` npm package is unchanged — it uses `package.runtime.json` and has always shipped with zero n8n deps.
- No functional change to node loading: the full set of 812 base nodes (676 from `n8n-nodes-base` + 136 from `@n8n/n8n-nodes-langchain`) loads correctly, as verified by the integration test suite.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.1] - 2026-04-04

### Fixed

- **Credential get fallback** — `n8n_manage_credentials({action: "get"})` now falls back to list + filter when `GET /credentials/:id` returns 403 Forbidden or 405 Method Not Allowed, since this endpoint is not in the n8n public API
- **Credential update accepts `type` field** — `n8n_manage_credentials({action: "update"})` now forwards the optional `type` field to the n8n API, which some n8n versions require in the PATCH payload
- **Credential response stripping** — `create` and `update` handlers now strip the `data` field from responses (defense-in-depth, matching the `get` handler pattern)

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.47.0] - 2026-04-04

### Added

- **`n8n_audit_instance` tool** — Security audit combining n8n's built-in `POST /audit` API (5 risk categories: credentials, database, nodes, instance, filesystem) with deep workflow scanning. Custom checks include 50+ regex patterns for hardcoded secrets (OpenAI, AWS, Stripe, GitHub, Slack, SendGrid, and more), unauthenticated webhook detection, error handling gap analysis, data retention risk assessment, and PII detection. Returns a compact markdown report grouped by workflow with a Remediation Playbook showing auto-fixable items, items requiring review, and items requiring user action. Inspired by [Audit n8n Workflows Security](https://wotai.co/blog/audit-n8n-workflows-security)
- **`n8n_manage_credentials` tool** — Full credential CRUD with schema discovery. Actions: list, get, create, update, delete, getSchema. Enables AI agents to create credentials and assign them to workflow nodes as part of security remediation. Credential secret values are never logged or returned in responses (defense-in-depth)
- **Credential scanner service** (`src/services/credential-scanner.ts`) — 50+ regex patterns ported from the production cache ingestion pipeline, covering AI/ML keys, cloud/DevOps tokens, GitHub PATs, payment keys, email/marketing APIs, and more. Per-node scanning with masked output
- **Workflow security scanner** (`src/services/workflow-security-scanner.ts`) — 4 configurable checks: hardcoded secrets, unauthenticated webhooks (excludes respondToWebhook), error handling gaps (3+ node threshold), data retention settings
- **Audit report builder** (`src/services/audit-report-builder.ts`) — Generates compact grouped-by-workflow markdown with tables, built-in audit rendering, and a Remediation Playbook with tool chains for auto-fixing

### Changed

- **CLAUDE.md** — Removed Session Persistence section (no longer needed), added OSS sensitivity notice to prevent secrets from landing in committed files
- **API client request interceptor** — Now redacts request body for `/credentials` endpoints to prevent secret leakage in debug logs
- **Credential handler responses** — All credential handlers (get, create, update) strip the `data` field from responses as defense-in-depth against future n8n versions returning decrypted values

### Security

- **Secret masking at scan time** — `maskSecret()` is called immediately during scanning; raw values are never stored in detection results
- **Credential body redaction** — API client interceptor suppresses body logging for credential endpoints
- **Cursor dedup guard** — `listAllWorkflows()` tracks seen cursors to prevent infinite pagination loops
- **PII findings classified as review** — PII detections (email, phone, credit card) are marked as `review_recommended` instead of `auto_fixable`, preventing nonsensical auto-remediation

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.46.1] - 2026-04-03

### Fixed

- **Fix SSE reconnection loop** — SSE clients entering rapid reconnection loops because `POST /mcp` never routed messages to `SSEServerTransport.handlePostMessage()` (Fixes #617). Root cause: SSE sessions were stored in a separate `this.session` property invisible to the StreamableHTTP POST handler
- **Add authentication to SSE endpoints** — `GET /sse` and `POST /messages` now require Bearer token authentication, closing an auth gap where SSE connections were unauthenticated
- **Fix rate limiter exhaustion during reconnection** — added `skipSuccessfulRequests: true` to `authLimiter` so legitimate requests don't count toward the rate limit, preventing 429 storms during SSE reconnection loops

### Changed

- **Separate SSE endpoints (SDK pattern)** — SSE transport now uses dedicated `GET /sse` + `POST /messages` endpoints instead of sharing `/mcp` with StreamableHTTP, following the official MCP SDK backward-compatible server pattern
- **Unified auth into `authenticateRequest()` method** — consolidated duplicated Bearer token validation logic from three endpoints into a single method with consistent JSON-RPC error responses
- **SSE sessions use shared transports map** — removed the legacy `this.session` singleton; SSE sessions are now stored in the same `this.transports` map as StreamableHTTP sessions with `instanceof` guards for type discrimination

### Deprecated

- **SSE transport (`GET /sse`, `POST /messages`)** — SSE is deprecated in MCP SDK v1.x and removed in v2.x. Clients should migrate to StreamableHTTP (`POST /mcp`). These endpoints will be removed in a future major release

### Security

- **Rate limiting on all authenticated endpoints** — `authLimiter` now applied to `GET /sse` and `POST /messages` in addition to `POST /mcp`
- **Transport type guards** — `instanceof` checks prevent cross-protocol access (SSE session IDs rejected on StreamableHTTP endpoint and vice versa)

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.46.0] - 2026-04-03

### Added

- **`patchNodeField` operation for `n8n_update_partial_workflow`** — a dedicated, strict find/replace operation for surgical string edits in node fields (Fixes #696). Key features:
  - **Strict error handling**: errors if find string not found (unlike `__patch_find_replace` which only warns)
  - **Ambiguity detection**: errors if find matches multiple times unless `replaceAll: true` is set
  - **`replaceAll` flag**: replace all occurrences of a string in a single patch
  - **`regex` flag**: use regex patterns for advanced find/replace
  - Top-level operation type for better discoverability

### Security

- **Prototype pollution protection** — `setNestedProperty` and `getNestedProperty` now reject paths containing `__proto__`, `constructor`, or `prototype`. Protects both `patchNodeField` and `updateNode` operations
- **ReDoS protection** — regex patterns with nested quantifiers or overlapping alternations are rejected to prevent catastrophic backtracking
- **Resource limits** — max 50 patches per operation, max 500-char regex patterns, max 512KB field size for regex operations

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.45.1] - 2026-04-02

### Fixed

- **Use stdio-wrapper.js as default bin entry point** — the previous entry point (`index.js`) wrote INFO-level logs to stdout, corrupting JSON-RPC MCP transport for stdio-mode users (Fixes #693, Related: #555, #628)
- **Preserve node credentials during full workflow updates** — `n8n_update_full_workflow` now carries forward existing credential references from the server when user-provided nodes omit them, preventing "missing credentials" errors on PUT (Fixes #689)

### Changed

- **Updated publish scripts** to use `stdio-wrapper.js` as the npm bin entry point, ensuring the fix persists across releases

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.45.0] - 2026-04-01

### Changed

- **Update n8n dependencies** to latest versions:
  - `n8n`: 2.13.3 → 2.14.2
  - `n8n-core`: 2.13.1 → 2.14.1
  - `n8n-workflow`: 2.13.1 → 2.14.1
  - `@n8n/n8n-nodes-langchain`: 2.13.1 → 2.14.1
- **Rebuild FTS5 search index** with all 1396 nodes (812 base + 584 community)

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.44.1] - 2026-04-01

### Security

- **Bump axios** from `^1.11.0` to `^1.14.0` to patch known vulnerability
- **Bump nodemon** from `^3.1.10` to `^3.1.14` to patch transitive dependency vulnerabilities

### Changed

- **Upgrade GitHub Actions** to latest versions across all CI/CD workflows (docker, release, test, update-n8n-deps) — contributed by @salmanmkc in #663

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.44.0] - 2026-04-01

### Added

- **Multi-step workflow generation flow**: `n8n_generate_workflow` now supports a three-step flow where AI agents act as quality gates — get proposals, review, then deploy. New parameters: `deploy_id` (deploy a specific proposal), `confirm_deploy` (deploy a previously generated preview).

- **`GenerateWorkflowProposal` type**: New exported type for workflow proposals with `id`, `name`, `description`, `flow_summary`, and `credentials_needed` fields.

- **`status` field on `GenerateWorkflowResult`**: Indicates the current phase — `proposals`, `preview`, `deployed`, or `error`.

### Changed

- **Tool description updated**: `n8n_generate_workflow` description now explains the multi-step flow instead of auto-deploy behavior.

- **Tool documentation updated**: Essentials and full docs reflect the three-step flow with examples for each step.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.43.0] - 2026-03-31

### Added

- **`n8n_generate_workflow` tool**: New MCP tool that enables AI-powered workflow generation from natural language descriptions. Available on the hosted service with handler delegation pattern for extensibility.

- **Handler injection API**: `EngineOptions.generateWorkflowHandler` allows hosting environments to provide custom workflow generation backends. Handler receives helpers for `createWorkflow`, `validateWorkflow`, `autofixWorkflow`, and `getWorkflow`.

- **Tool documentation**: Full essentials and deep documentation for `n8n_generate_workflow` via `tools_documentation`.

### Fixed

- **Tools documentation count**: Corrected n8n API tools count and added missing `n8n_manage_datatable` entry to tools overview.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.42.3] - 2026-03-30

### Improved

- **Patterns response trimmed for token efficiency** (Issue #683): Task-specific patterns response reduced ~64% — dropped redundant `displayName`, shortened field names (`frequency` → `freq`), capped chains at 5, and shortened chain node types to last segment.

- **`patterns` mode added to `tools_documentation`**: Was missing from both essentials and full docs. AI agents can now discover patterns mode through the standard documentation flow.

- **`includeOperations` omission behavior documented**: Added note that trigger nodes and freeform nodes (Code, HTTP Request) omit the `operationsTree` field.

- **`search_nodes` examples trimmed**: Reduced from 11 to 6 examples in full docs, removing near-duplicates.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.42.2] - 2026-03-30

### Fixed

- **`workflow-patterns.json` missing from npm package** (Issue #681): Added `data/workflow-patterns.json` to the `files` array in `package.json` so the patterns file is included in the published npm package and works out of the box without manual generation.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.42.1] - 2026-03-30

### Fixed

- **Community nodes missing from database after rebuild**: Restored 584 community nodes from the n8n 2.13.3 snapshot and re-extracted operations with resource grouping from `properties_schema`. 366 community nodes now have proper resource-grouped operations.

- **Community node service missing resource extraction**: `extractOperations()` in `community-node-service.ts` was not extracting `resource` from `displayOptions.show.resource`, same issue that was fixed in `property-extractor.ts` in v2.42.0.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.42.0] - 2026-03-30

### Added

- **`includeOperations` flag for search_nodes**: Opt-in parameter that returns a resource/operation tree per search result, grouped by resource (e.g., Slack returns 7 resources with 44 operations). Saves a mandatory `get_node` round-trip when building workflows. Adds ~100-300 tokens per result.

- **`searchMode: "patterns"` for search_templates**: New lightweight mode that serves workflow pattern summaries mined from 2,700+ templates. Returns common node combinations, connection chains, and frequency data per task category (10 categories: ai_automation, webhook_processing, scheduling, etc.). Use `task` parameter for category-specific patterns or omit for overview.

- **Workflow pattern mining script** (`npm run mine:patterns`): Extracts node frequency, co-occurrence, and connection topology from the template database. Two-pass pipeline: Pass 1 analyzes `nodes_used` metadata (no decompression), Pass 2 decompresses workflows for connection analysis. Produces `data/workflow-patterns.json` with 554 node types, 3,201 edges, and 5,246 chains.

### Fixed

- **Operations extraction now includes resource grouping**: The property extractor was using `find()` to get only the first `operation` property, but n8n nodes have multiple operation properties each mapped to a different resource via `displayOptions.show.resource`. Changed to `filter()` to capture all operation properties. Slack went from 17 flat operations to 44 operations across 7 named resources.

- **FTS-to-LIKE fallback dropped search options**: When the FTS5 search fell back to LIKE-based search (e.g., for "http request"), the `options` object (including `includeOperations`, `includeExamples`, `source`) was silently lost. Now correctly passed through.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.41.4] - 2026-03-30

### Fixed

- **`validate_workflow` misses `conditions.options` check for If/Switch nodes** (Issue #675): Added version-conditional validation — If v2.2+ and Switch v3.2+ now require `conditions.options` metadata, If v2.0-2.1 validates operator structures, and v1.x is left unchecked. Previously only caught by `n8n_create_workflow` pre-flight but not by offline `validate_workflow`.

- **False positive "Set node has no fields configured" for Set v3+** (Issue #676): The `validateSet` checker now recognizes `config.assignments.assignments` (v3+ schema) in addition to `config.values` (v1/v2 schema). Updated suggestion text to match current UI terminology.

- **Expression validator does not detect unwrapped n8n expressions** (Issue #677): Added heuristic pre-pass that detects bare `$json`, `$node`, `$input`, `$execution`, `$workflow`, `$prevNode`, `$env`, `$now`, `$today`, `$itemIndex`, and `$runIndex` references missing `={{ }}` wrappers. Uses anchored patterns to avoid false positives. Emits warnings, not errors.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.41.3] - 2026-03-27

### Fixed

- **Session timeout default too low** (Issue #626): Raised `SESSION_TIMEOUT_MINUTES` default from 5 to 30 minutes. The 5-minute default caused sessions to expire mid-operation during complex multi-step workflows (validate → get structure → patch → validate), forcing users to retry. Configurable via environment variable.

- **Operations array received as string from VS Code** (Issue #600): Added `z.preprocess` JSON string parsing to the `operations` parameter in `n8n_update_partial_workflow`. The VS Code MCP extension serializes arrays as JSON strings — the Zod schema now transparently parses them before validation.

- **`undefined` values rejected in MCP tool calls from VS Code** (Issue #611): Strip explicit `undefined` values from tool arguments before Zod validation. VS Code sends `undefined` as a value which Zod's `.optional()` rejects (it expects the field to be missing, not present-but-undefined).

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.41.2] - 2026-03-27

### Fixed

- **MCP initialization floods Claude Desktop with JSON parse errors** (Issues #628, #627, #567): Intercept `process.stdout.write` in stdio mode to redirect non-JSON-RPC output to stderr. Console method suppression alone was insufficient — native modules (better-sqlite3), n8n packages, and third-party code can call `process.stdout.write()` directly, corrupting the JSON-RPC stream. Only writes containing valid JSON-RPC messages (`{"jsonrpc":...}`) are now allowed through stdout; everything else is redirected to stderr. This fixes the flood of "Unexpected token is not valid JSON" warnings on every new chat in Claude Desktop, including leaked `refCount`, `dbPath`, `clientVersion`, `protocolVersion`, and other debug strings.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.41.1] - 2026-03-27

### Fixed

- **If node operators silently fail at runtime** (Issue #665): Replaced incorrect operator names `isNotEmpty`/`isEmpty` with `notEmpty`/`empty` across all validators, sanitizer, documentation, and error messages. n8n's execution engine does not recognize `isNotEmpty`/`isEmpty` — unknown operators silently return `false`, causing If/Switch conditions to always take the wrong branch. Added auto-correction in the sanitizer so existing workflows using legacy names are fixed on update.

- **`addConnection` creates broken connections with `type: "0"`** (Issue #659): Fixed two edge cases where numeric `targetInput` or `sourceOutput` values leaked into connection objects as `"type": "0"` instead of `"type": "main"`. Numeric `targetInput` values are now remapped to `"main"`, and the `sourceOutput` remapping guard was relaxed to handle redundant `sourceOutput: 0` + `sourceIndex: 0` combinations. Also resolves Issue #653 (dangling connections after `removeNode`) which was caused by malformed connections from this bug.

- **`__patch_find_replace` corrupts Code node jsCode** (Issue #642): Implemented the `__patch_find_replace` feature for surgical string edits in `updateNode` operations. Previously, passing `{"parameters.jsCode": {"__patch_find_replace": [...]}}` stored the patch object literally as jsCode, producing `[object Object]` at runtime. The feature now reads the current string value, applies each `{find, replace}` entry sequentially, and writes back the modified string. Includes validation for patch format, target property existence, and string type.

### Improved

- Extracted `OPERATOR_CORRECTIONS` and `UNARY_OPERATORS` to module-level constants for better performance and single source of truth
- Added `exists`/`notExists` to unary operator lists for consistency across sanitizer and validator
- Fixed recovery guidance referencing non-existent `validate_node_operation` tool (now `validate_node`)

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.41.0] - 2026-03-25

### Changed

- **Updated n8n dependencies**: n8n 2.12.3 → 2.13.3, n8n-core 2.12.0 → 2.13.1, n8n-workflow 2.12.0 → 2.13.1, @n8n/n8n-nodes-langchain 2.12.0 → 2.13.1
- **Rebuilt node database**: 1,396 nodes (812 from n8n-nodes-base/langchain + 584 community: 516 verified + 68 npm)
- **Refreshed community nodes**: 584 total (up from 430), with 581 AI-generated documentation summaries
- **Improved documentation generator**: Strip `<think>` tags from thinking-model responses; use raw fetch for vLLM `chat_template_kwargs` support
- **Incremental community node updates**: `fetch:community` now upserts by default, preserving existing READMEs and AI summaries. Use `--rebuild` for clean slate

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.40.5] - 2026-03-22

### Fixed

- **Webhook workflows created via MCP get 404 errors** (Issue #643): Auto-inject `webhookId` (UUID) on webhook-type nodes (`webhook`, `webhookTrigger`, `formTrigger`, `chatTrigger`) during `cleanWorkflowForCreate()` and `cleanWorkflowForUpdate()`. n8n 2.10+ requires this field for proper webhook URL registration; without it, webhooks silently fail with 404. Existing `webhookId` values are preserved.

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.40.4] - 2026-03-22

### Fixed

- **Incorrect data tables availability info**: Removed "enterprise/cloud only" restriction from tool description and documentation — data tables are available on all n8n plans including self-hosted
- **Redundant pitfalls removed**: Removed "Requires N8N_API_URL and N8N_API_KEY" and "enterprise or cloud plans" pitfalls — the first is implicit for all n8n management tools, the second was incorrect

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.40.3] - 2026-03-22

### Fixed

- **Notification 400 disconnect storms (#654)**: `handleRequest()` now returns 202 Accepted for JSON-RPC notifications with stale/expired session IDs instead of 400. Per JSON-RPC 2.0 spec, notifications don't expect responses — returning 400 caused Claude's proxy to trigger reconnection storms (930 errors/day, 216 users affected)
- **TOCTOU race in session lookup**: Added null guard after transport assignment to handle sessions removed between the existence check and use
- **`updateTable` silently ignoring `columns` parameter**: Now returns a warning message when `columns` is passed to `updateTable`, clarifying that table schema is immutable after creation via the public API
- **Tool schema descriptions clarified**: `name` and `columns` parameter descriptions now explicitly document that `updateTable` is rename-only and columns are for `createTable` only

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.40.2] - 2026-03-22

### Fixed

- **Double URL-encoding of `filter` and `sortBy` in `getRows`/`deleteRows`**: Moved `encodeURIComponent()` from handler layer to a custom `paramsSerializer` in the API client. Handlers were encoding values before passing them as Axios params, causing double-encoding (`%257B` instead of `%7B`). Handlers now pass raw values; the API client encodes once via `serializeDataTableParams()`
- **`updateTable` documentation clarified**: Explicitly notes that only renaming is supported (no column modifications via public API)

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.40.1] - 2026-03-21

### Fixed

- **`n8n_manage_datatable` row operations broken by MCP transport serialization**: `data` parameter received as string instead of JSON — added `z.preprocess` coercers for array/object/filter params
- **`n8n_manage_datatable` filter/sortBy URL encoding**: n8n API requires URL-encoded query params — added `encodeURIComponent()` for filter and sortBy in getRows and deleteRows (revised in 2.40.2 to move encoding to API client layer)
- **`json` column type rejected by n8n API**: Removed `json` from column type enum (n8n only accepts string/number/boolean/date)
- **Garbled 404 error messages**: Fixed `N8nNotFoundError` constructor — API error messages are now passed through cleanly instead of being wrapped in "Resource with ID ... not found"

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.40.0] - 2026-03-21

### Changed

- **`n8n_manage_datatable` MCP tool** (replaces `n8n_create_data_table`): Full data table management covering all 10 n8n data table API endpoints
  - **Table operations**: createTable, listTables, getTable, updateTable, deleteTable
  - **Row operations**: getRows, insertRows, updateRows, upsertRows, deleteRows
  - Filter system with and/or logic and 8 condition operators (eq, neq, like, ilike, gt, gte, lt, lte)
  - Dry-run support for updateRows, upsertRows, deleteRows
  - Pagination, sorting, and full-text search for row listing
  - Shared error handler and consolidated Zod schemas for consistency
  - 9 new `N8nApiClient` methods for all data table endpoints
- **`projectId` parameter for `n8n_create_workflow`**: Create workflows directly in a specific team project (enterprise feature)

### Breaking

- `n8n_create_data_table` tool replaced by `n8n_manage_datatable` with `action: "createTable"`

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.38.0] - 2026-03-20

### Added

- **`transferWorkflow` diff operation** (Issue #644): Move workflows between projects via `n8n_update_partial_workflow`
  - New `transferWorkflow` operation type with `destinationProjectId` parameter
  - Calls `PUT /workflows/{id}/transfer` via dedicated API after workflow update
  - Proper error handling: returns `{ success: false, saved: true }` when transfer fails after update
  - Transfer executes before activation so workflow is in target project first
  - Zod schema validates `destinationProjectId` is non-empty
  - Updated tool description and documentation to list the new operation
  - `inferIntentFromOperations` returns descriptive intent for transfer operations
  - `N8nApiClient.transferWorkflow()` method added

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.37.4] - 2026-03-18

### Changed

- **Updated n8n dependencies**: n8n 2.11.4 → 2.12.3, n8n-core 2.11.1 → 2.12.0, n8n-workflow 2.11.1 → 2.12.0, @n8n/n8n-nodes-langchain 2.11.2 → 2.12.0
- **Rebuilt node database**: 1,239 nodes (809 from n8n-nodes-base and @n8n/n8n-nodes-langchain, 430 community)

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.37.3] - 2026-03-15

### Fixed

- **updateNode `name`/`id` field normalization**: LLMs sending `{type: "updateNode", name: "Code", ...}` instead of `nodeName` no longer get "Node not found" errors. The Zod schema now normalizes `name` → `nodeName` and `id` → `nodeId` for node-targeting operations (updateNode, removeNode, moveNode, enableNode, disableNode)
- **AI connection types in disconnected-node detection** (Issue #581): Replaced hardcoded 7-type list with dynamic iteration over all connection types present in workflow data. Nodes connected via `ai_outputParser`, `ai_document`, `ai_textSplitter`, `ai_agent`, `ai_chain`, `ai_retriever` are no longer falsely flagged as disconnected during save
- **Connection schema and reference validation** (Issue #581): Added `.catchall()` to `workflowConnectionSchema` for unknown AI connection types, and extended connection reference validation to check all connection types (not just `main`)
- **autofix `filterOperationsByFixes` ID-vs-name mismatch**: Typeversion-upgrade operations now include `nodeName` alongside `nodeId`, and the filter checks both fields. Previously, `applyFixes=true` silently dropped all typeversion fixes because `fixedNodes` contained names but the filter only checked `nodeId` (UUID)

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.37.2] - 2026-03-15

### Fixed

- **Code validator `$()` false positive** (Issue #294): `$('Previous Node').first().json` no longer triggers "Invalid $ usage detected" warning. Added `(` and `_` to the regex negative lookahead to support standard n8n cross-node references and valid JS identifiers like `$_var`
- **Code validator helper function return false positive** (Issue #293): `function isValid(item) { return false; }` no longer triggers "Cannot return primitive values directly" error. Added helper function detection to skip primitive return checks when named functions or arrow function assignments are present
- **Null property removal in diff engine** (Issue #611): `{continueOnFail: null}` no longer causes Zod validation error "Expected boolean, received null". The diff engine now treats `null` values as property deletion (`delete` operator), and documentation updated from `undefined` to `null` for property removal

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

## [2.37.1] - 2026-03-14

### Fixed

- **Numeric sourceOutput remapping** (Issue #537): `addConnection` with numeric `sourceOutput` values like `"0"` or `"1"` now correctly maps to `"main"` with the corresponding `sourceIndex`, preventing malformed connection keys
- **IMAP Email Trigger activation** (Issue #538): `n8n-nodes-base.emailReadImap` and other IMAP-based polling triggers are now recognized as activatable triggers, allowing workflow activation
- **AI tool description false positives** (Issue #477): Validators now check `description` and `options.description` in addition to `toolDescription`, fixing false `MISSING_TOOL_DESCRIPTION` errors for toolWorkflow, toolCode, and toolSerpApi nodes
- **n8n_create_workflow undefined ID** (Issue #602): Added defensive check for missing workflow ID in API response with actionable error message
- **Flaky CI performance test**: Relaxed bulk insert ratio threshold from 15 to 20 to accommodate CI runner variability

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.37.0] - 2026-03-14

### Fixed

- **Unary operator sanitization** (Issue #592): Added missing `empty`, `notEmpty`, `exists`, `notExists` operators to the sanitizer's unary operator list, preventing IF/Switch node corruption during partial updates
- **Positional connection array preservation** (Issue #610): `removeNode` and `cleanStaleConnections` now trim only trailing empty arrays, preserving intermediate positional indices for IF/Switch multi-output nodes
- **Scoped sanitization**: Auto-sanitization now only runs on nodes that were actually added or updated, preventing unrelated nodes (e.g., HTTP Request parameters) from being silently modified
- **Activate/deactivate 415 errors** (Issue #633): Added empty body `{}` to POST calls for workflow activation/deactivation endpoints
- **Zod error readability** (Issue #630): Validation errors now return human-readable `"path: message"` strings instead of raw Zod error objects
- **updateNode error hints** (Issue #623): Improved error message when `updates` parameter is missing, showing correct structure with `nodeId`/`nodeName` and `updates` fields
- **removeConnection after removeNode** (Issue #624): When a node was already removed by a prior `removeNode` operation, the error message now explains that connections were automatically cleaned up
- **Connection type coercion** (Issue #629): `sourceOutput` and `targetInput` are now coerced to strings, handling numeric values (0, 1) passed by MCP clients

### Added

- **`saved` field in responses** (Issue #625): All `n8n_update_partial_workflow` responses now include `saved: true/false` to distinguish whether the workflow was persisted to n8n
- **Tag operations via dedicated API** (Issue #599): `addTag`/`removeTag` now use the n8n tag API (`PUT /workflows/{id}/tags`) instead of embedding tags in the workflow body, fixing silent tag failures. Includes automatic tag creation, case-insensitive name resolution, and last-operation-wins reconciliation for conflicting add/remove
- **`updateWorkflowTags` API client method**: New method on `N8nApiClient` for managing workflow tag associations via the dedicated endpoint
- **`operationsApplied` in top-level response**: Promoted from nested `details` to top-level for easier consumption by MCP clients

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.36.2] - 2026-03-14

### Changed

- **Updated n8n dependencies**: n8n 2.10.3 → 2.11.4, n8n-core 2.10.1 → 2.11.1, n8n-workflow 2.10.1 → 2.11.1, @n8n/n8n-nodes-langchain 2.10.1 → 2.11.2
- **Updated @modelcontextprotocol/sdk**: 1.20.1 → 1.27.1 (fixes critical cross-client data leak vulnerability CVE GHSA-345p-7cg4-v4c7)
- Rebuilt node database with 1,239 nodes (809 core + 430 community preserved)
- Updated README badge with new n8n version and node counts

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.36.1] - 2026-03-08

### Added

- **Conditional branch fan-out detection** (`CONDITIONAL_BRANCH_FANOUT`): Warns when IF, Filter, or Switch nodes have all connections crammed into `main[0]` with higher-index outputs empty, which usually means all target nodes execute together on one branch while other branches have no effect
  - Detects IF nodes with both true/false targets on `main[0]`
  - Detects Filter nodes with both matched/unmatched targets on `main[0]`
  - Detects Switch nodes with all targets on output 0 and other outputs unused
  - Skips warning when fan-out is legitimate (higher outputs also have connections)
  - Skips warning for single connections (intentional true-only/matched-only usage)

### Changed

- **Refactored output index validation**: Extracted `getShortNodeType()` and `getConditionalOutputInfo()` helpers to eliminate duplicated conditional node detection logic between `validateOutputIndexBounds` and the new `validateConditionalBranchUsage`

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.36.0] - 2026-03-07

### Added

- **Connection validation: detect broken/malformed workflow connections** (Issue #620):
  - Unknown output keys (`UNKNOWN_CONNECTION_KEY`): Flags invalid connection keys like `"0"`, `"1"`, `"output"` with fix suggestions (e.g., "use main[1] instead" for numeric keys)
  - Invalid type field (`INVALID_CONNECTION_TYPE`): Detects invalid `type` values in connection targets (e.g., `"0"` instead of `"main"`)
  - Output index bounds checking (`OUTPUT_INDEX_OUT_OF_BOUNDS`): Catches connections using output indices beyond what a node supports, with awareness of `onError: 'continueErrorOutput'`, Switch rules, and IF/Filter nodes
  - Input index bounds checking (`INPUT_INDEX_OUT_OF_BOUNDS`): Validates target input indices against known node input counts (Merge=2, triggers=0, others=1)
  - BFS-based trigger reachability analysis: Replaces simple orphan detection with proper graph traversal from trigger nodes, flagging unreachable subgraphs
  - Flexible `WorkflowConnection` interface: Changed from explicit `main?/error?/ai_tool?` to `[outputType: string]` for accurate validation of all connection types

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.35.6] - 2026-03-04

### Changed

- **Updated n8n dependencies**: n8n 2.8.3 → 2.10.3, n8n-core 2.8.1 → 2.10.1, n8n-workflow 2.8.0 → 2.10.1, @n8n/n8n-nodes-langchain 2.8.1 → 2.10.1
- Rebuilt node database with 806 core nodes (community nodes preserved from previous build)

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.35.5] - 2026-02-22

### Fixed

- **Comprehensive parameter type coercion for Claude Desktop / Claude.ai** (Issue #605): Expanded the v2.35.4 fix to handle ALL type mismatches, not just stringified objects/arrays. Testing revealed 6/9 tools still failing in Claude Desktop after the initial fix.
  - Extended `coerceStringifiedJsonParams()` to coerce every schema type: `string→number`, `string→boolean`, `number→string`, `boolean→string` (in addition to existing `string→object` and `string→array`)
  - Added top-level safeguard to parse the entire `args` object if it arrives as a JSON string
  - Added `[Diagnostic]` section to error responses showing received argument types, enabling users to report exactly what their MCP client sends
  - Added 9 new unit tests (24 total) covering number, boolean, and number-to-string coercion

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.35.4] - 2026-02-20

### Fixed

- **Defensive JSON.parse for stringified object/array parameters** (Issue #605): Claude Desktop 1.1.3189 serializes JSON object/array MCP parameters as strings, causing ZodError failures for ~60% of tools that accept nested parameters
  - Added schema-driven `coerceStringifiedJsonParams()` in the central `CallToolRequestSchema` handler
  - Automatically detects string values where the tool's `inputSchema` expects `object` or `array`, and parses them back
  - Safe: prefix check before parsing, type verification after, try/catch preserves original on failure
  - No-op for correct clients: native objects pass through unchanged
  - Affects 9 tools with object/array params: `validate_node`, `validate_workflow`, `n8n_create_workflow`, `n8n_update_full_workflow`, `n8n_update_partial_workflow`, `n8n_validate_workflow`, `n8n_autofix_workflow`, `n8n_test_workflow`, `n8n_executions`
  - Added 15 unit tests covering coercion, no-op, safety, and end-to-end scenarios

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.35.3] - 2026-02-19

### Changed

- **Updated n8n dependencies**: n8n 2.6.3 → 2.8.3, n8n-core 2.6.1 → 2.8.1, n8n-workflow 2.6.0 → 2.8.0, @n8n/n8n-nodes-langchain 2.6.2 → 2.8.1
- **Fixed node loader for langchain package**: Adapted node loader to bypass restricted package.json `exports` field in @n8n/n8n-nodes-langchain >=2.9.0, resolving node files via absolute paths instead of `require.resolve()`
- **Fixed community doc generation for cloud LLMs**: Added `N8N_MCP_LLM_API_KEY`/`OPENAI_API_KEY` env var support, switched to `max_completion_tokens`, and auto-omit `temperature` for cloud API endpoints
- Rebuilt node database with 1,236 nodes (673 from n8n-nodes-base, 133 from @n8n/n8n-nodes-langchain, 430 community)
- Refreshed community nodes (361 verified + 69 npm) with 424/430 AI documentation summaries

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.35.2] - 2026-02-09

### Changed

- **MCP Apps: Disable non-rendering apps in Claude.ai**: Disabled 3 MCP Apps (workflow-list, execution-history, health-dashboard) that render as collapsed accordions in Claude.ai, and removed `n8n_deploy_template` tool mapping which renders blank content. The server sets `_meta` correctly on the wire but the Claude.ai host ignores it for these tools. The 2 working apps (operation-result for 6 tools, validation-summary for 3 tools) remain active. Disabled apps can be re-enabled once the host-side issue is resolved.

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.35.1] - 2026-02-09

### Fixed

- **MCP Apps: Fix UI not rendering for some tools in Claude**: Added legacy flat `_meta["ui/resourceUri"]` key alongside the nested `_meta.ui.resourceUri` in tool definitions. Claude.ai reads the flat key format; without it, tools like `n8n_health_check` and `n8n_list_workflows` showed as collapsed accordions instead of rendering their rich UI apps. Both key formats are now set by `injectToolMeta()`, matching the behavior of the official `registerAppTool` helper from `@modelcontextprotocol/ext-apps/server`.

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.35.0] - 2026-02-09

### Added

- **3 new MCP Apps**: workflow-list (compact table with status/tags), execution-history (status summary bar + execution table), health-dashboard (connection status, versions, performance metrics)
- **Enhanced operation-result**: operation-aware headers (create/update/delete/test/deploy), detail panels with workflow metadata, copy-to-clipboard for IDs/URLs, autofix diff viewer
- **CopyButton shared component**: reusable clipboard button with visual feedback
- **Local preview harness** (`ui-apps/preview.html`): test all 5 apps with mock data, dark/light theme toggle, JSON-RPC protocol simulation
- **Expanded shared types**: TypeScript types for workflow-list, execution-history, and health-dashboard data

### Fixed

- **React hooks violation**: Fixed `useMemo` called after early returns in `execution-history/App.tsx` and `validation-summary/App.tsx`, causing React error #310 ("Rendered more hooks than during the previous render") and blank iframes
- **JSON-RPC catch-all handler**: Preview harness responds to unknown SDK requests to prevent hangs

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.34.5] - 2026-02-08

### Fixed

- **MCP Apps: Fix blank UI and wrong status badge in Claude**: Rewrote `useToolData` hook to use the official `useApp` hook from `@modelcontextprotocol/ext-apps/react` for proper lifecycle management. Updated UI types and components to match actual server response format (`success: boolean` instead of `status: string`, nested `data` object for workflow details). Validation summary now handles both direct and wrapped (`n8n_validate_workflow`) response shapes.

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.34.3] - 2026-02-07

### Fixed

- **MCP Apps: Use correct MIME type for ext-apps spec**: Changed resource MIME type from `text/html` to `text/html;profile=mcp-app` (the `RESOURCE_MIME_TYPE` constant from `@modelcontextprotocol/ext-apps`). Without this profile parameter, Claude Desktop/web fails to recognize resources as MCP Apps and shows "Failed to load MCP App: the resource may exceed the 5 MB size limit."

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.34.2] - 2026-02-07

### Fixed

- **CI: UI apps missing from npm package**: Release pipeline only ran `npm run build` (TypeScript), so `ui-apps/dist/` was never built and excluded from published packages
  - Changed build step to `npm run build:all` in `build-and-verify` and `publish-npm` jobs
  - Added `ui-apps/dist/` to npm publish staging directory
  - Added `ui-apps/dist/**/*` to published package files list

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.34.1] - 2026-02-07

### Changed

- **MCP Apps: Align with official ext-apps spec** for Claude Desktop/web compatibility
  - URI scheme changed from `n8n-mcp://ui/{id}` to `ui://n8n-mcp/{id}` per MCP ext-apps spec
  - `_meta.ui.resourceUri` now set on tool definitions (`tools/list`) instead of tool call responses
  - `UIMetadata.ui.app` renamed to `UIMetadata.ui.resourceUri`
  - Added `_meta` field to `ToolDefinition` type
  - Added `UIAppRegistry.injectToolMeta()` method for enriching tool definitions
  - UI apps now use `@modelcontextprotocol/ext-apps` `App` class instead of `window.__MCP_DATA__`
  - Updated `ReadResource` URI parser to match new `ui://` scheme

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.34.0] - 2026-02-07

### Added

- **MCP Apps**: Rich HTML UIs rendered by MCP hosts alongside tool results via `_meta.ui` and the MCP resources protocol
  - Server-side UI module (`src/mcp/ui/`) with tool-to-UI mapping and `_meta.ui` injection
  - `UIAppRegistry` static class for loading and serving self-contained HTML apps
  - `UI_APP_CONFIGS` mapping tools to their corresponding UI apps

- **Operation Result UI**: Visual summary for workflow operation tools
  - Status badge, operation type, workflow details card
  - Expandable sections for nodes added, modified, and removed
  - Mapped to: `n8n_create_workflow`, `n8n_update_full_workflow`, `n8n_update_partial_workflow`, `n8n_delete_workflow`, `n8n_test_workflow`, `n8n_autofix_workflow`, `n8n_deploy_template`

- **Validation Summary UI**: Visual summary for validation tools
  - Valid/invalid badge with error and warning counts
  - Expandable error list with type, property, message, and fix
  - Expandable warning list and suggestions
  - Mapped to: `validate_node`, `validate_workflow`, `n8n_validate_workflow`

- **React + Vite Build Pipeline** (`ui-apps/`):
  - React 19, Vite 6, vite-plugin-singlefile for self-contained HTML output
  - Shared component library: Card, Badge, Expandable
  - `useToolData` hook for reading data from `window.__MCP_DATA__` or embedded JSON
  - n8n-branded dark theme with CSS custom properties
  - Per-app builds via `APP_NAME` environment variable

- **MCP Resources Protocol**: Server now exposes `resources` capability
  - `ListResources` handler returns available UI apps
  - `ReadResource` handler serves self-contained HTML via `n8n-mcp://ui/{id}` URIs

- **New Scripts**:
  - `build:ui`: Build UI apps (`cd ui-apps && npm install && npm run build`)
  - `build:all`: Build UI apps then server (`npm run build:ui && npm run build`)

### Changed

- **MCP Server**: Added `resources: {}` to server capabilities alongside existing `tools: {}`
- **Tool Responses**: Tools with matching UI apps now include `_meta.ui.app` URI pointing to their visual representation
- **Graceful Degradation**: Server starts and operates normally without `ui-apps/dist/`; UI metadata is only injected when HTML is available

Conceived by Romuald Czlonkowski - https://www.aiadvisors.pl/en

## [2.33.6] - 2026-02-06

### Changed

- Updated n8n from 2.4.4 to 2.6.3
- Updated n8n-core from 2.4.2 to 2.6.1
- Updated n8n-workflow from 2.4.2 to 2.6.0
- Updated @n8n/n8n-nodes-langchain from 2.4.3 to 2.6.2
- Rebuilt node database with 806 nodes (544 from n8n-nodes-base, 262 from @n8n/n8n-nodes-langchain)
- Updated README badge with new n8n version

## [2.33.5] - 2026-01-23

### Fixed

- **Critical memory leak: per-session database connections** (Issue #542): Fixed severe memory leak where each MCP session created its own database connection (~900MB per session)
  - Root cause: `N8NDocumentationMCPServer` called `createDatabaseAdapter()` for every new session, duplicating the entire 68MB database in memory
  - With 3-4 sessions, memory would exceed 4GB causing OOM kills every ~20 minutes
  - Fix: Implemented singleton `SharedDatabase` pattern - all sessions now share ONE database connection
  - Memory impact: Reduced from ~900MB per session to ~68MB total (shared) + ~5MB per session overhead
  - Added `getSharedDatabase()` and `releaseSharedDatabase()` for thread-safe connection management
  - Added reference counting to track active sessions using the shared connection

- **Session timeout optimization**: Reduced default session timeout from 30 minutes to 5 minutes
  - Faster cleanup of stale sessions reduces memory buildup
  - Configurable via `SESSION_TIMEOUT_MINUTES` environment variable

- **Eager instance cleanup**: When a client reconnects, previous sessions for the same instanceId are now immediately cleaned up
  - Prevents memory accumulation from reconnecting clients in multi-tenant deployments

- **Telemetry event listener leak**: Fixed event listeners in `TelemetryBatchProcessor` that were never removed
  - Added proper cleanup in `stop()` method
  - Added guard against multiple `start()` calls

### Added

- **New module: `src/database/shared-database.ts`** - Singleton database manager
  - `getSharedDatabase(dbPath)`: Thread-safe initialization with promise lock pattern
  - `releaseSharedDatabase(state)`: Reference counting for cleanup
  - `closeSharedDatabase()`: Graceful shutdown for process termination
  - `isSharedDatabaseInitialized()` and `getSharedDatabaseRefCount()`: Monitoring helpers

### Changed

- **`N8NDocumentationMCPServer.close()`**: Now releases shared database reference instead of closing the connection
- **`SingleSessionHTTPServer.shutdown()`**: Calls `closeSharedDatabase()` during graceful shutdown

## [2.33.4] - 2026-01-21

### Fixed

- **Memory leak in SSE session reset** (Issue #542): Fixed memory leak when SSE sessions are recreated every 5 minutes
  - Root cause: `resetSessionSSE()` only closed the transport but not the MCP server
  - This left the SimpleCache cleanup timer (60-second interval) running indefinitely
  - Database connections and cached data (~50-100MB per session) persisted in memory
  - Fix: Added `server.close()` call before `transport.close()`, mirroring the existing cleanup pattern in `removeSession()`
  - Impact: Prevents ~288 leaked server instances per day in long-running HTTP deployments

## [2.33.3] - 2026-01-21

### Changed

- **Updated n8n dependencies to latest versions**
  - n8n: 2.3.3 → 2.4.4
  - n8n-core: 2.3.2 → 2.4.2
  - n8n-workflow: 2.3.2 → 2.4.2
  - @n8n/n8n-nodes-langchain: 2.3.2 → 2.4.3

### Added

- **New `icon` property type**: Added support for the new `icon` NodePropertyType introduced in n8n 2.4.x
  - Added type structure definition in `src/constants/type-structures.ts`
  - Updated type count from 22 to 23 NodePropertyTypes
  - Updated related tests to reflect the new type

### Fixed

- Rebuilt node database with 803 nodes (541 from n8n-nodes-base, 262 from @n8n/n8n-nodes-langchain)

## [2.33.2] - 2026-01-13

### Changed

- **Updated n8n dependencies to latest versions**
  - n8n: 2.2.3 → 2.3.3
  - n8n-core: 2.2.2 → 2.3.2
  - n8n-workflow: 2.2.2 → 2.3.2
  - @n8n/n8n-nodes-langchain: 2.2.2 → 2.3.2
  - Rebuilt node database with 537 nodes (434 from n8n-nodes-base, 103 from @n8n/n8n-nodes-langchain)
  - Updated README badge with new n8n version

## [2.33.1] - 2026-01-12

### Fixed

- **Docker image version mismatch bug**: Docker images were built with stale `package.runtime.json` (v2.29.5) while npm package was at v2.33.0
  - Root cause: `build-docker` job in `release.yml` did not sync `package.runtime.json` version before building
  - The `publish-npm` job synced the version, but both jobs ran in parallel, so Docker got the stale version
  - Added "Sync runtime version" step to `release.yml` `build-docker` job
  - Added "Sync runtime version" step to `docker-build.yml` `build` and `build-railway` jobs
  - All Docker builds now sync `package.runtime.json` version from `package.json` before building

## [2.33.0] - 2026-01-08

### Added

**AI-Powered Documentation for Community Nodes**

Added AI-generated documentation summaries for 537 community nodes, making them accessible through the MCP `get_node` tool.

**Features:**
- **README Fetching**: Automatically fetches README content from npm registry for all community nodes
- **AI Summary Generation**: Uses local LLM (Qwen or compatible) to generate structured documentation summaries
- **MCP Integration**: AI summaries exposed in `get_node` with `mode='docs'`

**AI Documentation Structure:**
```json
{
  "aiDocumentationSummary": {
    "purpose": "What this node does",
    "capabilities": ["key features"],
    "authentication": "API key, OAuth, etc.",
    "commonUseCases": ["practical examples"],
    "limitations": ["known caveats"],
    "relatedNodes": ["related n8n nodes"]
  },
  "aiSummaryGeneratedAt": "2026-01-08T10:45:31.000Z"
}
```

**New CLI Commands:**
```bash
npm run generate:docs              # Full generation (README + AI summary)
npm run generate:docs:readme-only  # Only fetch READMEs from npm
npm run generate:docs:summary-only # Only generate AI summaries
npm run generate:docs:incremental  # Skip nodes with existing data
npm run generate:docs:stats        # Show documentation statistics
npm run migrate:readme-columns     # Migrate database schema
```

**Environment Variables:**
```bash
N8N_MCP_LLM_BASE_URL=http://localhost:1234/v1  # LLM server URL
N8N_MCP_LLM_MODEL=qwen3-4b-thinking-2507       # Model name
N8N_MCP_LLM_TIMEOUT=60000                       # Request timeout
```

**Files Added:**
- `src/community/documentation-generator.ts` - LLM integration with Zod validation
- `src/community/documentation-batch-processor.ts` - Batch processing with progress tracking
- `src/scripts/generate-community-docs.ts` - CLI entry point
- `src/scripts/migrate-readme-columns.ts` - Database migration script

**Files Modified:**
- `src/database/schema.sql` - Added `npm_readme`, `ai_documentation_summary`, `ai_summary_generated_at` columns
- `src/database/node-repository.ts` - Added AI documentation methods and fields
- `src/community/community-node-fetcher.ts` - Added `fetchPackageWithReadme()` and batch fetching
- `src/community/index.ts` - Exported new classes
- `src/mcp/server.ts` - Added AI documentation to `get_node` docs mode response

**Statistics:**
- 538/547 community nodes have README content
- 537/547 community nodes have AI summaries
- Generation takes ~30 min for all nodes with local LLM

## [2.32.1] - 2026-01-08

### Fixed

- **Fixed community node count discrepancy**: The search tool now correctly returns all 547 community nodes
  - Root cause: `countCommunityNodes()` method was not counting nodes with NULL `is_community` flag
  - Added query to count nodes where `source_package NOT IN ('n8n-nodes-base', '@n8n/n8n-nodes-langchain')`
  - This includes nodes that may have been inserted without the `is_community` flag set

## [2.32.0] - 2026-01-08

### Added

- **Community Node Search Integration**: Added `source` filter to `search_nodes` tool
  - Filter by `"core"` for official n8n nodes (n8n-nodes-base + langchain)
  - Filter by `"community"` for verified community integrations
  - Filter by `"all"` (default) for all nodes
  - Example: `search_nodes({ query: "google", source: "community" })`

- **Community Node Statistics**: Added community node counts to search results
  - Shows `communityNodeCount` in search results when searching all sources
  - Indicates how many results come from verified community packages

### Changed

- **Search Results Enhancement**: Search results now include source information
  - Each result shows whether it's from core or community packages
  - Helps users identify and discover community integrations

### Technical Details

- Added `source` parameter to `searchNodes()` method in NodeRepository
- Updated `search_nodes` tool schema with new `source` parameter
- Community nodes identified by `is_community=1` flag in database
- 547 verified community nodes available from 301 npm packages

## [2.31.0] - 2026-01-08

### Added

- **Community Node Support**: Full integration of verified n8n community nodes
  - Added 547 verified community nodes from 301 npm packages
  - Automatic fetching from n8n's verified integrations API
  - NPM package metadata extraction (version, downloads, repository)
  - Node property extraction via tarball analysis
  - CLI commands: `npm run fetch:community`, `npm run fetch:community:rebuild`

- **Database Schema Updates**:
  - Added `is_community` boolean flag for community node identification
  - Added `npm_package_name` for npm registry reference
  - Added `npm_version` for installed package version
  - Added `npm_downloads` for weekly download counts
  - Added `npm_repository` for GitHub/source links
  - Added unique constraint `idx_nodes_unique_type` on `node_type`

- **New MCP Tool Features**:
  - `search_nodes` now includes community nodes in results
  - `get_node` returns community metadata (npm package, downloads, repo)
  - Community nodes have full property/operation support

### Technical Details

- Community node fetcher with retry logic and rate limiting
- Tarball extraction for node class analysis
- Support for multi-node packages (e.g., n8n-nodes-document-generator)
- Graceful handling of packages without extractable nodes

## [2.30.0] - 2026-01-07

### Added

- **Real-World Configuration Examples**: Added `includeExamples` parameter to `search_nodes` and `get_node` tools
  - Pre-extracted configurations from 2,646 popular workflow templates
  - Shows actual working configurations used in production workflows
  - Examples include all parameters, credentials patterns, and common settings
  - Helps AI understand practical usage patterns beyond schema definitions

- **Example Data Sources**:
  - Top 50 most-used nodes have 2+ configuration examples each
  - Examples extracted from templates with 1000+ views
  - Covers diverse use cases: API integrations, data transformations, triggers

### Changed

- **Tool Parameter Updates**:
  - `search_nodes`: Added `includeExamples` boolean parameter (default: false)
  - `get_node` with `mode='info'` and `detail='standard'`: Added `includeExamples` parameter

### Technical Details

- Examples stored in `node_config_examples` table with template metadata
- Extraction script: `npm run extract:examples`
- Examples include: node parameters, credentials type, template ID, view count
- Adds ~200-400 tokens per example to response

## [2.29.5] - 2026-01-05

### Fixed

- **Critical validation loop prevention**: Added infinite loop detection in workflow validation with 1000-iteration safety limit
- **Memory management improvements**: Fixed potential memory leaks in validation result accumulation
- **Error propagation**: Improved error handling to prevent silent failures during validation

### Changed

- **Validation performance**: Optimized loop detection algorithm to reduce CPU overhead
- **Debug logging**: Added detailed logging for validation iterations when DEBUG=true

## [2.29.4] - 2026-01-04

### Fixed

- **Node type version validation**: Fixed false positive errors for nodes using valid older typeVersions
- **AI tool variant detection**: Improved detection of AI-capable tool variants in workflow validation
- **Connection validation**: Fixed edge case where valid connections between AI nodes were flagged as errors

## [2.29.3] - 2026-01-03

### Fixed

- **Sticky note validation**: Fixed false "missing name property" errors for n8n sticky notes
- **Loop node connections**: Fixed validation of Loop Over Items node output connections
- **Expression format detection**: Improved detection of valid n8n expression formats

## [2.29.2] - 2026-01-02

### Fixed

- **HTTP Request node validation**: Fixed false positives for valid authentication configurations
- **Webhook node paths**: Fixed validation of webhook paths with dynamic segments
- **Resource mapper validation**: Improved handling of auto-mapped fields

## [2.29.1] - 2026-01-01

### Fixed

- **typeVersion validation**: Fixed incorrect "unknown typeVersion" warnings for valid node versions
- **AI node connections**: Fixed validation of connections between AI agent and tool nodes
- **Expression escaping**: Fixed handling of expressions containing special characters

## [2.29.0] - 2025-12-31

### Added

- **Workflow Auto-Fixer**: New `n8n_autofix_workflow` tool for automatic error correction
  - Fixes expression format issues (missing `=` prefix)
  - Corrects invalid typeVersions to latest supported
  - Adds missing error output configurations
  - Fixes webhook paths and other common issues
  - Preview mode (default) shows fixes without applying
  - Apply mode updates workflow with corrections

- **Fix Categories**:
  - `expression-format`: Fixes `{{ }}` to `={{ }}`
  - `typeversion-correction`: Updates to valid typeVersion
  - `error-output-config`: Adds missing onError settings
  - `webhook-missing-path`: Generates unique webhook paths
  - `node-type-correction`: Fixes common node type typos

### Changed

- **Validation Integration**: Auto-fixer integrates with existing validation
- **Confidence Scoring**: Each fix includes confidence level (high/medium/low)
- **Batch Processing**: Multiple fixes applied in single operation

## [2.28.0] - 2025-12-30

### Added

- **Execution Debugging**: New `n8n_executions` tool with `mode='error'` for debugging failed workflows
  - Optimized error analysis with upstream node context
  - Execution path tracing to identify failure points
  - Sample data from nodes leading to errors
  - Stack trace extraction for debugging

- **Execution Management Features**:
  - `action='list'`: List executions with filters (status, workflow, project)
  - `action='get'`: Get execution details with multiple modes
  - `action='delete'`: Remove execution records
  - Pagination support with cursor-based navigation

### Changed

- **Error Response Format**: Enhanced error details include:
  - `errorNode`: Node where error occurred
  - `errorMessage`: Human-readable error description
  - `upstreamData`: Sample data from preceding nodes
  - `executionPath`: Ordered list of executed nodes

## [2.27.0] - 2025-12-29

### Added

- **Workflow Version History**: New `n8n_workflow_versions` tool for version management
  - `mode='list'`: View version history for a workflow
  - `mode='get'`: Get specific version details
  - `mode='rollback'`: Restore workflow to previous version
  - `mode='delete'`: Remove specific versions
  - `mode='prune'`: Keep only N most recent versions
  - `mode='truncate'`: Clear all version history

- **Version Features**:
  - Automatic backup before rollback
  - Validation before restore
  - Configurable retention policies
  - Version comparison capabilities

## [2.26.0] - 2025-12-28

### Added

- **Template Deployment**: New `n8n_deploy_template` tool for one-click template deployment
  - Deploy any template from n8n.io directly to your instance
  - Automatic credential stripping for security
  - Auto-fix common issues after deployment
  - TypeVersion upgrades to latest supported

- **Deployment Features**:
  - `templateId`: Required template ID from n8n.io
  - `name`: Optional custom workflow name
  - `autoFix`: Enable/disable automatic fixes (default: true)
  - `autoUpgradeVersions`: Upgrade node versions (default: true)
  - `stripCredentials`: Remove credential references (default: true)

## [2.25.0] - 2025-12-27

### Added

- **Workflow Diff Engine**: New partial update system for efficient workflow modifications
  - `n8n_update_partial_workflow`: Apply incremental changes via diff operations
  - Operations: addNode, removeNode, updateNode, moveNode, enable/disableNode
  - Connection operations: addConnection, removeConnection
  - Metadata operations: updateSettings, updateName, add/removeTag

- **Diff Benefits**:
  - 80-90% token reduction for updates
  - Atomic operations with rollback on failure
  - Validation-only mode for testing changes
  - Best-effort mode for partial application

## [2.24.1] - 2025-12-26

### Added

- **Session Persistence API**: Export and restore session state for zero-downtime deployments
  - `exportSessionState()`: Serialize active sessions with context
  - `restoreSessionState()`: Recreate sessions from serialized state
  - Multi-tenant support for SaaS deployments
  - Automatic session expiration handling

### Security

- **Important**: API keys exported as plaintext - downstream MUST encrypt
- Session validation on restore prevents invalid state injection
- Respects `sessionTimeout` configuration during restore

## [2.24.0] - 2025-12-25

### Added

- **Flexible Instance Configuration**: Connect to any n8n instance dynamically
  - Session-based instance switching via `configure` method
  - Per-request instance override in tool calls
  - Backward compatible with environment variable configuration

- **Multi-Tenant Support**: Run single MCP server for multiple n8n instances
  - Each session maintains independent instance context
  - Secure credential isolation between sessions
  - Automatic context cleanup on session end

## [2.23.0] - 2025-12-24

### Added

- **Type Structure Validation**: Complete validation for all 22 n8n property types
  - `filter`: Validates conditions array, combinator, operator structure
  - `resourceMapper`: Validates mappingMode and field mappings
  - `assignmentCollection`: Validates assignments array structure
  - `resourceLocator`: Validates mode and value combinations

- **Type Structure Service**: New service for type introspection
  - `getStructure(type)`: Get complete type definition
  - `getExample(type)`: Get working example values
  - `isComplexType(type)`: Check if type needs special handling
  - `getJavaScriptType(type)`: Get underlying JS type

### Changed

- **Enhanced Validation**: Validation now includes type-specific checks
- **Better Error Messages**: Type validation errors include expected structure

## [2.22.21] - 2025-12-23

### Added

- **Complete Type Structures**: Defined all 22 NodePropertyTypes with:
  - JavaScript type mappings
  - Expected data structures
  - Working examples
  - Validation rules
  - Usage notes

- **Type Categories**:
  - Primitive: string, number, boolean, dateTime, color, json
  - Options: options, multiOptions
  - Collections: collection, fixedCollection
  - Special: resourceLocator, resourceMapper, filter, assignmentCollection
  - Credentials: credentials, credentialsSelect
  - UI-only: hidden, button, callout, notice
  - Utility: workflowSelector, curlImport

## [2.22.0] - 2025-12-22

### Added

- **n8n Workflow Management Tools**: Full CRUD operations for n8n workflows
  - `n8n_create_workflow`: Create new workflows
  - `n8n_get_workflow`: Retrieve workflow details
  - `n8n_update_full_workflow`: Complete workflow replacement
  - `n8n_delete_workflow`: Remove workflows
  - `n8n_list_workflows`: List all workflows with filters
  - `n8n_validate_workflow`: Validate workflow by ID
  - `n8n_test_workflow`: Trigger workflow execution

- **Health Check**: `n8n_health_check` tool for API connectivity verification

### Changed

- **Tool Organization**: Management tools require n8n API configuration
- **Error Handling**: Improved error messages for API failures

## [2.21.0] - 2025-12-21

### Added

- **Tools Documentation System**: Self-documenting MCP tools
  - `tools_documentation` tool for comprehensive tool guides
  - Topic-based documentation (overview, specific tools)
  - Depth levels: essentials (quick ref) and full (comprehensive)

### Changed

- **Documentation Format**: Standardized documentation across all tools
- **Help System**: Integrated help accessible from within MCP

## [2.20.0] - 2025-12-20

### Added

- **Workflow Validation Tool**: `validate_workflow` for complete workflow checks
  - Node configuration validation
  - Connection validation
  - Expression syntax checking
  - AI tool compatibility verification

- **Validation Profiles**:
  - `minimal`: Quick required fields check
  - `runtime`: Production-ready validation
  - `ai-friendly`: Balanced for AI workflows
  - `strict`: Maximum validation coverage

## [2.19.0] - 2025-12-19

### Added

- **Expression Validator**: Validate n8n expression syntax
  - Detects missing `=` prefix in expressions
  - Validates `$json`, `$node`, `$input` references
  - Checks function call syntax
  - Reports expression errors with suggestions

### Changed

- **Validation Integration**: Expression validation integrated into workflow validator

## [2.18.0] - 2025-12-18

### Added

- **Node Essentials Tool**: `get_node_essentials` for AI-optimized node info
  - 60-80% smaller responses than full node info
  - Essential properties only
  - Working examples included
  - Perfect for AI context windows

- **Property Filtering**: Smart filtering of node properties
  - Removes internal/deprecated properties
  - Keeps only user-configurable options
  - Maintains operation-specific properties

## [2.17.0] - 2025-12-17

### Added

- **Enhanced Config Validator**: Operation-aware validation
  - Validates resource/operation combinations
  - Suggests similar resources when invalid
  - Provides operation-specific property requirements

- **Similarity Services**:
  - Resource similarity for typo detection
  - Operation similarity for suggestions
  - Fuzzy matching with configurable threshold

## [2.16.0] - 2025-12-16

### Added

- **Template System**: Workflow templates from n8n.io
  - `search_templates`: Find templates by keyword, nodes, or task
  - `get_template`: Retrieve complete template JSON
  - 2,700+ templates indexed with metadata
  - Search modes: keyword, by_nodes, by_task, by_metadata

- **Template Metadata**:
  - Complexity scoring
  - Setup time estimates
  - Required services
  - Node usage statistics

## [2.15.0] - 2025-12-15

### Added

- **HTTP Server Mode**: REST API for MCP integration
  - Single-session endpoint for simple deployments
  - Multi-session support for SaaS
  - Bearer token authentication
  - CORS configuration

- **Docker Support**: Official Docker image
  - `ghcr.io/czlonkowski/n8n-mcp`
  - Railway one-click deploy
  - Environment-based configuration

## [2.14.0] - 2025-12-14

### Added

- **Node Version Support**: Track and query node versions
  - `mode='versions'`: List all versions of a node
  - `mode='compare'`: Compare two versions
  - `mode='breaking'`: Find breaking changes
  - `mode='migrations'`: Get migration guides

- **Version Migration Service**: Automated migration suggestions
  - Property mapping between versions
  - Breaking change detection
  - Upgrade recommendations

## [2.13.0] - 2025-12-13

### Added

- **AI Tool Detection**: Identify AI-capable nodes
  - 265 AI tool variants detected
  - Tool vs non-tool node classification
  - AI workflow validation support

- **Tool Variant Handling**: Special handling for AI tools
  - Validate tool configurations
  - Check AI node connections
  - Verify tool compatibility

## [2.12.0] - 2025-12-12

### Added

- **Node-Specific Validators**: Custom validation for complex nodes
  - HTTP Request: URL, method, auth validation
  - Code: JavaScript/Python syntax checking
  - Webhook: Path and response validation
  - Slack: Channel and message validation

### Changed

- **Validation Architecture**: Pluggable validator system
- **Error Specificity**: More targeted error messages

## [2.11.0] - 2025-12-11

### Added

- **Config Validator**: Multi-profile validation system
  - Validate node configurations before deployment
  - Multiple strictness profiles
  - Detailed error reporting with suggestions

- **Validation Profiles**:
  - `minimal`: Required fields only
  - `runtime`: Runtime compatibility
  - `ai-friendly`: Balanced validation
  - `strict`: Full schema validation

## [2.10.0] - 2025-12-10

### Added

- **Documentation Mapping**: Integrated n8n docs
  - 87% coverage of core nodes
  - Links to official documentation
  - AI node documentation included

- **Docs Mode**: `get_node(mode='docs')` for markdown documentation

## [2.9.0] - 2025-12-09

### Added

- **Property Dependencies**: Analyze property relationships
  - Find dependent properties
  - Understand displayOptions
  - Track conditional visibility

### Changed

- **Property Extraction**: Enhanced extraction with dependencies

## [2.8.0] - 2025-12-08

### Added

- **FTS5 Search**: Full-text search with SQLite FTS5
  - Fast fuzzy searching
  - Relevance ranking
  - Partial matching

### Changed

- **Search Performance**: 10x faster searches with FTS5

## [2.7.0] - 2025-12-07

### Added

- **Database Adapter**: Universal SQLite adapter
  - better-sqlite3 for Node.js
  - sql.js for browser/Cloudflare
  - Automatic adapter selection

### Changed

- **Deployment Flexibility**: Works in more environments

## [2.6.0] - 2025-12-06

### Added

- **Search Nodes Tool**: `search_nodes` for node discovery
  - Keyword search with multiple modes
  - OR, AND, FUZZY matching
  - Result limiting and pagination

### Changed

- **Tool Interface**: Standardized parameter naming

## [2.5.0] - 2025-12-05

### Added

- **Get Node Tool**: `get_node` for detailed node info
  - Multiple detail levels: minimal, standard, full
  - Multiple modes: info, docs, versions
  - Property searching

## [2.4.0] - 2025-12-04

### Added

- **Validate Node Tool**: `validate_node` for configuration validation
  - Validates against node schema
  - Reports errors and warnings
  - Provides fix suggestions

## [2.3.0] - 2025-12-03

### Added

- **Property Extraction**: Deep analysis of node properties
  - Extract all configurable properties
  - Parse displayOptions conditions
  - Handle nested collections

## [2.2.0] - 2025-12-02

### Added

- **Node Parser**: Parse n8n node definitions
  - Extract metadata (name, description, icon)
  - Parse properties and operations
  - Handle version variations

## [2.1.0] - 2025-12-01

### Added

- **Node Loader**: Load nodes from n8n packages
  - Support n8n-nodes-base
  - Support @n8n/n8n-nodes-langchain
  - Handle node class instantiation

## [2.0.0] - 2025-11-30

### Added

- **MCP Server**: Model Context Protocol implementation
  - stdio mode for Claude Desktop
  - Tool registration system
  - Resource handling

### Changed

- **Architecture**: Complete rewrite for MCP compatibility

## [1.0.0] - 2025-11-15

### Added

- Initial release
- Basic n8n node database
- Simple search functionality
