# Hunger Games: Capitol Edition — dev.4.4.9 Contents

**Platform:** Minecraft Java 1.20.1 · Forge 47.4.32 · Java 17
**Server:** `BF109sHungerGames.exaroton.me`

## Downloads & Checksums

| Artifact | Size | SHA-256 | SHA-1 |
|---|---:|---|---|
| `hunger-games-player-0.1.0-dev.4.4.9.zip` | 3,822,043 B | `feadd362d30c4c91556fa79ac150fbed1f05df34576162b0e64bb45c07776b14` | `a14cb0403e2b514e0c08ea5d841b21c75b1a9f71` |
| `hunger-games-camera-0.1.0-dev.4.4.9.zip` | 3,708,668 B | `20867f27d36be71a0976fc7303dadd3a6ca32d971d97efb350fc3e58f1753901` | `a50964071e6aba5a6bb9b0ec7ea358708664f2ed` |

These are installer manifests for CurseForge and Prism Launcher. The launcher downloads the listed dependency mods. Player and camera profiles are separate.

## What Changed in dev.4.4.9

- **Distant Horizons 3.5.0, Oculus 1.8.0, and Embeddium 0.3.31** are included in both the player and camera profiles. These are client-only. The server stays on dev.4.4.8.
- **Distant Horizons rendering is off by default.** Turn it on in the Distant Horizons config screen if you want it.
- **Shaders are off by default, and no shader pack is selected.** Put a shader pack in the `shaderpacks` folder and select it in the shader menu (**O**) if you want shaders.
- **Shader toggle is unbound.** Oculus normally uses **K**, which is the Capitol Gamemaker panel. Bind the toggle yourself under Controls if you want a key for it. **O** still opens the shader pack menu.

The Capitol mods are the same dev.4.4.8 jars as before, including Georgia K's welcome line and MCHG HUD 1.0.12 by Loden.

## Mods in the client ZIPs

| Mod | Version | Where |
|---|---|---|
| Capitol Broadcast (`capitol-broadcast-0.1.0-dev.4.4.8.jar`) | 0.1.0 (dev.4.4.8) | Player and camera |
| Capitol Gamemaker (`capitol-gamemaker-0.1.0-dev.4.4.8.jar`) | 0.1.0 (dev.4.4.8) | Player only (K panel) |
| Gamemaker V11 (`Gamemaker-V11.jar`) | 11.0.0 | Player only (J menu) |
| MCHG Client HUD (`mchghud-1.0.12-1.20.1-forge.jar`) | 1.0.12 | Player and camera |
| Distant Horizons | 3.5.0 | Player and camera, rendering off by default |
| Oculus | 1.8.0 | Player and camera, shaders off by default |
| Embeddium | 0.3.31 | Player and camera |

Other gameplay mods are listed in each ZIP's `manifest.json` and downloaded by the launcher.

## Default Keybinds (Player Profile)

- **K** — Capitol Gamemaker Panel
- **J** — Aaron's Gamemaker V11 Menu
- **V** — Simple Voice Chat setup
- **O** — Oculus shader pack menu
- **Unbound** — Oculus shader toggle
- **Unbound** — MCHG HUD Test Kill
