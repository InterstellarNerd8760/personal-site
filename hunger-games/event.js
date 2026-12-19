document.querySelectorAll("[data-copy]").forEach((button) => {
  const box = document.querySelector(button.getAttribute("data-copy"));
  const status = document.querySelector(button.getAttribute("data-status"));
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(box.value);
      status.textContent = "Copied.";
    } catch {
      box.focus();
      box.select();
      status.textContent = "Selected. Press Ctrl+C to copy.";
    }
  });
});

(function () {
  var os = document.getElementById("os");
  if (!os) return;
  var launcher = document.getElementById("launcher");
  var note = document.getElementById("pick-note");
  var out = document.getElementById("install-cmd");
  var URL_ = "https://westonrosch.com/hunger-games/Hunger-Games-Resources-1.20.1.zip";
  var NAME = "Hunger-Games-Resources-1.20.1.zip";

  var ua = navigator.userAgent;
  os.value = /Windows/i.test(ua) ? "windows" : (/Mac OS X/i.test(ua) && !/iPhone|iPad/i.test(ua) ? "mac" : "linux");

  var XDG = '"${XDG_DATA_HOME:-$HOME/.local/share}';

  // [instances roots, game subfolder inside each instance ("" = instance folder itself)]
  function unixRoots(o, l) {
    if (l === "prism") return o === "mac"
      ? [['"$HOME/Library/Application Support/PrismLauncher/instances"', "minecraft"]]
      : [[XDG + '/PrismLauncher/instances"', "minecraft"], ['"$HOME/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/instances"', "minecraft"]];
    if (l === "modrinth") return o === "mac"
      ? [['"$HOME/Library/Application Support/ModrinthApp/profiles"', ""]]
      : [[XDG + '/ModrinthApp/profiles"', ""]];
    if (l === "curseforge") return o === "mac"
      ? [['"$HOME/Documents/curseforge/minecraft/Instances"', ""], ['"$HOME/Library/Application Support/CurseForge/minecraft/Instances"', ""]]
      : [['"$HOME/curseforge/minecraft/Instances"', ""]];
    return [];
  }
  function winRoots(l) {
    if (l === "prism") return [['(Join-Path $env:APPDATA "PrismLauncher\\instances")', "minecraft"]];
    if (l === "modrinth") return [['(Join-Path $env:APPDATA "ModrinthApp\\profiles")', ""]];
    if (l === "curseforge") return [['(Join-Path $env:USERPROFILE "curseforge\\minecraft\\Instances")', ""], ['(Join-Path $env:APPDATA "CurseForge\\minecraft\\Instances")', ""]];
    return [];
  }

  function unixCmd(o, l) {
    var L = [
      "bash <<'HG_INSTALL'",
      "url='" + URL_ + "'",
      "name='" + NAME + "'",
      "dirs=()"
    ];
    if (l === "vanilla") {
      L.push(o === "mac" ? 'dirs+=("$HOME/Library/Application Support/minecraft/resourcepacks")' : 'dirs+=("$HOME/.minecraft/resourcepacks")');
    } else {
      unixRoots(o, l).forEach(function (r) {
        L.push('for i in ' + r[0] + '/*/; do');
        L.push('  [ -d "$i" ] || continue');
        if (r[1]) {
          L.push('  if [ -d "${i}minecraft" ] || [ -f "${i}instance.cfg" ]; then dirs+=("${i}' + r[1] + '/resourcepacks"); fi');
        } else {
          L.push('  dirs+=("${i}resourcepacks")');
        }
        L.push("done");
      });
    }
    L = L.concat([
      'if [ "${#dirs[@]}" = 0 ]; then echo "No instances found for this launcher. Download the zip from https://westonrosch.com/hunger-games/ and put it in your instance\'s resourcepacks folder."; exit 1; fi',
      'tmp=$(mktemp) || exit 1',
      'if ! curl -fsSL -o "$tmp" "$url"; then echo "Download failed."; rm -f "$tmp"; exit 1; fi',
      'if [ "$(head -c 2 "$tmp")" != PK ] || ! unzip -tq "$tmp" >/dev/null 2>&1; then echo "The download was not a valid resource pack zip. Try again."; rm -f "$tmp"; exit 1; fi',
      'for dir in "${dirs[@]}"; do',
      '  mkdir -p "$dir" || continue',
      '  dest="$dir/$name"',
      '  if [ -e "$dest" ]; then',
      '    if cmp -s "$tmp" "$dest"; then echo "Already installed: $dest"; continue; fi',
      '    bak="$dest.bak-$(date +%Y%m%d-%H%M%S)"; mv "$dest" "$bak"; echo "Kept your old $name as $bak"',
      "  fi",
      '  cp "$tmp" "$dest" && echo "Installed: $dest"',
      "done",
      'rm -f "$tmp"',
      'echo "Turn it on in Minecraft: Options, Resource Packs."',
      "HG_INSTALL"
    ]);
    return L.join("\n");
  }

  function winCmd(l) {
    var L = [
      "& {",
      "  $ErrorActionPreference = 'Stop'",
      "  $url = '" + URL_ + "'",
      "  $name = '" + NAME + "'",
      "  $dirs = @()"
    ];
    if (l === "vanilla") {
      L.push('  $dirs += (Join-Path $env:APPDATA ".minecraft\\resourcepacks")');
    } else {
      winRoots(l).forEach(function (r) {
        L.push("  $root = " + r[0]);
        L.push("  if (Test-Path -LiteralPath $root -PathType Container) {");
        L.push("    foreach ($i in (Get-ChildItem -LiteralPath $root -Directory)) {");
        if (r[1]) {
          L.push('      if ((Test-Path -LiteralPath (Join-Path $i.FullName "minecraft")) -or (Test-Path -LiteralPath (Join-Path $i.FullName "instance.cfg"))) { $dirs += (Join-Path $i.FullName "' + r[1] + '\\resourcepacks") }');
        } else {
          L.push('      $dirs += (Join-Path $i.FullName "resourcepacks")');
        }
        L.push("    }");
        L.push("  }");
      });
    }
    L = L.concat([
      "  if ($dirs.Count -eq 0) { Write-Host 'No instances found for this launcher. Download the zip from https://westonrosch.com/hunger-games/ and put it in your instance''s resourcepacks folder.'; return }",
      "  $tmp = Join-Path $env:TEMP ('hg-' + [guid]::NewGuid().ToString('N') + '.zip')",
      "  Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $tmp",
      "  try { Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [System.IO.Compression.ZipFile]::OpenRead($tmp); $ok = [bool]($z.Entries | Where-Object { $_.FullName -eq 'pack.mcmeta' }); $z.Dispose() } catch { $ok = $false }; if (-not $ok) { Write-Host 'The download was not a valid resource pack zip. Try again.'; Remove-Item -LiteralPath $tmp; return }",
      "  foreach ($dir in $dirs) {",
      "    New-Item -ItemType Directory -Force -Path $dir | Out-Null",
      "    $dest = Join-Path $dir $name",
      "    if (Test-Path -LiteralPath $dest) {",
      "      if ((Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash -eq (Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash) { Write-Host \"Already installed: $dest\"; continue }",
      "      $bak = \"$dest.bak-\" + (Get-Date -Format 'yyyyMMdd-HHmmss'); Move-Item -LiteralPath $dest -Destination $bak; Write-Host \"Kept your old $name as $bak\"",
      "    }",
      "    Copy-Item -LiteralPath $tmp -Destination $dest",
      "    Write-Host \"Installed: $dest\"",
      "  }",
      "  Remove-Item -LiteralPath $tmp",
      "  Write-Host 'Turn it on in Minecraft: Options, Resource Packs.'",
      "}"
    ]);
    return L.join("\n");
  }

  function update() {
    var o = os.value, l = launcher.value;
    if (l === "other") {
      note.textContent = "Other launchers keep instances in different places, so use the download above and put the zip in your instance's resourcepacks folder.";
      out.value = "";
      out.hidden = true;
      out.parentNode.querySelector(".copyline").hidden = true;
      return;
    }
    out.hidden = false;
    out.parentNode.querySelector(".copyline").hidden = false;
    note.textContent = l === "vanilla" ? "" : "The command finds your instances and installs the pack in each one.";
    out.value = o === "windows" ? winCmd(l) : unixCmd(o, l);
  }
  [os, launcher].forEach(function (el) { el.addEventListener("change", update); });
  update();
})();
