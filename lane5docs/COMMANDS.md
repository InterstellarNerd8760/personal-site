# Commands — verified on the current build

Every command on this page was verified on 2027-01-01 against build **dev.4.4.5** (`dev4.4-sounds-border`): a local Forge 1.20.1-47.4.28 server running the committed `capitol-broadcast` and `capitol-gamemaker` dev.4.4.5 jars, the `packs/1.20.1` datapack, Gamemaker-V11, CustomNPCs and copper-age-backport. Each command was executed, not just inspected — see [evidence](evidence/1.20.1/command-verification.md). This page supersedes the command listings in COMMANDS-1.20.1.md, COMMANDS-CHEATSHEET.md, the GAMEMAKER docs and K-CONSOLE.md.

Preferred order of use: **K panel first, typed commands only as fallback**. The K panel (Gamemaker map console, key **K**, from `capitol-broadcast`) covers scanning, mutts, weather, targeting, spectating and reset without typing. Aaron's Gamemaker panel uses key **J**.

## 1. Capitol mod commands (in-game staff only)

All four require the sender to be an operator **in game** with the `hg.staff` tag, in the Overworld, and not also a tribute or camera. From the **server console they are hidden on dev.4.4.5** — you get "Unknown or incomplete command" (console support for `/capitolbedrock` is proposed in PR #63).

| Command | What it does |
|---|---|
| `/capitolbedrock dryrun [centerKeep padKeep cacheKeep]` | Preview the bedrock layer (defaults 16 / 3 / 24). **Dryrun first** — required, valid 15 minutes. |
| `/capitolbedrock run` | Place the bedrock for real using the last dryrun. Refuses while a round is running or no arena is registered. |
| `/capitolbedrock stop` | Stop the current dryrun/run; placed blocks stay. |
| `/capitolbedrock status` | Idle / progress report. |
| `/capitolv8 <preset> [nearest\|distributed tribute <uuid> \| point <x> <z>]` | Queue a Gamemaker action for review. Presets: `wolf bee goat bunny spider warden parrot pig lightning fire clear rain thunder snow dawn day noon sunset dusk night midnight stop wipe`. |
| `/capitolv8 confirm <token>` | Execute the reviewed action; the token arrives with the review message. |
| `/capitoltp <x> <z>` | Safe surface teleport for staff to any arena coordinate (K map click uses this). |
| `/capitolwatch <tribute-uuid>` | Teleport above a living tribute to watch (K panel Spectate uses this). |

`/capitolv8` reports "Aaron's Gamemaker mod is unavailable on this server" when Gamemaker-V11 is not installed — the V8 presets act **through** Aaron's mod.

## 2. Aaron's Gamemaker V11 commands (server-side, staff-gated)

V11 loads on the server and registers these; `capitol-broadcast` restricts them to staff. Prefer `/capitolv8` or the K panel, which add a review/confirm step.

| Command | Verified usage |
|---|---|
| `/m list` · `/m wipe` · `/m kill <target>` · `/m <type> <count> <targetMode> (<pos>\|<player>\|at\|behind)` | Mutt control. |
| `/wt <action> [<cycle>]` | Weather/time control, e.g. `/wt clear`. |
| `/p <effect> <count> (<pos>\|<player>\|at\|on)` | Effect control. |
| `/wipe` | Clear active V8 mutts and weather/time overrides. |

Warnings: `/wt` can hold a time/weather lock on the whole Overworld (not only the arena) — release with the K panel **Stop override** or `/capitolv8 stop`. `/wipe` is destructive: it clears active mutts **and** weather/time overrides in one go.

## 3. Datapack functions (operator, `/function …`)

414 functions exist: `hg:` 309, `hgc:` 55, `hgl:` 22, `hgsetup:` 28. All were executed; none are missing. Only operator entry points are listed; the rest are internal (run automatically by tick loops) — do not type them.

### Arena setup and registration (before players arrive)

- K → Setup → **Scan arena**, review, **Confirm setup** — the normal route.
- Stand management fallbacks: `function hgsetup:remove_stands` (removes HG-named stands), `hgsetup:speakers` / `hgsetup:clear_speakers`, `hgsetup:fallen_spots` / `hgsetup:clear_fallen_spots`, `hgsetup:countdown/small|medium|large`, `hgsetup:countdown/preview` / `preview_end`.
- Missing arena center: `/execute in minecraft:overworld positioned X Y Z run function hg:arena/recover_at` (records the center only, no terrain change).
- Prep standing positions: `/execute positioned X Y Z run function hg:staging/register_prep`.
- Single pedestal move (registration only, not blocks): set `#move_slot hg.sys` to the slot number, then `/execute as OP at @s run function hg:event/move_pedestal`.
- Loot caches: `/execute positioned X Y Z run function hgl:register/cornucopia|surface|suba`, seal with `hgl:seal/cornucopia|surface|suba`; `hgl:round/adopt` authorises per-round restock (**[pending PR #65]**: adopt and restock become automatic at start). Status: `hgl:status`, `hgl:round/check`.

### Match control

- Open intake: `function hg:staging/open` (status: `hg:staging/status`).
- Start: K panel **Start** or `function hg:start` (same as `hg:game/start`). Stuck tribute rescue: `/execute as PLAYER at @s run function hg:staging/rescue`.
- Circular border **[PR #66, dev.4.4.6]**: runs entirely from the K panel's **Border** section — ON/OFF, animated Shrink, Cancel, Reset, and presets of 600 (default start diameter) and 750. The typed fallback `function hg:border/shrink` still cycles datapack border stages (500 → 375 → 250 → 125 → 50 radius; reset restores 500) — prefer the K panel. Server enforcement clamps tributes back to the rim during a live match; staff, camera, creative and spectator players are exempt. Never touch the vanilla square `/worldborder` — it stays configured only as the backstop.
- Feast: `/execute in minecraft:overworld run function hgl:round/feast` (needs an opened, empty, round-managed Cornucopia cache).
- Hazards: `function hg:hazards/stop` (status: `hg:hazards/status`).
- Manual enrollment: `/execute as PLAYER at @s run function hg:admin/join`; announcement: `hg:admin/announce`.
- Death test: `/execute as PLAYER at @s run function hg:test/death` (testing only, never during the event).
- Next round: `function hg:reset` (clears the roster; back up first — inventories are not restored).

### Fallen / ceremony / audio

- Fallen: `function hg:fallen/show` (the night transition runs automatically). Stop presentation: `function hgc:stop`.
- Previews (before the lobby fills only): `hgc:preview`, `hgc:demo`, `hgc:demo_full`, `hgc:demo_empty`; enlist a viewer with `hgc:join`, release with `hgc:leave`; `hgc:arm` / `hgc:disarm`.
- Audio: `hg:presentation/pack` (Capitol resource pack), `hg:presentation/vanilla`, `hg:presentation/broadcast` (approved private audio, set while idle), `hgc:audio/test_all` (sound check to everyone online).

### Roles

- Staff: `/execute as NAME run function hg:role/staff` (Creative + `hg.staff`) **plus** `/op NAME`. Camera: `hg:role/camera`. Booth: `hg:role/booth`.
- Remove staff access: `/tag NAME remove hg.staff` then `/deop NAME`.

### Practice and countdown

- Practice mode: `function hg:practice/on` / `hg:practice/off`; check `#practice hg.sys`. There is **no** `hg:practice/start` on this build (§6).
- Countdown length: `function hg:countdown/production` or `hg:countdown/development`; verify `#launch_seconds hg.sys` (60 for the event). What actually plays (confirmed in `hg:game/countdown_second` and `hg:audio/countdown`): the timer **ticks through the entire countdown** — the display advances every second from 60 to 1 — and in the final ten seconds each second plays a per-second tick cue plus a Georgia K voice line announcing the number; at zero comes the gong with "games begin".

### Disposable fixtures — test worlds only

`function hg:setup`, `hg:teardown`, `hg:erase`, `hg:build`, `hg:arena/build`, `hg:arena/reset`, `hg:arena/teardown`, `hg:arena/erase` build and remove the four-slot disposable fixture box. **Never run these on the built arena world** — they clear terrain, inventories and effects inside their box. Flat-world prototype testing only. (Match control `hg:start` and roster reset `hg:reset` above are unrelated to this fixture family.)

### NPC labels

`function hg:npc/clear` clears NPC district labels (`hg:npc/d1`…`d12`, `hg:npc/target`, `hg:npc/apply` are the individual stages). Requires CustomNPCs on the server (§7).

## 4. Player commands (no operator)

- `/trigger hg.join` and `/trigger hg.leave` — self-service join/leave while the lobby is open.
- `/trigger hg.queue` — queue intent before the lobby opens (ordinary players).
- `/trigger hg.control` — staff K-console channel (not typed manually).

## 5. Vanilla operator commands in regular use

- Marker stands: `/summon armor_stand ~ ~ ~ {CustomName:'"HG CENTER"',Marker:1b,Invisible:1b}` — names exactly `HG CENTER`, `HG LOBBY`, `HG PAD D1A`… (24), optional `HG PREP D1A`…, `HG SPEAKER`, `HG COUNTDOWN`, `HG LOOT CORN` / `SURFACE` / `SUBA`.
- State checks: `function hg:status` (broadcasts), `data get storage hg:state build`, `scoreboard players get #phase hg.sys` (0 = idle), plus `#practice`, `#launch_seconds`, `#custom_audio hg.sys`.
- `datapack list` — exactly one active HG datapack copy.

## 6. Documented elsewhere but not on this build

| Command | Origin | Status |
|---|---|---|
| `hgarena:border/menu`, `hgarena:mesh/start\|status\|stop` | HG-Arena-Border draft datapack (GAME-DAY.md, PR #60) | **Not needed** — PR #66 (#60's successor) moved the circular border into the K panel (Border section) and `/capitolbedrock` covers the mesh. Do not install the draft pack. |
| `capitol_staff:menu` | Server-only chat-menu datapack (GAME-DAY.md) | Not in the repo pack. If it was installed manually on the live server it needs separate verification before use. |
| `hg:practice/start` | HG-Practice-Safe-Pads rehearsal datapack (GAME-DAY.md) | Separate rehearsal pack, not in the repo. Do not start practice rounds. |

## 7. Server mod requirements

Without CustomNPCs all `hg:npc/*` functions fail to load, and without copper-age-backport all 24 `hg:prep/slot/*` functions fail to load (they use copper doors, a 1.21 block). Both mods must stay on the event server, or 36 functions silently vanish.
