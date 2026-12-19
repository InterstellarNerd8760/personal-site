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
      "set -e",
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
      'dir="${dirs[0]}"',
      'if [ "${#dirs[@]}" -gt 1 ]; then',
      '  echo "Choose your Hunger Games instance:"',
      '  for i in "${!dirs[@]}"; do printf "%s) %s\\n" "$((i+1))" "${dirs[i]%/resourcepacks}"; done',
      '  read -r -p "Instance number: " choice </dev/tty',
      '  if ! [[ "$choice" =~ ^[1-9][0-9]{0,6}$ ]] || [ "$choice" -gt "${#dirs[@]}" ]; then echo "Invalid instance number."; exit 1; fi',
      '  dir="${dirs[choice-1]}"',
      'fi',
      'mkdir -p "$dir"',
      'tmp=$(mktemp "$dir/.hg-pack.XXXXXX")',
      'options="${dir%/resourcepacks}/options.txt"',
      'updated=""',
      'trap \'rm -f "$tmp"; if [ -n "$updated" ]; then rm -f "$updated"; fi\' EXIT',
      'if ! curl -fsSL -o "$tmp" "$url"; then echo "Download failed."; exit 1; fi',
      'if ! unzip -tq "$tmp" >/dev/null 2>&1 || ! unzip -p "$tmp" pack.mcmeta >/dev/null 2>&1; then echo "The download was not a valid resource pack zip. Try again."; exit 1; fi',
      'updated=$(mktemp "${options}.hg.XXXXXX")',
      'input=/dev/null',
      'if [ -f "$options" ]; then input="$options"; cp -p "$options" "$updated"; fi',
      'awk -v pack="$name" \'',
      '  BEGIN { entry = "\\"file/" pack "\\""; prefix = "resourcePacks:" }',
      '  index($0, prefix) == 1 {',
      '    if (found++) { invalid = 1; exit 1 }',
      '    list = substr($0, length(prefix) + 1)',
      '    sub(/^[[:space:]]+/, "", list); sub(/[[:space:]]+$/, "", list)',
      '    shape = list; gsub(/"([^"\\\\]|\\\\.)*"/, "s", shape)',
      '    if (shape !~ /^\\[[[:space:]]*(s([[:space:]]*,[[:space:]]*s)*)?[[:space:]]*\\]$/) { invalid = 1; exit 1 }',
      '    if (index(list, entry) || index(list, "\\"" pack "\\"")) { print; next }',
      '    sub(/\\]$/, "", list)',
      '    print prefix list (list ~ /^\\[[[:space:]]*$/ ? "" : ",") entry "]"; next',
      '  }',
      '  { print }',
      '  END { if (!invalid && !found) print prefix "[\\"vanilla\\"," entry "]" }',
      '\' "$input" > "$updated" || { echo "Could not read the selected instance\'s resource pack settings."; exit 1; }',
      'dest="$dir/$name"',
      'if ! cmp -s "$tmp" "$dest"; then',
      '  if [ -e "$dest" ]; then cp -p "$dest" "$dest.bak-$(date +%Y%m%d-%H%M%S)"; fi',
      '  mv -f "$tmp" "$dest"',
      'fi',
      'if ! cmp -s "$updated" "$options"; then mv -f "$updated" "$options"; fi',
      'echo "Installed and enabled: $dest"',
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
      "  $dir = $dirs[0]",
      "  if ($dirs.Count -gt 1) {",
      "    Write-Host 'Choose your Hunger Games instance:'",
      "    for ($i = 0; $i -lt $dirs.Count; $i++) { Write-Host (('{0}) {1}' -f ($i + 1), (Split-Path -Parent $dirs[$i]))) }",
      "    $choice = 0",
      "    if (-not [int]::TryParse((Read-Host 'Instance number'), [ref]$choice) -or $choice -lt 1 -or $choice -gt $dirs.Count) { throw 'Invalid instance number.' }",
      "    $dir = $dirs[$choice - 1]",
      "  }",
      "  New-Item -ItemType Directory -Force -Path $dir | Out-Null",
      "  $suffix = [guid]::NewGuid().ToString('N')",
      "  $tmp = Join-Path $dir ('.hg-pack-' + $suffix + '.zip')",
      "  $options = Join-Path (Split-Path -Parent $dir) 'options.txt'",
      "  $updated = $options + '.hg-' + $suffix",
      "  try {",
      "    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $tmp",
      "    Add-Type -AssemblyName System.IO.Compression.FileSystem",
      "    $z = [System.IO.Compression.ZipFile]::OpenRead($tmp)",
      "    try { if ($null -eq $z.GetEntry('pack.mcmeta')) { throw 'The download was not a valid resource pack zip.' } } finally { $z.Dispose() }",
      "    $lines = @()",
      "    if (Test-Path -LiteralPath $options) { $lines = @([IO.File]::ReadAllLines($options)) }",
      "    $entries = @($lines.Where({ $_.StartsWith('resourcePacks:') }))",
      "    if ($entries.Count -gt 1) { throw 'More than one resource pack setting was found.' }",
      "    $packs = @('vanilla')",
      "    if ($entries.Count -eq 1) {",
      "      $json = $entries[0].Substring('resourcePacks:'.Length).Trim()",
      "      if (-not ($json.StartsWith('[') -and $json.EndsWith(']'))) { throw 'Could not read the resource pack settings.' }",
      "      $packs = @(ConvertFrom-Json -InputObject $json | Where-Object { $null -ne $_ })",
      "      if (@($packs.Where({ $_ -isnot [string] })).Count) { throw 'Could not read the resource pack settings.' }",
      "    }",
      "    if ($packs -cnotcontains ('file/' + $name) -and $packs -cnotcontains $name) {",
      "      $packs += ('file/' + $name)",
      "      $line = 'resourcePacks:' + (ConvertTo-Json -InputObject $packs -Compress)",
      "      if ($entries.Count -eq 1) { $lines = @($lines | ForEach-Object { if ($_.StartsWith('resourcePacks:')) { $line } else { $_ } }) }",
      "      else { $lines += $line }",
      "      [IO.File]::WriteAllLines($updated, [string[]]$lines)",
      "    }",
      "    $dest = Join-Path $dir $name",
      "    $exists = Test-Path -LiteralPath $dest",
      "    if (-not $exists -or (Get-FileHash -LiteralPath $dest).Hash -ne (Get-FileHash -LiteralPath $tmp).Hash) {",
      "      if ($exists) { Copy-Item -LiteralPath $dest -Destination ($dest + '.bak-' + (Get-Date -Format 'yyyyMMdd-HHmmss')) }",
      "      Move-Item -LiteralPath $tmp -Destination $dest -Force",
      "    }",
      "    if (Test-Path -LiteralPath $updated) { Move-Item -LiteralPath $updated -Destination $options -Force }",
      "    Write-Host \"Installed and enabled: $dest\"",
      "  } finally { Remove-Item -LiteralPath $tmp, $updated -Force -ErrorAction SilentlyContinue }",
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
    note.textContent = l === "vanilla"
      ? "This uses the official launcher’s default game folder. For a custom game folder, use the manual download."
      : "If the launcher has multiple instances, choose the one you use for Hunger Games in the terminal.";
    out.value = o === "windows" ? winCmd(l) : unixCmd(o, l);
  }
  [os, launcher].forEach(function (el) { el.addEventListener("change", update); });
  update();
})();
