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
  var instance = document.getElementById("instance");
  var folder = document.getElementById("folder");
  var instanceLabel = document.getElementById("instance-label");
  var folderLabel = document.getElementById("folder-label");
  var note = document.getElementById("pick-note");
  var out = document.getElementById("install-cmd");
  var URL_ = "https://westonrosch.com/hunger-games/Hunger-Games-Resources-1.20.1.zip";
  var SHA = "c7f12a545ef1caab1c04beb9628a1c1a01a24b16b22210a835f8a2dd0a65a64b";
  var NAME = "Hunger-Games-Resources-1.20.1.zip";

  var ua = navigator.userAgent;
  os.value = /Windows/i.test(ua) ? "windows" : (/Mac OS X/i.test(ua) && !/iPhone|iPad/i.test(ua) ? "mac" : "linux");

  function shq(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }
  function psq(s) { return "'" + String(s).replace(/'/g, "''") + "'"; }
  var XDG = '"${XDG_DATA_HOME:-$HOME/.local/share}';

  function unixCands(o, l, inst, fold) {
    var i = shq(inst);
    if (l === "prism") {
      var roots = o === "mac"
        ? ['"$HOME/Library/Application Support/PrismLauncher/instances"']
        : [XDG + '/PrismLauncher/instances"', '"$HOME/.var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/instances"'];
      return roots.map(function (r) { return r + "/" + i + "/minecraft/resourcepacks"; });
    }
    if (l === "vanilla") return o === "mac" ? ['"$HOME/Library/Application Support/minecraft/resourcepacks"'] : ['"$HOME/.minecraft/resourcepacks"'];
    if (l === "modrinth") {
      var m = o === "mac" ? '"$HOME/Library/Application Support/ModrinthApp/profiles"' : XDG + '/ModrinthApp/profiles"';
      return [m + "/" + i + "/resourcepacks"];
    }
    if (l === "curseforge") {
      var c = o === "mac"
        ? ['"$HOME/Documents/curseforge/minecraft/Instances"', '"$HOME/Library/Application Support/CurseForge/minecraft/Instances"']
        : ['"$HOME/curseforge/minecraft/Instances"'];
      var res = [];
      c.forEach(function (r) { res.push(r + "/" + i + "/resourcepacks"); });
      return res;
    }
    return [shq(fold)];
  }

  function winCands(l, inst, fold) {
    var i = psq(inst);
    if (l === "prism") return ['($env:APPDATA + "\\PrismLauncher\\instances\\" + ' + i + ' + "\\minecraft\\resourcepacks")'];
    if (l === "vanilla") return ['($env:APPDATA + "\\.minecraft\\resourcepacks")'];
    if (l === "modrinth") return ['($env:APPDATA + "\\ModrinthApp\\profiles\\" + ' + i + ' + "\\resourcepacks")'];
    if (l === "curseforge") return ['($env:USERPROFILE + "\\curseforge\\minecraft\\Instances\\" + ' + i + ' + "\\resourcepacks")', '($env:APPDATA + "\\CurseForge\\minecraft\\Instances\\" + ' + i + ' + "\\resourcepacks")'];
    return [psq(fold)];
  }

  function unixCmd(cands, manual) {
    var L = [
      "bash <<'HG_INSTALL'",
      "url=" + shq(URL_),
      "sha=" + shq(SHA),
      "name=" + shq(NAME),
      'dir=""',
      "for d in " + cands.join(" ") + "; do",
      '  if [ -d "$d" ] || [ -d "$(dirname "$d")" ]; then dir=$d; break; fi',
      "done"
    ];
    if (manual) L.push('for d in ' + cands.join(" ") + '; do [ -z "$dir" ] && dir=$d; done');
    L = L.concat([
      'if [ -z "$dir" ]; then echo "Could not find that folder. Download the zip above and put it in your instance\'s resourcepacks folder."; exit 1; fi',
      'if [ ! -d "$dir" ] && [ "$(basename "$dir")" != resourcepacks ]; then',
      '  if [ -d "$dir/minecraft/resourcepacks" ]; then dir="$dir/minecraft/resourcepacks"',
      '  elif [ -d "$dir/.minecraft/resourcepacks" ]; then dir="$dir/.minecraft/resourcepacks"',
      '  elif [ -d "$dir/minecraft" ]; then dir="$dir/minecraft/resourcepacks"',
      '  else dir="$dir/resourcepacks"; fi',
      "fi",
      'mkdir -p "$dir" || exit 1',
      'tmp=$(mktemp) || exit 1',
      'if ! curl -fsSL -o "$tmp" "$url"; then echo "Download failed."; rm -f "$tmp"; exit 1; fi',
      'sum() { (sha256sum "$1" 2>/dev/null || shasum -a 256 "$1") | cut -d" " -f1; }',
      'if [ "$(sum "$tmp")" != "$sha" ]; then echo "The download did not match. Try again."; rm -f "$tmp"; exit 1; fi',
      'dest="$dir/$name"',
      'if [ -e "$dest" ]; then',
      '  if [ "$(sum "$dest")" = "$sha" ]; then echo "Already installed: $dest"; rm -f "$tmp"; exit 0; fi',
      '  bak="$dest.bak-$(date +%Y%m%d-%H%M%S)"; mv "$dest" "$bak"; echo "Kept your old $name as $bak"',
      "fi",
      'mv "$tmp" "$dest" && echo "Installed: $dest"',
      'echo "Turn it on in Minecraft: Options, Resource Packs."',
      "HG_INSTALL"
    ]);
    return L.join("\n");
  }

  function winCmd(cands) {
    return [
      "& {",
      "  $ErrorActionPreference = 'Stop'",
      "  $url = " + psq(URL_),
      "  $sha = " + psq(SHA),
      "  $name = " + psq(NAME),
      "  $cands = @(" + cands.join(", ") + ")",
      "  $dir = $null",
      "  foreach ($d in $cands) { if (Test-Path -LiteralPath $d -PathType Container) { $dir = $d; break } }",
      "  if (-not $dir) { foreach ($d in $cands) { $p = Split-Path -Parent $d; if ($p -and (Test-Path -LiteralPath $p -PathType Container)) { $dir = $d; break } } }",
      "  if (-not $dir -and (Split-Path -Leaf $cands[0]) -ne 'resourcepacks' -and (Test-Path -LiteralPath $cands[0])) { $dir = $cands[0] }",
      "  if (-not $dir) { Write-Host 'Could not find that folder. Download the zip above and put it in your instance''s resourcepacks folder.'; return }",
      "  if ((Split-Path -Leaf $dir) -ne 'resourcepacks') {",
      "    foreach ($sub in @('resourcepacks', 'minecraft\\resourcepacks', '.minecraft\\resourcepacks', 'minecraft', '.minecraft')) {",
      "      if (Test-Path -LiteralPath (Join-Path $dir $sub)) { $dir = Join-Path $dir $sub; break }",
      "    }",
      "    if ((Split-Path -Leaf $dir) -ne 'resourcepacks') { $dir = Join-Path $dir 'resourcepacks' }",
      "  }",
      "  New-Item -ItemType Directory -Force -Path $dir | Out-Null",
      "  $tmp = Join-Path $env:TEMP ('hg-' + [guid]::NewGuid().ToString('N') + '.zip')",
      "  Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $tmp",
      "  if ((Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash -ne $sha.ToUpper()) { Write-Host 'The download did not match. Try again.'; Remove-Item -LiteralPath $tmp; return }",
      "  $dest = Join-Path $dir $name",
      "  if (Test-Path -LiteralPath $dest) {",
      "    if ((Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash -eq $sha.ToUpper()) { Write-Host \"Already installed: $dest\"; Remove-Item -LiteralPath $tmp; return }",
      "    $bak = \"$dest.bak-\" + (Get-Date -Format 'yyyyMMdd-HHmmss'); Move-Item -LiteralPath $dest -Destination $bak; Write-Host \"Kept your old $name as $bak\"",
      "  }",
      "  Move-Item -LiteralPath $tmp -Destination $dest",
      "  Write-Host \"Installed: $dest\"",
      "  Write-Host 'Turn it on in Minecraft: Options, Resource Packs.'",
      "}"
    ].join("\n");
  }

  function update() {
    var o = os.value, l = launcher.value;
    var needsInstance = l === "prism" || l === "curseforge" || l === "modrinth";
    instanceLabel.hidden = !needsInstance;
    folderLabel.hidden = l !== "other";
    var inst = instance.value.trim(), fold = folder.value.trim();
    note.textContent = l === "other"
      ? "Paste your instance folder, or its resourcepacks folder."
      : l === "curseforge"
        ? "If the command can't find your CurseForge instance, choose Other launcher and paste the instance folder."
        : needsInstance ? "Use the instance name shown in your launcher." : "";
    if ((needsInstance && !inst) || (l === "other" && !fold)) {
      out.value = needsInstance ? "Enter your instance name to get the command." : "Paste your instance folder to get the command.";
      return;
    }
    out.value = o === "windows" ? winCmd(winCands(l, inst, fold)) : unixCmd(unixCands(o, l, inst, fold), l === "other");
  }
  [os, launcher, instance, folder].forEach(function (el) { el.addEventListener("input", update); el.addEventListener("change", update); });
  update();
})();
