# Hunger Games: Capitol Edition — dev.4.4.8 Contents

**Platform:** Minecraft Java 1.20.1 · Forge 47.4.32 · Java 17
**Server:** `BF109sHungerGames.exaroton.me`

## Downloads & Checksums

| Artifact | Size | SHA-256 | SHA-1 |
|---|---:|---|---|
| `hunger-games-player-0.1.0-dev.4.4.8.zip` | 3,821,361 B | `311e10c8a0d7f7e387154b237d55f3296abb850bae32d3706d8dbebf2f942b16` | `de87d2d88205f3e6a732b96232b93131da4d772d` |
| `hunger-games-camera-0.1.0-dev.4.4.8.zip` | 3,707,986 B | `51d9db4e079695b28bf35708f2a0f76a88229b2de6fed99d9c2d733df88e4e1f` | `2747d23d4e1647b1767e8d28566e185f8b5097fe` |

These are installer manifests for CurseForge and Prism Launcher. The launcher downloads the listed dependency mods. Player and camera profiles are separate.

## What Changed in dev.4.4.8

- **Georgia K welcome line:** `voice/welcome.ogg` is Georgia K's welcome recording (8.45 s, mono, 44.1 kHz). It plays once at 21.5 seconds remaining in the 60-second countdown and ends around 13.05 seconds, leaving about 3 seconds before "ten". A staff hold or resume does not play it twice.
- **Countdown:** ticks every second from 60 to 1. Ticks from 60 to 11 are quieter so 10 to 1 stand out. The "let the games begin" line is removed. A single launch gong plays at release.
- **MCHG HUD 1.0.12 by Loden:** replaces 1.0.9 in both the player and camera profiles. Client only. The test-kill key stays unbound.
- **Presentation defaults ON:** custom Capitol audio, countdown voices, the welcome line, the Capitol clock, and broadcast visuals start on. Staff can turn them off.
- **Circular damage border:** starts off, at radius 500 (diameter 1000). Touching the edge deals 2 HP per second. Outside, damage starts at 1 HP per second and rises by 0.2 HP each second, up to 3 HP per second. It bypasses armor. Staff, cameras, spectators, and creative players are exempt. It does not move the vanilla world border.
- **Cornucopia auto-loot:** at game start, unregistered chests, trapped chests, and barrels near the Cornucopia receive the curated Cornucopia loot. Registered caches are left alone.
- **Gamemaker K panel:** four game-day steps (Setup & Staging, Start & Countdown, Live Match, End & Reset) plus a Test tab. The live map shows tribute status, and staff can click the map to teleport to a safe spot.

## Mods in the client ZIPs

| Mod | Version | Where |
|---|---|---|
| Capitol Broadcast (`capitol-broadcast-0.1.0-dev.4.4.8.jar`) | 0.1.0 (dev.4.4.8) | Player and camera |
| Capitol Gamemaker (`capitol-gamemaker-0.1.0-dev.4.4.8.jar`) | 0.1.0 (dev.4.4.8) | Player only (K panel) |
| Gamemaker V11 (`Gamemaker-V11.jar`) | 11.0.0 | Player only (J menu) |
| MCHG Client HUD (`mchghud-1.0.12-1.20.1-forge.jar`) | 1.0.12 | Player and camera |

Other gameplay mods are listed in each ZIP's `manifest.json` and downloaded by the launcher.

## Default Keybinds (Player Profile)

- **K** — Capitol Gamemaker Panel
- **J** — Aaron's Gamemaker V11 Menu
- **V** — Simple Voice Chat setup
- **Unbound** — MCHG HUD Test Kill
