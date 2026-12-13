param([switch]$Desativar)
$ErrorActionPreference = 'Stop'
$video = Join-Path $PSScriptRoot 'entrada.mp4'
$envFile = Join-Path $PSScriptRoot '../../.env.local'
$config = node "--env-file=$envFile" -e "console.log(process.env.CONTROL_ID_PHOTO_TARGETS)" | ConvertFrom-Json
$targets = @($config.PSObject.Properties.Value | Where-Object { $_.serial -ceq '0X0200/0017B7' })
if ($targets.Count -ne 1 -or $targets[0].url.TrimEnd('/') -ne 'http://192.168.1.129') { throw 'Confira o destino da facial em .env.local.' }
$base = $targets[0].url.TrimEnd('/')
function Invoke-FacialDisplay($path, $body, $query = '') {
    $type = 'application/octet-stream'
    if ($body -isnot [byte[]]) {
        $type = 'application/json'
        $body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Compress))
    }
    try {
        $result = Invoke-RestMethod -Method Post -Uri "$base/$path.fcgi?$query" -Body $body -ContentType $type -MaximumRedirection 0 -TimeoutSec 15
    } catch { throw "Falha ao executar $path na facial." }
    if ($result.error) { throw "O equipamento recusou $path." }
    return $result
}
Write-Host "iDFace Max $base - use apenas na rede local isolada (HTTP sem criptografia)."
if (!$Desativar) {
    $bytes = [IO.File]::ReadAllBytes($video)
    if (!$bytes.Length -or $bytes.Length -gt 2000000) { throw 'Tamanho de video invalido.' }
    Write-Host 'O envio substitui qualquer video de propaganda anterior. Guarde uma copia antes de continuar.'
    if ((Read-Host 'Digite SIM para enviar Entrada Academia') -ne 'SIM') { return }
}
$login = Read-Host 'Usuario administrador da facial'
$secret = Read-Host 'Senha da facial' -AsSecureString
$auth = Invoke-FacialDisplay login @{ login=$login; password=([Net.NetworkCredential]::new('', $secret)).Password }
if (!$auth.session) { throw 'Login recusado.' }
$q = 'session=' + [uri]::EscapeDataString($auth.session)
try {
    $info = Invoke-FacialDisplay system_information @{} $q
    if ($info.serial -cne $targets[0].serial -or [string]$info.device_id -ne $targets[0].deviceId) { throw 'Identidade da facial divergente.' }
    $fields = @{video_player=@('custom_video_enabled','hide_device_name','hide_clock','hide_logo')}
    $state = (Invoke-FacialDisplay get_configuration $fields $q).video_player
    if ($null -eq $state.custom_video_enabled) { throw 'Modo propaganda indisponivel.' }
    if (!$Desativar) {
        foreach ($key in $fields.video_player) {
            if ($null -eq $state.$key) { throw "Firmware sem suporte a $key." }
        }
        $null = Invoke-FacialDisplay send_video $bytes "$q&current=1&total=1"
        $null = Invoke-FacialDisplay set_configuration @{video_player=@{hide_clock='0';hide_device_name='1';hide_logo='1'}} $q
    }
    $enabled = [int](!$Desativar)
    $null = Invoke-FacialDisplay set_custom_video @{custom_video_enabled=$enabled} $q
    $check = (Invoke-FacialDisplay get_configuration $fields $q).video_player
    if ([string]$check.custom_video_enabled -ne "$enabled") { throw 'Modo propaganda nao confirmado.' }
    if ($Desativar) { Write-Host 'Modo propaganda desativado.'; return }
    if ($check.hide_device_name -ne '1' -or $check.hide_clock -ne '0' -or $check.hide_logo -ne '1') { throw 'Confira as opcoes de tela no equipamento.' }
    Write-Host 'Configuracao confirmada. Confira o serial e o relogio na tela de espera e teste o reconhecimento.'
} finally {
    try { $null = Invoke-FacialDisplay logout @{} $q } catch { Write-Warning 'Sessao sem confirmacao de encerramento.' }
}
