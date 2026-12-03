# n8n Update Process - Quick Reference

## ⚡ Recommended Fast Workflow (verified 2026-04-28)

**CRITICAL FIRST STEP**: Check existing releases to avoid version conflicts!

**n8n 3.x: the `n8n` package is no longer on npm.** n8n publishes only the node packages
(`n8n-nodes-base`, `n8n-core`, `n8n-workflow`, `@n8n/n8n-nodes-langchain`) since 3.0; the
runnable app is Docker-only and the `n8n` package's `latest` tag stayed on 2.x.
- `update:n8n` resolves the version set from `@n8n/n8n-nodes-langchain@stable`, which pins the
  other three exactly. Set `N8N_DIST_TAG=beta` (or another tag) to target a different line.
- `check:settings-drift` reads the Public API spec from the `n8n` npm package when the release
  exists there (2.x) and otherwise assembles it from the release tag `n8n@<version>` on GitHub
  (`scripts/n8n-source-spec.ts`, needs `git`). The release is found by matching the installed
  `n8n-nodes-base`/`n8n-workflow` against the package versions at each tag; it is usually one
  patch above the nodes-base number (nodes-base 3.4.2 ships in n8n 3.4.3).
- Nodes n8n removes are listed in `src/constants/removed-nodes.ts` with n8n's documented
  replacement, so validation reports `NODE_REMOVED` instead of "Unknown node type". After a
  rebuild, diff core `node_type`s against the previous DB and extend the table if n8n removed more.

**IMPORTANT: Community nodes are preserved automatically!**
- `npm run update:n8n` rebuilds the base node DB; the rebuild now skips rows where `is_community = 1`, so community nodes survive automatically (no manual backup/restore needed)
- `npm run fetch:community` upserts by default (preserves READMEs + AI summaries) — run it to refresh/add community nodes, not to recover them
- `npm run generate:docs:incremental` only processes nodes missing docs
- Use `generate:docs:readme-only` first, then `generate:docs:summary-only` with a local LLM

```bash
# 1. CHECK EXISTING RELEASES FIRST (prevents version conflicts!)
gh release list | head -5
# Look at the latest version - your new version must be higher!

# 2. Switch to main and pull
git checkout main && git pull

# 3. Check for updates (dry run)
npm run update:n8n:check

# 4. Run update and skip tests (we'll test in CI)
# The rebuild preserves community nodes automatically (is_community = 1 rows are not wiped).
yes y | npm run update:n8n

# 5. Refresh community nodes (upserts - preserves existing READMEs + AI summaries!)
npm run fetch:community
# NOTE: Default mode is now "upsert" - no deletion. Use --rebuild for clean slate.

# 6. Generate docs incrementally (only for new/missing nodes)
npm run generate:docs:readme-only              # Fetch READMEs from npm (no LLM needed)
# Then with a local LLM server running (LM Studio, vLLM, Ollama):
N8N_MCP_LLM_BASE_URL="http://YOUR_SERVER:PORT/v1" \
N8N_MCP_LLM_MODEL="your-model-name" \
node dist/scripts/generate-community-docs.js --summary-only --skip-existing-summary --llm-concurrency=11
# For vLLM with thinking models, the code auto-sends chat_template_kwargs: {enable_thinking: false}
# Context length needed: 8K minimum (README truncated to 6000 chars, output max 2000 tokens)

# 6b. Check the database size (GitHub rejects files over 100 MiB; the push fails with a bare
# "pre-receive hook declined"). The rebuild already runs VACUUM, prints the size and throws at
# 100 MiB, but fetch:community and the docs generators write rows after it, so check again:
sqlite3 data/nodes.db 'VACUUM'
ls -l data/nodes.db | awk '{ printf "%.1f MiB\n", $5 / 1048576 }'   # must be well under 100 (MiB, not MB)
# Bulk columns (nodes.properties_schema, nodes.npm_readme, node_versions.properties_schema)
# are stored gzip+base64 (#1067); `node dist/scripts/rebuild.js` rewrites any plain rows.

# 7. Create feature branch
git checkout -b update/n8n-X.X.X

# 8. Update version in package.json (must be HIGHER than latest release!)
# Edit: "version": "2.XX.X" (not the version from the release list!)

# 9. Update CHANGELOG.md
# - Change version number to match package.json
# - Update date to today
# - Update dependency versions
# - Include community node refresh counts

# 10. Update README badge and node counts
# Edit line 8: Change n8n version badge to new n8n version
# Update total node count in description (core + community)

# 11. Commit and push
git add -A
git commit -m "chore: update n8n to X.X.X and bump version to 2.XX.X

- Updated n8n from X.X.X to X.X.X
- Updated n8n-core from X.X.X to X.X.X
- Updated n8n-workflow from X.X.X to X.X.X
- Updated @n8n/n8n-nodes-langchain from X.X.X to X.X.X
- Rebuilt node database with XXX nodes (XXX from n8n-nodes-base, XXX from @n8n/n8n-nodes-langchain)
- Refreshed community nodes (XXX verified + XXX npm)
- Updated README badge with new n8n version and node counts
- Updated CHANGELOG with dependency changes

Conceived by Romuald Członkowski - https://www.aiadvisors.pl/en

🤖 Generated with [Claude Code](https://claude.com/claude-code)

Co-Authored-By: Claude <noreply@anthropic.com>"

git push -u origin update/n8n-X.X.X

# 12. Create PR
gh pr create --title "chore: update n8n to X.X.X" --body "Updates n8n and all related dependencies to the latest versions..."

# 13. After PR is merged, verify release triggered
gh release list | head -1
# If the new version appears, you're done!
# If not, the version might have already been released - bump version again and create new PR
```

