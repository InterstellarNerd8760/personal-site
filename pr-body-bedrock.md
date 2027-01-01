## What

One bedrock anti-dig mesh, via the existing mod command (`/capitolbedrock`), replacing the hardcoded per-chunk datapack mesh functions from PR #60 (those are world-specific, 1,800+ files; this generates from live terrain, so it works on any world copy). No new commands, no new datapack.

Layer follows terrain: one bedrock block 4 under the first natural ground block of each column (rises with mountains, sits just under the ocean floor so oceans stay reachable). One-time command with mandatory dry-run preview (`run` refused without a matching dry run ≤15 min old). Never generates chunks; only already-generated chunks are processed. Pedestal/prep/loot-cache/center keep-zones and any column where a non-natural block would be replaced are skipped and reported.

Changes to `ArenaBedrock.java`:
- Hole report: every skipped, ungenerated, or cave-open column is written with reason + coordinates to `logs/capitolbedrock-holes.txt` (summary counts in chat; first 50 echoed to chat if the file write fails).
- New `cave-near-surface` hole class: air pockets within the 4 blocks under the surface are covered by the mesh but flagged, since tributes can still break into the pocket.
- Performance numbers in the completion message: elapsed, ms/chunk, share of the 50 ms tick budget, chunks/s.
- Console support: the server console (ops) can run it; players still need permission 2 + `hg.staff`.
- Round guard fixed: blocks only countdown/active phases; a fresh world copy (phase unset) or finished phase can now run it — previously the unset-phase score made the command unusable on any world without the HG datapack scores set.
- **Load-independent marker protection (review fix):** markers are no longer collected from loaded entities only. A scan phase now loads every chunk on disk in and around the arena (arena radius + largest keep radius) with region tickets so entity sections load, waits ~10 ticks per chunk, and collects all `hg.pedestal`/`hg.prep`/`hgl.cache`/`hg.mesh_keep` markers before any block is placed. The apply run reuses its dry run's scan result, so `run` always matches the preview exactly.

## Verification (disposable local Forge 47.4.28 servers, fresh vanilla 1.20.1 worlds, seed 8675309; no live world touched)

Wild-terrain run (`tests/capitol/bedrock/run.py`, arena radius 179 centered between an ocean and a mountain, 448 chunks):
- 100,668 columns; **100,659 placed exactly 4 below the natural floor**; wrongDepth 0, multi 0, aboveLayer 0.
- 9 columns skipped (non-natural block) → reported as holes; 1,024 cave-near-surface flagged; 23,847 ocean columns layered under the ocean floor.
- Full synchronous run ≈714 ms of work — evidence in `docs/evidence/1.20.1/bedrock-mesh/`.

Live console run (RCON, arena radius 80 at 0,0, 104 chunks, real 1-chunk-per-tick ticking):
- Dry run preview == apply run: would place 19,296 → placed 19,296; 812 protected (center r16); 0 built-skips; 0 missing chunks; 236 cave-near-surface holes written to `logs/capitolbedrock-holes.txt`.
- Performance: 5.2 s elapsed, **0.77 ms per chunk ≈ 2% of the 50 ms tick budget**, 20.1 chunks/s.
- Cross-section render (mountain → ocean, mesh in magenta): `docs/evidence/1.20.1/bedrock-mesh/wild-bedrock.png`.

Pedestal protection run (`tests/capitol/bedrock/pedestal_run.py`, two boots of one fresh world, seed 8675309):
- Setup places 4 `hg.pedestal` markers exactly as `hg:event/pedestal` does, plus 1 `hgl.cache` marker, snapshots all 555 keep-zone columns, saves, stops. Verify reboots with **all 5 marker chunks unloaded (asserted)** and drives the real command path (scan + placement over live server ticks).
- Dry run == apply run: 26,139 placed / 2,686 columns protected in both. **All 555 keep-zone columns byte-identical to the pre-run snapshot; 0 bedrock anywhere inside keep zones; all 4 pedestal markers still present afterwards. RESULT: PASS.**
- Wild-terrain regression re-run with the new scan code: unchanged (100,659/100,668 exact depth).

Stacked on #61 (`dev4.4-sounds-border`).

## Notes / decisions needed

- The mesh functions in #60 should be dropped when that PR is retargeted; its border and ore parts are unaffected (other lanes).
- Hole policy is "when in doubt, skip and report": anything not in the natural-material whitelist (stone/dirt/sand/gravel/terracotta/ores/sandstone/snow/calcite/dripstone/basalt/magma/obsidian/clay) is treated as player-placed and skipped and reported as a hole.
- **Known limit (Weston's call):** builds made purely of whitelisted natural materials (e.g. plain stone) are indistinguishable from terrain without re-simulating worldgen, so they can be meshed over. Mitigations: run the mesh before construction finishes, or drop an `hg.mesh_keep` marker on any known natural-material build (gives r24 protection around it). Anything else — player builds with any non-natural block, chests, wood, glass, etc. — is detected and skipped.
- Cave pockets above the mesh are inherent to a single layer; they are flagged in the hole report so Gamemakers can case/seal them before the round.
- CI note: this PR's checks never start ("recent account payments have failed or your spending limit needs to be increased"); the base branch `dev4.4-sounds-border` is also red for pre-existing reasons (stale `fallen_regression` tests and vanilla-load errors in `hg:npc`/`hg:prep`/slot, per independent verification on 5d99e16).
