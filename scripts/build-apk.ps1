$ErrorActionPreference = "Stop"
$env:JAVA_HOME = "D:\JDK\JDK21"
$env:ANDROID_HOME = "D:\AndroidSdk"
$env:ANDROID_SDK_ROOT = "D:\AndroidSdk"
$env:PATH = "D:\JDK\JDK21\bin;" + $env:PATH

Set-Location "E:\1SoupDaily\Fun\xx1ove\app"
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

npx cap sync android
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Set-Location "E:\1SoupDaily\Fun\xx1ove\app\android"
.\gradlew.bat assembleRelease --no-daemon
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$src = "E:\1SoupDaily\Fun\xx1ove\app\android\app\build\outputs\apk\release\app-release.apk"
$dest = "E:\1SoupDaily\Fun\xx1ove\小小手账-demo.apk"
Copy-Item $src $dest -Force
Write-Host "APK 已更新: $dest"
