from pathlib import Path

REPO = Path("/tmp/hoplite/repo-repo_1481541003")

BANNERS = {
    "docs/COMMANDS-1.20.1.md": "> **Superseded** — these listings describe the four-slot prototype datapack and pre-dev.4.4 behavior. For the verified current-build command list see [COMMANDS.md](COMMANDS.md) and the [practice-run checklist](PRACTICE-RUN-CHECKLIST.md).",
    "docs/COMMANDS-CHEATSHEET.md": "> **Superseded** — every command here is re-verified and consolidated in [COMMANDS.md](COMMANDS.md); ordered setup lives in [PRACTICE-RUN-CHECKLIST.md](PRACTICE-RUN-CHECKLIST.md).",
    "docs/GAMEMAKER.md": "> **Command listings superseded** by the verified [COMMANDS.md](COMMANDS.md).",
    "docs/GAMEMAKER-ARENA-SETUP.md": "> **Command listings superseded** by the verified [COMMANDS.md](COMMANDS.md); ordered setup steps live in [PRACTICE-RUN-CHECKLIST.md](PRACTICE-RUN-CHECKLIST.md).",
    "docs/GAMEMAKER-REHEARSAL.md": "> **Command listings superseded** by the verified [COMMANDS.md](COMMANDS.md).",
    "docs/GAMEMAKER-NATURAL-EVENTS.md": "> **Command listings superseded** by the verified [COMMANDS.md](COMMANDS.md).",
    "docs/GAMEMAKER-EVENT-OWNERSHIP.md": "> **Command listings superseded** by the verified [COMMANDS.md](COMMANDS.md).",
    "docs/K-CONSOLE.md": "> **Typed fallbacks superseded** by the verified [COMMANDS.md](COMMANDS.md). The K panel reference below (map, mutts, weather behavior) remains current.",
    "docs/WEEKEND-REHEARSAL.md": "> **Setup ordering superseded** by [PRACTICE-RUN-CHECKLIST.md](PRACTICE-RUN-CHECKLIST.md); commands by [COMMANDS.md](COMMANDS.md). The individual rehearsal tests below remain useful.",
}

for rel, banner in BANNERS.items():
    p = REPO / rel
    if not p.exists():
        print("skip missing", rel)
        continue
    text = p.read_text()
    if text.startswith("> **Superseded") or text.startswith("> **Command listings superseded") or text.startswith("> **Typed fallbacks superseded") or text.startswith("> **Setup ordering superseded"):
        print("already", rel)
        continue
    p.write_text(banner + "\n\n" + text)
    print("bannered", rel)
