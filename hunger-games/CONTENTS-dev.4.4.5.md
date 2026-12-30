# Hunger Games: Capitol Edition — dev.4.4.5 Contents

**Platform:** Minecraft Java 1.20.1 · Forge 47.4.28 (client) / 47.4.32 (server) · Java 17
**Server:** `BF109sHungerGames.exaroton.me`

## Downloads & Checksums

| Artifact | Size | SHA-256 | SHA-1 |
|---|---:|---|---|
| `hunger-games-player-0.1.0-dev.4.4.5.zip` | 3,719,177 B | `d51e4b78da8319f9ab29f9326e936855bfae51d4f89d8f7002108e990eca863b` | — |
| `hunger-games-camera-0.1.0-dev.4.4.5.zip` | 3,611,358 B | `76514b632148fb751c7d6de51eec1298af4364d4c89718db268fe70c980c3e7c` | — |
| `hunger-games-resources-0.1.0-dev.4.4.5.zip` | 3,367,324 B | `33e865a0715e871ae83a6a2258aa65c87d0eab1b710440452632ffea6fab432a` | `04cb1cee0e370827bff35208437ca136efb6361c` |

## What Changed in dev.4.4.5

- **Centered Fallen / Anthem projection:** Always projects at the arena centre anchor (`X 160, Z 264` at its configured sky height, `Y ~102`) whenever the player is within 200 blocks horizontally in the Overworld, without requiring a clear raycast so it stays visible even near the centre. Falls back to the per-player sky spot only when farther away (and to the HUD overlay indoors/underground).
- **Georgia K voice announcements:** Countdown 10–1 spoken over the existing countdown blip, *"Let the games begin."* at launch alongside the gong, and the border-contracting announcement when the arena border shrinks.
- **Aligned Gamemaker add-on version:** `capitol-gamemaker` rebuilt from the same repo and pinned as `capitol-gamemaker-0.1.0-dev.4.4.5.jar`.
- **Pre-bedrock arena restored:** World terrain restored from the pre-bedrock backup (`eTHxuzCwlbwIpm1a`), with all 24 prep signs, dev.4.4.2 district colours, and border controls preserved and bedrock mesh / ore strip / arena border kept OFF.

## Mod Inventory

| Mod | Version | Where Installed | Notes |
|---|---|---|---|
| Capitol Broadcast (`capitol-broadcast-0.1.0-dev.4.4.5.jar`) | 0.1.0 (dev.4.4.5) | Both (Player, Camera, Server) | Byte-identical JAR on client & server; bundles all 151 Capitol resource assets |
| Capitol Gamemaker (`capitol-gamemaker-0.1.0-dev.4.4.5.jar`) | 0.1.0 (dev.4.4.5) | Client only (Player profile) | Staff control panel (**K**) |
| Gamemaker V11 (`Gamemaker-V11.jar`) | 11.0.0 | Both (Player profile & Server) | Aaron's Gamemaker menu (**J**) & server commands |
| MCHG Client HUD (`mchghud-1.0.9-1.20.1-forge.jar`) | 1.0.9 | Client only (Player & Camera) | Loden's HUD; test-kill key starts unbound |
| SecurityCraft | 1.10.2.1 | Both | Arena security & traps |
| Timeless and Classics Zero (TaCZ) | 1.2.0-hotfix2 | Both | Firearms & default gunpack |
| Arsenal (RPG Series) | 1.5.1+1.20.1 | Both | Weapons |
| Spell Engine | 1.10.10+1.20.1 | Both | Dependency for Arsenal |
| Spell Power Attributes | 1.6.1+1.20.1 | Both | Dependency for Arsenal |
| Ranged Weapon API | 2.3.4+1.20.1 | Both | Dependency for Arsenal |
| Shield API | 2.2.0+1.20.1 | Both | Dependency for Arsenal |
| Backported Spears | 1.6.0 | Both | Spears |
| Copper Age Backport | 0.1.4 | Both | Copper blocks & items |
| CustomNPCs-Unofficial (GBPort) | 1.20.1.20260711 | Both | Rehearsal & staging NPCs |
| Simple Voice Chat | 2.6.22 | Both | Proximity voice (**V**) |
| Curios API | 5.14.1+1.20.1 | Both | Equipment slots |
| Cloth Config API | 11.1.136 | Both | Mod configuration |
| Player Animator | 1.0.2-rc1+1.20 | Both | Player animations |
| ModRoster | 1.0.0 | Both | Server/client mod check |
| ReForgedPlay | 0.3.1 | Client only (Camera profile) | Replay recording for camera crew |
| WorldEdit | 7.2.15 | Server only | World editing for builders |

## Resource Pack Contents (`hunger-games-resources-0.1.0-dev.4.4.5.zip`)

All 151 assets match the bundled assets inside `capitol-broadcast-0.1.0-dev.4.4.5.jar` byte-for-byte:

- **Capitol Seal & Fonts:** `assets/capitol/textures/font/seal.png` (212×252, within Minecraft's 256px font limit), `seal.json`, `districts.png`, `district.json`, `numerals.ttf`, `numerals.json`.
- **Core Sounds:** `anthem.ogg`, `capitol_broadcast:anthem_r9.ogg`, `cannon.ogg`, `launch.ogg`.
- **Georgia K Voice Lines (12 clips, 44.1 kHz mono Ogg Vorbis):**
  - `voice/countdown_10.ogg` … `voice/countdown_1.ogg` (`capitol:voice.countdown.10` … `capitol:voice.countdown.1`)
  - `voice/games_begin.ogg` (`capitol:voice.games_begin`)
  - `voice/border_contracting.ogg` (`capitol:voice.border_contracting`)
- **Uniforms & Entity Textures:** `assets/capitol_broadcast/textures/entity/tribute.png`, `peacekeeper.png`.
- **Badges & Item Models:** 61 item textures (`assets/capitol/textures/item/`), 62 item models (`assets/capitol/models/item/`), plus `assets/minecraft/models/item/paper.json` custom model overrides.
- **Localization:** `assets/capitol/lang/en_us.json` (`capitol.seal`, `subtitles.capitol.voice`).

## Default Keybinds (Player Profile `options.txt`)

- **K** — Capitol Gamemaker Panel (`key.capitol_gamemaker.open_console`)
- **J** — Aaron's Gamemaker V11 Menu (`key.gamemaker.open_menu`)
- **V** — Simple Voice Chat setup
- **Unbound** — MCHG HUD Test Kill (`key.mchghud.test_kill:key.keyboard.unknown`)