### Why This Workflow?

✅ **Fast**: Skip local tests (2-3 min saved) - CI runs them anyway
✅ **Safe**: Unit tests in CI verify compatibility
✅ **Clean**: All changes in one PR with proper tracking
✅ **Automatic**: Release workflow triggers on merge if version is new

### Common Issues

**Problem**: Release workflow doesn't trigger after merge
**Cause**: Version number was already released (check `gh release list`)
**Solution**: Create new PR bumping version by one patch number

**Problem**: Integration tests fail in CI with "unauthorized"
**Cause**: n8n test instance credentials expired (infrastructure issue)
**Solution**: Ignore if unit tests pass - this is not a code problem

**Problem**: CI takes 8+ minutes
**Reason**: Integration tests need live n8n instance (slow)
**Normal**: Unit tests (~2 min) + integration tests (~6 min) = ~8 min total

**Problem**: `npm run update:n8n` stops at the database rebuild with `no such module: fts5`, after a warning that better-sqlite3 was compiled against a different Node.js version
**Cause**: npm 11 skips the install scripts of packages not covered by `allowScripts`, so `npm install` does not recompile better-sqlite3 for the current Node.js and the rebuild falls back to sql.js, which has no FTS5
**Solution**: `npm rebuild better-sqlite3`, then `npm run build && npm run rebuild && npm run validate`

**Problem**: `npm run update:n8n` stops at the npm install step with `EBADPLATFORM` for a platform-specific package such as `@napi-rs/canvas-linux-arm64-musl`
**Cause**: an n8n package lists a native binary for one platform as a regular dependency instead of an optional one (n8n-nodes-base 2.46 does this for the musl builds of `@napi-rs/canvas` and `@napi-rs/image`)
**Solution**: map the package to `npm:empty-npm-package@1.0.0` in the `overrides` of `package.json`, then finish the update by hand: `npm install && npm rebuild better-sqlite3 && npm run check:settings-drift && npm run build && npm run rebuild && npm run validate`

**Problem**: `npm run fetch:community` aborts (exit 134) with `Assertion failed: (env) != nullptr` in `RemoveEnvironmentCleanupHook`, while fetching or saving nodes
**Cause**: better-sqlite3 11.10 crashes in a statement destructor during garbage collection under Node.js 24.21. Forcing sql.js does not help: the community fetch writes to FTS5-indexed tables, which sql.js lacks
**Solution**: run the community fetch and the docs generators under Node.js 22, then recompile for the default Node.js. The fetch upserts, so re-running it after an abort is safe; check `sqlite3 data/nodes.db 'pragma integrity_check'` first
```bash
PATH=/opt/homebrew/opt/node@22/bin:$PATH npm rebuild better-sqlite3
PATH=/opt/homebrew/opt/node@22/bin:$PATH node dist/scripts/fetch-community-nodes.js
# generate-community-docs.js runs the same way
npm rebuild better-sqlite3   # back to the default Node.js
```

**Problem**: `generate:docs:readme-only` exits with code 1
**Reason**: Some packages have no README anywhere (the fetch reads the tarball when the registry metadata has none) or are no longer on npm
**Normal**: A few failed fetches are expected; check the "With README" count instead of the exit code

## Quick One-Command Update

For a complete update with tests and publish preparation:

```bash
npm run update:all
```

This single command will:
1. ✅ Check for n8n updates and ask for confirmation
2. ✅ Update all n8n dependencies to latest compatible versions
3. ✅ Run all ~5,418 tests (~4,661 unit + ~757 integration)
4. ✅ Validate critical nodes
5. ✅ Build the project
6. ✅ Bump the version
7. ✅ Update README badges
8. ✅ Prepare everything for npm publish
9. ✅ Create a comprehensive commit

## Manual Steps (if needed)

### Quick Steps to Update n8n

