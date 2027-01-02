# Practice-run checklist

For the full-dress practice run on a **copy of the live world** (never the live Exaroton world). Ordered; each step says what to do and **from where**: Dashboard = Exaroton dashboard, Console = server console (no leading slash), K = in-game Gamemaker K panel, Op = in-game operator, Aaron = Aaron's Gamemaker panel (key J).

Build basis: dev.4.4.5 (`dev4.4-sounds-border`); the border work in PR #66 lands as jars **0.1.0-dev.4.4.6** (network protocol 10) — every server and client must move to dev.4.4.6 together, or border clients see a chat warning. Steps marked **[pending PR #62/#63/#65/#66]** describe the post-merge behavior.

## A. Before anyone joins

1. **Back up the world copy** — Dashboard. Full archive before any step below.
2. **Update the server jar to dev.4.4.6** — Dashboard: the owner replaces the Capitol jars on Exaroton with the 0.1.0-dev.4.4.6 build **[pending PR #66 merge]**.
3. **Start the server early and read the startup log** — Dashboard. Confirm Forge 47.4.x, dev.4.4.6 Capitol jars, Gamemaker-V11, CustomNPCs, copper-age-backport, and *no* datapack function load failures.
4. **Update every client to dev.4.4.6** — Op, on each player and staff client: confirm the border renders and **no version-mismatch chat warning appears** (older capitol-broadcast clients get a chat warning on dev.4.4.6 servers).
5. **Oculus shader spot-check** — one Gamemaker machine with Oculus shaders enabled should verify the border wall renders correctly before filming. Not verifiable in this sandbox — needs a real client with shaders.
6. **Check datapack state** — Console: `datapack list` (one HG pack), `function hg:status`, `scoreboard players get #phase hg.sys` (must be 0 = idle).
7. **Clear the previous round** — Console: `function hg:reset`, then `function hg:npc/clear` for old district labels. Back up first; inventories are not restored.
8. **Bedrock layer (one-time, pre-event)** — Op, in game: `/capitolbedrock dryrun`, then `/capitolbedrock run` within 15 minutes. Only while idle (phase 0); holes are logged to `logs/capitolbedrock-holes.txt`. On dev.4.4.5 this cannot be typed from the console — **[pending PR #63]**, which also makes console use possible and gates it during countdown/active phases. **[PR #63 at 345620f]** the dryrun first scans every arena chunk on disk for pedestal, prep, cache and `hg.mesh_keep` markers, so it may take a while — plan for it; `run` reuses that scan and must follow within the 15-minute window. Player builds made only of natural blocks (plain stone etc.) are **not** detected: protect them beforehand by placing an `hg.mesh_keep` marker (protects a 24-block radius) or run the mesh before building.
9. **Register loot caches** — Op, standing at each chest: `/execute positioned X Y Z run function hgl:register/cornucopia|surface|suba`, then `hgl:seal/…`. Registering is all staff need to do for the practice run; per-round restock is automatic **[pending PR #65: adopt and restock become fully automatic at start — no separate command]**.

## B. Arena and staff setup

10. **Scan the arena** — K → Setup → **Scan arena**; review "Roster: N of 24 pads", then **Confirm setup**. Stands are removed automatically on success. Fallback cleanup: `function hgsetup:remove_stands` — Console.
11. **Extra displays and speakers** (optional) — Op: place `HG FALLEN` / `HG SPEAKER` stands, then `function hgsetup:fallen_spots` / `function hgsetup:speakers`.
12. **Assign roles before the lobby opens** — Op/Console: Gamemakers `/execute as NAME run function hg:role/staff` **plus** `/op NAME` (the panel without OP grants nothing); Peacekeepers `/tag NAME add hg.peacekeeper`; cameras `hg:role/camera`. Check voice-chat and K/J keybinds on every staff client.
13. **Audio** — Op: `function hg:presentation/pack` (or `hg:presentation/broadcast` for approved private audio, set while idle); `function hgc:audio/test_all` to sound-check everyone. Listen for seal, anthem, gong, cannon and Fallen captions on a clean client, including one player outside render distance. On the countdown: it ticks throughout the whole 60 seconds (display advances every second), with the per-second tick cue and Georgia K voice lines on each of the final ten seconds, then the gong — not silence until 10.
14. **Countdown and mode** — Console: `function hg:countdown/production`, then verify `scoreboard players get #launch_seconds hg.sys` (60) and `#practice hg.sys` (0). Expect ticks the entire countdown with voice lines toward the end.
15. **Mob spawning off** — Console: `gamerule doMobSpawning` must report `false` (arena build turns it off and teardown restores it; deliberate Gamemaker spawns — wolf waves, `/summon` — still work) **[pending PR #62]**.
16. **Border ready, vanilla backstop set** — K → Border: confirm the section opens (ON/OFF, animated Shrink, Cancel, Reset, presets 600/750 — 600 is the default start diameter) **[pending PR #66]**. Keep the vanilla square `/worldborder` configured as the backstop outside the arena. Enable the border only after launch.
17. **Stop all previews** — Op: `function hgc:stop` — before the lobby fills.

## C. Intake

18. **Open intake** — Op: `function hg:staging/open` (status: `hg:staging/status`).
19. **Tributes join** — players type `/trigger hg.join` (or Op: `/execute as NAME at @s run function hg:admin/join`). Confirm prep-room signs and uniforms.
20. **Move to prep rooms / pedestals** — with prep markers they teleport automatically; otherwise staff escort. Run the physical elevators; confirm every tribute on their pedestal.

## D. Launch and live play

21. **Start** — K → **Start** (or Op: `function hg:start`). 60-second countdown; leaving the pedestal box during countdown eliminates.
22. **After the gong** — Op: confirm Survival mode, then turn the border **ON** from K → Border and start the animated Shrink (presets 600/750; the typed `function hg:border/shrink` remains the datapack fallback). Server enforcement clamps tributes back to the rim; staff, camera, creative and spectator players are exempt. Do **not** touch the vanilla square `/worldborder` (backstop only).
23. **During play** — K panel / Aaron's J panel for mutts, weather and spectating; typed fallback `/capitolv8 <preset> …` then `confirm <token>`. Tracker Jackers via K → Arena Effects. Deaths, cannons, night Fallen broadcasts and victory checks are automatic; `hg:fallen/show` only for a manual rerun. **Aaron's `/wt` can hold a time/weather lock on the whole Overworld** — make locks deliberate and release them with the K panel **Stop override** or `/capitolv8 stop`; **`/wipe` is destructive** (clears active mutts *and* weather/time overrides at once — use only when both are meant to go).
24. **Feast** — Op: `/execute in minecraft:overworld run function hgl:round/feast` when the Cornucopia cache has been opened and emptied. Hazards off: `function hg:hazards/stop`.

## E. After the run

25. Record the winner, `function hgc:stop`, preserve recordings/logs, back up — Dashboard.
26. `function hg:reset` — Console. K → Border → **Reset** restores the circular border; the datapack fallback restores radius 500. Remove temporary OP/staff access. Teardown of a registered arena restores `doMobSpawning` **[pending PR #62]**.
