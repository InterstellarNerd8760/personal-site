#!/bin/sh
# Prepend supersede banners to the old command docs (run from repo root).
set -e
add_banner() { # $1=file $2=banner text
  [ -f "$1" ] || { echo "skip missing $1"; return; }
  if ! head -1 "$1" | grep -q "Superseded\|superseded"; then
    printf '%s\n' "$2" | cat - "$1" > "$1.tmp" && mv "$1.tmp" "$1"
  fi
}
B1='> **Superseded** — these listings describe the four-slot prototype datapack and pre-dev.4.4 behavior. For the verified current-build command list see [COMMANDS.md](COMMANDS.md) and the [practice-run checklist](PRACTICE-RUN-CHECKLIST.md).'
B2='> **Superseded** — every command here is re-verified and consolidated in [COMMANDS.md](COMMANDS.md); ordered setup lives in [PRACTICE-RUN-CHECKLIST.md](PRACTICE-RUN-CHECKLIST.md).'
B3='> **Command listings superseded** by the verified [COMMANDS.md](COMMANDS.md).'
B4='> **Typed fallbacks superseded** by the verified [COMMANDS.md](COMMANDS.md). The K panel reference below (map, mutts, weather behavior) remains current.'
B5='> **Setup ordering superseded** by [PRACTICE-RUN-CHECKLIST.md](PRACTICE-RUN-CHECKLIST.md); commands by [COMMANDS.md](COMMANDS.md). The individual rehearsal tests below remain useful.'
add_banner docs/COMMANDS-1.20.1.md "$B1"
add_banner docs/COMMANDS-CHEATSHEET.md "$B2"
add_banner docs/GAMEMAKER.md "$B3"
add_banner docs/GAMEMAKER-ARENA-SETUP.md "$B3"
add_banner docs/GAMEMAKER-REHEARSAL.md "$B3"
add_banner docs/GAMEMAKER-NATURAL-EVENTS.md "$B3"
add_banner docs/GAMEMAKER-EVENT-OWNERSHIP.md "$B3"
add_banner docs/K-CONSOLE.md "$B4"
add_banner docs/WEEKEND-REHEARSAL.md "$B5"
