# Practice-run checklist

For the full-dress practice run on a **copy of the live world** (never the live Exaroton world). Ordered; each step says what to do and **from where**: Dashboard = Exaroton dashboard, Console = server console (no leading slash), K = in-game Gamemaker K panel, Op = in-game operator, Aaron = Aaron's Gamemaker panel (key J).

Build basis: dev.4.4.5 (`dev4.4-sounds-border`). Pending lane PRs (#63 bedrock, #65 loot, #66 border) will simplify the steps marked **[pending]**.

## A. Before anyone joins

1. **Back up the world copy** — Dashboard. Full archive before any step below.
2. **Start the server early and read the startup log** — Dashboard. Confirm Forge 47.4.x, dev.4.4.5 Capitol jars, Gamemaker-V11, CustomNPCs, copper-age-backport, and *no* datapack function load failures.
3. **Check datapack state** — Console: `datapack list` (one HG pack), `function hg:status`, `scoreboard players get #phase hg.sys` (must be 0 = idle).
4. **Clear the previous round** — Console: `function hg:reset`, then `function hg:npc/clear` for old district labels. Back up first; inventories are not restored.
5. **Bedrock layer (one-time, pre-event)** — Op, in game: `/capitolbedrock dryrun`, read the report, then `/capitolbedrock run` within 15 minutes. Only while idle (phase 0); holes are logged to `logs/capitolbedrock-holes.txt`. On dev.4.4.5 this cannot be typed from the console — **[pending PR #63]**, which also makes console use possible and gates it during countdown/active phases.
6. **Register loot caches** — Op, standing at each chest: `/execute positioned X Y Z run function hgl:register/cornucopia|surface|suba`, then `hgl:seal/…`. Registering is all staff need to do for the practice run; per-round restock is automatic **[pending PR #65: adopt and restock become fully automatic at start — no separate command]**.

## B. Arena and staff setup

7. **Scan the arena** — K → Setup → **Scan arena**; review "Roster: N of 24 pads", then **Confirm setup**. Stands are removed automatically on success. Fallback cleanup: `function hgsetup:remove_stands` — Console.
8. **Extra displays and speakers** (optional) — Op: place `HG FALLEN` / `HG SPEAKER` stands, then `function hgsetup:fallen_spots` / `function hgsetup:speakers`.
9. **Assign roles before the lobby opens** — Op/Console: Gamemakers `/execute as NAME run function hg:role/staff` **plus** `/op NAME` (the panel without OP grants nothing); Peacekeepers `/tag NAME add hg.peacekeeper`; cameras `hg:role/camera`. Check voice-chat and K/J keybinds on every staff client.
10. **Audio** — Op: `function hg:presentation/pack` (or `hg:presentation/broadcast` for approved private audio, set while idle); `function hgc:audio/test_all` to sound-check everyone. Listen for seal, anthem, gong, cannon and Fallen captions on a clean client, including one player outside render distance.
11. **Countdown and mode** — Console: `function hg:countdown/production`, then verify `scoreboard players get #launch_seconds hg.sys` (60) and `#practice hg.sys` (0).
12. **Mob spawning off** — Console: `gamerule doMobSpawning` must report `false` (arena build turns it off and teardown restores it; deliberate Gamemaker spawns — wolf waves, `/summon` — still work) **[pending PR #62]**.
13. **Stop all previews** — Op: `function hgc:stop` — before the lobby fills.

## C. Intake

14. **Open intake** — Op: `function hg:staging/open` (status: `hg:staging/status`).
15. **Tributes join** — players type `/trigger hg.join` (or Op: `/execute as NAME at @s run function hg:admin/join`). Confirm prep-room signs and uniforms.
16. **Move to prep rooms / pedestals** — with prep markers they teleport automatically; otherwise staff escort. Run the physical elevators; confirm every tribute on their pedestal.

## D. Launch and live play

17. **Start** — K → **Start** (or Op: `function hg:start`). 60-second countdown; leaving the pedestal box during countdown eliminates.
18. **After the gong** — Op: confirm Survival mode, then `function hg:border/shrink` to start border stages (or K). Do **not** touch the vanilla `/worldborder`.
19. **During play** — K panel / Aaron's J panel for mutts, weather and spectating; typed fallback `/capitolv8 <preset> …` then `confirm <token>`. Tracker Jackers via K → Arena Effects. Deaths, cannons, night Fallen broadcasts and victory checks are automatic; `hg:fallen/show` only for a manual rerun. **Aaron's `/wt` can hold a time/weather lock on the whole Overworld** — make locks deliberate and release them with the K panel **Stop override** or `/capitolv8 stop`; **`/wipe` is destructive** (clears active mutts *and* weather/time overrides at once — use only when both are meant to go).
20. **Feast** — Op: `/execute in minecraft:overworld run function hgl:round/feast` when the Cornucopia cache has been opened and emptied. Hazards off: `function hg:hazards/stop`.

## E. After the run

21. Record the winner, `function hgc:stop`, preserve recordings/logs, back up — Dashboard.
22. `function hg:reset` — Console. Border radius restores to 500 on reset; remove temporary OP/staff access. Teardown of a registered arena restores `doMobSpawning` **[pending PR #62]**.
