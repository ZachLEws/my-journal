# Runs an npm script for the Rust version: powershell -File scripts/rust.ps1 rust:dist
# On a computer without the Windows SDK, point this at a copy of it unpacked from NuGet
# (Microsoft.Windows.SDK.CPP and .x64) in %LOCALAPPDATA%\winsdk-portable. Otherwise nothing changes.
$ErrorActionPreference = 'Stop'
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
$sdk = "$env:LOCALAPPDATA\winsdk-portable"
if (Test-Path "$sdk\microsoft.windows.sdk.cpp") {
  $vc = (Get-ChildItem "$env:ProgramFiles*\Microsoft Visual Studio\*\*\VC\Tools\MSVC\*" | Sort-Object Name | Select-Object -Last 1).FullName
  if (-not $vc) { throw 'The Visual Studio C++ compiler is not installed.' }
  $include = (Get-ChildItem "$sdk\microsoft.windows.sdk.cpp\c\Include" | Select-Object -Last 1).FullName
  $bin = (Get-ChildItem "$sdk\microsoft.windows.sdk.cpp\c\bin" -Directory -Filter '10.*' | Select-Object -Last 1).FullName
  $lib = "$sdk\microsoft.windows.sdk.cpp.x64\c"
  $env:VCINSTALLDIR = (Split-Path (Split-Path (Split-Path $vc))) + '\'
  $env:VSCMD_ARG_TGT_ARCH = 'x64'
  $env:Path = "$vc\bin\Hostx64\x64;$bin\x64;$env:Path"
  $env:INCLUDE = "$vc\include;$include\ucrt;$include\um;$include\shared;$include\winrt"
  $env:LIB = "$vc\lib\x64;$lib\ucrt\x64;$lib\um\x64"
  $env:RC = "$bin\x64\rc.exe"
}
npm.cmd run @args
exit $LASTEXITCODE
