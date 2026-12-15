# Rebuilds vendor/dunma-core.js from the DunMa IDE's TypeScript core.
# The browser build exposes the language as window.DunMa.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$ide = (Resolve-Path (Join-Path $here "..\..\Educ\Dunma\DunMa-IDE")).Path
$esbuild = Join-Path $ide "node_modules\.bin\esbuild.cmd"
$entry = Join-Path $ide "src\core\index.ts"
$out = Join-Path $here "..\vendor\dunma-core.js"

& $esbuild $entry --bundle --format=iife --global-name=DunMa --platform=browser "--outfile=$out"
if ($LASTEXITCODE -ne 0) { throw "esbuild failed with exit code $LASTEXITCODE" }
Write-Host "vendor/dunma-core.js rebuilt from $ide"
