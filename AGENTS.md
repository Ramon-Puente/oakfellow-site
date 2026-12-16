# Agent instructions

Start every session by reading [docs/HANDOFF.md](docs/HANDOFF.md). It has the current status, the next
task and the rules that carry over between sessions. Update it at the end of a session.

- The project brief is `.tmp/brief.md` (local only). Work phase by phase and stop for review after each.
- Never commit, push, deploy, change DNS or activate marketing emails without the owner's explicit
  approval in the current session.
- Never ask for secrets in chat or write them to tracked files. They belong in `.env` / `.dev.vars`
  (git-ignored) or in Cloudflare.
- Before finishing: `npm test`, `npm run check` and `npm run build` must pass.
