<!-- intent-skills:start -->
## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:
- Run `pnpm exec intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm exec intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

## Code comments

Code itself is the best comment: if code needs comments, refactor naming or structure instead. Do not add code or doc comments unless the user permits it.

## Protected directories

`src/components/ui/` contains third-party UI library components. Do not modify, reformat, or delete any files under `src/components/ui/` unless explicitly requested by the user.

## Forms

Manage all forms—including list search and filter forms—with React Hook Form and Zod (`react-hook-form` + `@hookform/resolvers/zod`), register fields using `<Controller>` from `react-hook-form`, and sync list search, filter, and pagination state with URL query params via TanStack Router (`validateSearch`).

## Agent skills

### Issue tracker

Issues and specs are tracked as GitHub Issues via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five canonical triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.
