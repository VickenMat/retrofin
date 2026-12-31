# Repository conventions

- RetroFin is exclusively a Jellyfin Custom CSS theme. Each complete theme must install with one CSS import. Preserve older applications and services as development references. The product relies only on native Jellyfin Web and static public theme assets.
- Use TypeScript with strict checking, semantic HTML and CSS custom properties for visual tokens.
- Keep media data, browsing state, viewer behavior and rendering in separate modules.
- Treat all eventual server metadata and artwork as untrusted. Render text as text, never HTML.
- Do not include copyrighted retail cover scans or real API keys.
- Respect keyboard use and reduced motion. Animations need a static path.
- Run `npm run css:verify-visual` when changing the Video Store preview. The staging command enforces the comparison against RC4 for hosted and offline CSS.

## Development workflow

The project owner sets product direction, makes design decisions and reviews the application. Codex handles routine software development operations.

For every development assignment:

1. Inspect the current repository status, branch, recent commits and uncommitted changes.
2. Verify that the correct development branch is active.
3. Create an appropriate feature branch when required.
4. Use separate Git worktrees for parallel development assignments.
5. Never overwrite or discard existing user changes.
6. Read existing architecture and design documentation before implementation.
7. Implement the requested changes incrementally.
8. Run all relevant automated tests.
9. Run TypeScript checks, linting and production builds where configured.
10. Perform browser-based testing when available.
11. Check for regressions, security issues and performance degradation.
12. Update relevant documentation.
13. Review the Git diff before committing.
14. Verify that secrets, private artwork, local references, caches and unnecessary build artifacts are excluded.
15. Create meaningful conventional commits.
16. Push the completed feature branch to GitHub.
17. Report the branch, commit hashes, test results, build results, performance changes and unresolved issues.
18. Provide instructions for launching and reviewing the updated application.

Do not ask the owner to perform routine Git operations, dependency installation, testing or builds when Codex can perform them directly. If authentication, permissions or another blocker prevents an operation, request only the minimum necessary intervention.

Never force-push, delete branches, discard changes, merge into `main`, publish releases or modify a production Jellyfin installation without explicit approval. Keep visual redesign feature branches unmerged until the owner approves the design.
