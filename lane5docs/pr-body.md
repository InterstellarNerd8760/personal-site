Lane 5: one verified command doc + practice-run checklist (docs only)

Adds `docs/COMMANDS.md` — every command that actually exists on the current build (dev.4.4.5), each one executed and verified — and `docs/PRACTICE-RUN-CHECKLIST.md`, an ordered pre-game checklist stating what to do, in what order, and from where (Exaroton dashboard, server console, in-game op, K panel, Aaron's J panel). The old command docs (COMMANDS-1.20.1, COMMANDS-CHEATSHEET, GAMEMAKER*, K-CONSOLE, WEEKEND-REHEARSAL) are marked superseded, not deleted.

## Verification

Local Forge 1.20.1-47.4.28 server with the committed dev.4.4.5 capitol jars, the `packs/1.20.1` datapack, Gamemaker-V11, CustomNPCs and copper-age-backport. Full method and sanitized log excerpt: `docs/evidence/1.20.1/command-verification.md`.

- All **414** datapack functions executed via console (`hg` 309, `hgc` 55, `hgl` 22, `hgsetup` 28): 0 unknown.
- All 4 capitol mod commands (`/capitolbedrock` dryrun/run/stop/status, `/capitolv8` + confirm, `/capitoltp`, `/capitolwatch`) executed as an in-game staff player (they are hidden from the console on dev.4.4.5).
- Aaron's V11 `/m`, `/wt`, `/p`, `/wipe` trees confirmed server-side and executed.
- Documented but not on this build (flagged, not removed): `capitol_staff:menu`, `hg:practice/start`, `hgarena:border/menu`, `hgarena:mesh/start|status|stop`.
- Operational finding: without CustomNPCs and copper-age-backport, 36 functions (`hg:npc/*`, `hg:prep/slot/s1–s24`) silently fail to load.

Notes: base is `dev4.4-sounds-border` (stacked on #61). The checklist reflects all lane PRs as of this head: #62 gamemaker (mob policy, Aaron warnings), #63 bedrock (disk-chunk scan, `hg.mesh_keep` markers), #65 loot (auto-adopt/restock), #66 border (K-panel Border section on dev.4.4.6/protocol 10, server+client upgrade steps, Oculus shader spot-check, `hgarena` draft functions marked not needed, vanilla square border as backstop). GitHub Actions cannot start on any PR here (account billing), so verification is local-only.
