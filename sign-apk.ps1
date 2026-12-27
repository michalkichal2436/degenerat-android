# Windows PowerShell. Keep the signing directory private and outside the source archive.
param(
    [string]$Sdk = $env:ANDROID_HOME,
    [string]$JavaHome = $env:JAVA_HOME,
    [string]$Output = 'Degenerat-v1.0.apk'
)
$ErrorActionPreference = 'Stop'
if (-not $Sdk -or -not $JavaHome) { throw 'Set ANDROID_HOME and JAVA_HOME first.' }
$unsigned = Join-Path $PSScriptRoot 'app\build\outputs\apk\release\app-release-unsigned.apk'
$signer = Join-Path $Sdk 'build-tools\35.0.0\lib\apksigner.jar'
$java = Join-Path $JavaHome 'bin\java.exe'
$tool = Join-Path $JavaHome 'bin\keytool.exe'
foreach ($file in @($unsigned, $signer, $java, $tool)) {
    if (-not (Test-Path -LiteralPath $file)) { throw "Missing file $file" }
}
$dir = Join-Path $PSScriptRoot '.signing'
$key = Join-Path $dir 'release.p12'
$secret = Join-Path $dir 'password.dpapi'
if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
if (-not (Test-Path -LiteralPath $secret)) {
    if (Test-Path -LiteralPath $key) { throw 'The password file is missing. Restore it from the original profile.' }
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force |
        ConvertFrom-SecureString | Set-Content -LiteralPath $secret -Encoding ascii
}
$password = Get-Content -LiteralPath $secret | ConvertTo-SecureString
$env:DG_SIGN_PASS = [Net.NetworkCredential]::new('', $password).Password
try {
    if (-not (Test-Path -LiteralPath $key)) {
        & $tool -genkeypair -storetype PKCS12 -keystore $key -storepass:env DG_SIGN_PASS -alias viewer -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=Degenerat Viewer Local Build" -noprompt
        if ($LASTEXITCODE -ne 0) { throw 'Key generation failed' }
    }
    & $java -jar $signer sign --ks $key --ks-key-alias viewer --ks-pass env:DG_SIGN_PASS --v4-signing-enabled false --out $Output $unsigned
    if ($LASTEXITCODE -ne 0) { throw 'Signing failed' }
    & $java -jar $signer verify --verbose --print-certs $Output
    if ($LASTEXITCODE -ne 0) { throw 'Signature verification failed' }
    Get-FileHash -LiteralPath $Output -Algorithm SHA256
} finally {
    Remove-Item Env:\DG_SIGN_PASS
    $password.Dispose()
}