```bash
# 1. Update n8n dependencies automatically
npm run update:n8n

# 2. Run tests
npm test

# 3. Validate the update
npm run validate

# 4. Build
npm run build

# 5. Bump version
npm version patch

# 6. Update README badges manually
# - Update version badge
# - Update n8n version badge

# 7. Commit and push
git add -A
git commit -m "chore: update n8n to vX.X.X

- Updated n8n from X.X.X to X.X.X
- Updated n8n-core from X.X.X to X.X.X
- Updated n8n-workflow from X.X.X to X.X.X
- Updated @n8n/n8n-nodes-langchain from X.X.X to X.X.X
- Rebuilt node database with XXX nodes
- Sanitized XXX workflow templates (if present)
- All ~5,418 tests passing (~4,661 unit, ~757 integration)
- All validation tests passing

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>"
git push origin main
```

## What the Commands Do

### `npm run update:all`
This comprehensive command:
1. Checks current branch and git status
2. Shows current versions and checks for updates
3. Updates all n8n dependencies to compatible versions
4. **Runs the complete test suite** (NEW!)
5. Validates critical nodes
6. Builds the project
7. Bumps the patch version
8. Updates version badges in README
9. Creates a detailed commit with all changes
10. Provides next steps for GitHub release and npm publish

### `npm run update:n8n`
This command:
1. Checks for the latest n8n version
2. Updates n8n and all its required dependencies (n8n-core, n8n-workflow, @n8n/n8n-nodes-langchain)
3. Runs `npm install` to update package-lock.json
4. Automatically rebuilds the node database
5. Sanitizes any workflow templates to remove API tokens
6. Shows you exactly what versions were updated

### `npm run validate`
- Validates critical nodes (httpRequest, code, slack, agent)
- Shows database statistics
- Confirms everything is working correctly

### `npm test`
- Runs ~5,418 tests
- Unit tests: ~4,661 tests across ~140 files
- Integration tests: ~757 tests across ~56 files
- Must pass before publishing!

## Important Notes

1. **ALWAYS check existing releases first** - Use `gh release list` to see what versions are already released. Your new version must be higher!
2. **Release workflow only triggers on version CHANGE** - If you merge a PR with an already-released version (e.g., 2.22.8), the workflow won't run. You'll need to bump to a new version (e.g., 2.22.9) and create another PR.
3. **Integration test failures in CI are usually infrastructure issues** - If unit tests pass but integration tests fail with "unauthorized", this is typically because the test n8n instance credentials need updating. The code itself is fine.
4. **Skip local tests - let CI handle them** - Running tests locally adds 2-3 minutes with no benefit since CI runs them anyway. The fast workflow skips local tests.
5. **The update script is smart** - It automatically syncs all n8n dependencies to compatible versions
6. **Database rebuild is automatic** - The update script handles this for you
7. **Template sanitization is automatic** - Any API tokens in workflow templates are replaced with placeholders
8. **Docker image builds automatically** - Pushing to GitHub triggers the workflow

## GitHub Push Protection

As of July 2025, GitHub's push protection may block database pushes if they contain API tokens in workflow templates. Our rebuild process now automatically sanitizes these tokens, but if you encounter push protection errors:

1. Make sure you've run the latest rebuild with `npm run rebuild`
2. Verify sanitization with `npm run sanitize:templates`
3. If push is still blocked, use the GitHub web interface to review and allow the push

## Time Estimate

### Fast Workflow (Recommended)
- Local work: ~2-3 minutes
  - npm install and database rebuild: ~2-3 minutes
  - File edits (CHANGELOG, README, package.json): ~30 seconds
  - Git operations (commit, push, create PR): ~30 seconds
- CI testing after PR creation: ~8-10 minutes (runs automatically)
  - Unit tests: ~2 minutes
  - Integration tests: ~6 minutes (may fail with infrastructure issues - ignore if unit tests pass)
  - Other checks: ~1 minute

**Total hands-on time: ~3 minutes** (then wait for CI)

### Full Workflow with Local Tests
- Total time: ~5-7 minutes
- Test suite: ~2.5 minutes
- npm install and database rebuild: ~2-3 minutes
- The rest: seconds

**Note**: The fast workflow is recommended since CI runs the same tests anyway.

## Troubleshooting

If tests fail:
1. Check the test output for specific failures
2. Run `npm run test:unit` or `npm run test:integration` separately
3. Fix any issues before proceeding with the update

If validation fails:
1. Check the error message - usually it's a node type reference issue
2. The update script handles most compatibility issues automatically
3. If needed, check the GitHub Actions logs for the dependency update workflow

## Alternative: Check First
To see what would be updated without making changes:
```bash
npm run update:n8n:check
```

This shows you the available updates without modifying anything.

## Publishing to npm

After updating:
```bash
# Prepare for publish (runs tests automatically)
npm run prepare:publish

# Follow the instructions to publish with OTP
cd npm-publish-temp
npm publish --otp=YOUR_OTP_CODE
```

## Creating a GitHub Release

After pushing:
```bash
gh release create vX.X.X --title "vX.X.X" --notes "Updated n8n to vX.X.X"
```