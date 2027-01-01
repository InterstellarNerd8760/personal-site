# Command verification — dev.4.4.5 (2027-01-01)

Method: local Forge 1.20.1-47.4.28 server (`--installServer`, Java 17) with the committed jars `capitol-broadcast-0.1.0-dev.4.4.5.jar` and `capitol-gamemaker-0.1.0-dev.4.4.5.jar` (from `modpack/custom/client/`, committed in the dev.4.4.5 commit), `Gamemaker-V11.jar`, CustomNPCs (Modrinth `customnpcs-unofficial` 1.20.1.20260227) and copper-age-backport (Modrinth 1.20.1-0.1.5.1-pre), plus the `packs/1.20.1` datapack zipped into `world/datapacks`. Console commands ran over RCON; player-locked commands ran as a headless offline-mode client (`StaffBot`, `hg.staff` tag + OP).

## Results

- Datapack: **414 functions** (hg 309, hgc 55, hgl 22, hgsetup 28). Every one executed via `function <id>`: 276 ran ("Executed N command(s)"), 138 returned 0 (normal precondition refusal on an empty flat world), **0 unknown**.
- Control: `function hg:bogus_test` → "Unknown function hg:bogus_test" (proves the error format). `function hg:status` → "Executed 8 command(s) from function 'hg:status'".
- Trigger objectives exist: `hg.join`, `hg.leave`, `hg.queue`, `hg.control` (`hg.queue` enabled for players and `hg.control` for staff in `hg:tick`; `hg.join` in `hg:game/tick`).
- Mod commands, typed as the staff bot (the console sees "Unknown or incomplete command" because the requirement needs a player entity):
  - `/capitolbedrock status` → `[Bedrock] Idle.`
  - `/capitolbedrock dryrun` → `[Bedrock] No registered arena (HG CENTER) or radius.`
  - `/capitolbedrock stop` → `[Bedrock] Nothing running.`
  - `/capitoltp 0 0` → `[HG] Teleported to 0, -60, 0.`
  - `/capitolwatch <uuid>` → `[HG] That tribute is not alive or not online.`
  - `/capitolv8 stop` → review text ("Release time and weather locks …"); without V11: `[Gamemaker] Aaron's Gamemaker mod is unavailable on this server.`
- Aaron's V11 legacy trees (from console `help`): `/m wipe`, `/m list`, `/m kill <target>`, `/m <type> <count> <targetMode> (<pos>|<player>|at|behind)`; `/wt <action> [<cycle>]`; `/p <effect> <count> (<pos>|<player>|at|on)`; `/wipe`. Executed as the staff bot: `/m list` → "Active Mutts: None"; `/wt clear` and `/wipe` OK.
- Documented but not found on this build: `capitol_staff:menu`, `hg:practice/start`, `hgarena:border/menu`, `hgarena:mesh/start|status|stop` (draft/optional packs not present in `packs/1.20.1`).
- Without CustomNPCs and copper-age-backport, 36 datapack functions fail to load (all `hg:npc/*` and all 24 `hg:prep/slot/s1–s24`): `customnpcs:customnpc` and `waxed_copper_door` (a 1.21 block) are missing. With both mods: 0 load failures.
- Version caveat: copper-age-backport was tested at 0.1.5.1-pre (live lock pins 0.1.4) and CustomNPCs as the Modrinth unofficial port; both register the ids the datapack needs. Verify the exact live-server builds during the practice run.
