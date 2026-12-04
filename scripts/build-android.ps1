param([switch]$EnablePush)
$ErrorActionPreference = 'Stop'
$workspace = Split-Path $PSScriptRoot -Parent
$app = Join-Path $workspace 'apps/onechurch'
$env:EXPO_PUBLIC_PUSH_ENABLED='false'
if ($EnablePush) {
  $firebaseConfig=Join-Path $workspace 'tmp/firebase/google-services.json'
  if (-not (Test-Path -LiteralPath $firebaseConfig)) { throw 'Missing tmp/firebase/google-services.json.' }
  $firebaseData=Get-Content -LiteralPath $firebaseConfig -Raw | ConvertFrom-Json
  if ($firebaseData.project_info.project_id -ne 'onechurch-87f0c' -or -not ($firebaseData.client | Where-Object { $_.client_info.android_client_info.package_name -eq 'br.org.onechurch.app' })) { throw 'Firebase project or Android package mismatch.' }
  $env:GOOGLE_SERVICES_FILE=$firebaseConfig
  $env:EXPO_PUBLIC_PUSH_ENABLED='true'
} else { Remove-Item Env:GOOGLE_SERVICES_FILE -ErrorAction SilentlyContinue }
if (-not $env:JAVA_HOME) {
  $studioJdk = 'C:/Program Files/Android/Android Studio/jbr'
  if (Test-Path "$studioJdk/bin/java.exe") { $env:JAVA_HOME = $studioJdk }
}
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
if (-not (Test-Path "$env:JAVA_HOME/bin/java.exe")) { throw 'Configure JAVA_HOME com o JDK do Android Studio.' }
if (-not (Test-Path "$env:ANDROID_HOME/platforms")) { throw 'Configure o Android SDK no Android Studio.' }
# Keep extracted React Native header paths below the Windows/Ninja path limit.
$env:GRADLE_USER_HOME = Join-Path $workspace '.g'
$env:NODE_ENV = 'production'
Push-Location $app
try {
  node ../../node_modules/expo/bin/cli prebuild --platform android --no-install
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o projeto Android.' }
  Push-Location android
  try {
    ./gradlew.bat :app:assembleRelease --no-daemon --console=plain
    if ($LASTEXITCODE -ne 0) { throw 'Falha na compilação Android.' }
  } finally { Pop-Location }
  $destination = Join-Path $workspace 'output/android'
  New-Item -ItemType Directory -Path $destination -Force | Out-Null
  Copy-Item -LiteralPath "$app/android/app/build/outputs/apk/release/app-release.apk" -Destination "$destination/OneChurch-teste.apk" -Force
  Write-Output "APK de teste: $destination/OneChurch-teste.apk"
} finally { Pop-Location }
