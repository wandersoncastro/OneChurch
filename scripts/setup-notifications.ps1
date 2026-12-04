param([string]$ProjectRef='sxfecgcyqganktyzgkxg')
$ErrorActionPreference='Stop'
if ($ProjectRef -notmatch '^[a-z]{20}$') { throw 'Referência de projeto inválida.' }
$workspace=Split-Path $PSScriptRoot -Parent
$temporary=Join-Path $workspace 'tmp'
New-Item -ItemType Directory -Path $temporary -Force | Out-Null
$bytes=New-Object byte[] 32
$rng=[System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
$workerSecret=([BitConverter]::ToString($bytes)).Replace('-','').ToLowerInvariant()
$envPath=Join-Path $temporary 'push-worker.env'
$sqlPath=Join-Path $temporary 'push-worker.sql'
Set-Content -LiteralPath $envPath -Value "PUSH_WORKER_SECRET=$workerSecret" -Encoding utf8
npx --yes supabase@3.5.0 secrets set --env-file $envPath --remote=$ProjectRef --yes
if ($LASTEXITCODE -ne 0) { throw 'Não foi possível configurar a função de envio.' }
# Keep the capability in Vault. Cron's stored SQL contains only its lookup name.
$statement=@"
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
do `$setup`$
declare secret_id uuid;
begin
 select id into secret_id from vault.secrets where name='onechurch_push_worker';
 if secret_id is null then
   perform vault.create_secret('$workerSecret','onechurch_push_worker','OneChurch notification dispatcher');
 else
   perform vault.update_secret(secret_id,'$workerSecret','onechurch_push_worker','OneChurch notification dispatcher');
 end if;
end `$setup`$;
select cron.schedule('onechurch-notifications','* * * * *',`$job`$
 select net.http_post(
   url:='https://$ProjectRef.supabase.co/functions/v1/dispatch-notifications',
   headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='onechurch_push_worker')),
   body:='{}'::jsonb,timeout_milliseconds:=55000
 );
`$job`$);
"@
Set-Content -LiteralPath $sqlPath -Value $statement -Encoding utf8
# CLI output is not echoed: SQL errors could otherwise include the secret literal.
$ErrorActionPreference='Continue'
try {
  $setupOutput = npx --yes supabase@3.5.0 db query --remote=$ProjectRef --file $sqlPath --yes 2>&1
  $setupExit=$LASTEXITCODE
} finally { $ErrorActionPreference='Stop' }
Remove-Item -LiteralPath $envPath,$sqlPath -Force
$workerSecret=$null
if ($setupExit -ne 0) { throw 'Falha ao ativar o agendamento. O erro foi retido para não expor credenciais. Verifique as extensões pg_cron, pg_net e Vault.' }
Write-Output 'Agendamento OneChurch configurado: execução a cada minuto, credencial no Vault.'
