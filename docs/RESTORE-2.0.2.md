# Ponto de retorno: OneChurch 2.0.2

Preservado em 03/12/2026, antes da ampliação para agenda pública.

- Tag no GitHub: `v2.0.2-stable`.
- Commit: `88d31eb262c47b626f19f2fecdc7f3b66f3ce1af`.
- Android: pacote `br.org.onechurch.app`, versão 2.0.2, versionCode 3.
- Web Vercel: `dpl_9LJqaVhNQePZbn2W2ni6cTrJWm1q`, endereço original `https://onechurch-detbdgk8s-one-church1.vercel.app`.
- Backend: cinco migrations, até `20261202190000_secretary_access.sql`.

## Cópias locais

Pasta `backups/stable-2.0.2-2026-12-03/`:

- `OneChurch-2.0.2.apk`: APK original assinado.
- `OneChurch-web-2.0.2.tar.gz`: arquivos públicos obtidos da versão em produção, incluindo HTML, bundle e imagens institucionais.
- `OneChurch-v2.0.2-source.zip`: código da tag estável.
- `OneChurch-v2.0.2.git.bundle`: histórico completo necessário para a tag, sem referências temporárias do Codex.
- `manifest.json`: versões, identificação da implantação e SHA-256 dos arquivos.

Os artefatos ficam fora do Git. A tag e o código estão também no GitHub. Convém copiar a pasta de backup para outro armazenamento para preservar também os binários se este computador for perdido.

## Recuperar o código sem apagar o trabalho novo

```powershell
git fetch origin --tags
git worktree add ../OneChurch-restore-2.0.2 -b codex/restore-2.0.2 v2.0.2-stable
```

Se o repositório remoto estiver indisponível, execute `git clone --branch v2.0.2-stable OneChurch-v2.0.2.git.bundle OneChurch-restore` a partir da pasta do backup. Esse procedimento foi testado em uma pasta separada e recuperou o commit original. A tag abre em modo de consulta; crie uma branch com `git switch -c codex/restore-2.0.2` antes de fazer mudanças. Para recompilar, execute `npm ci` e configure novamente as variáveis públicas Supabase; credenciais não foram incluídas no backup.

## Voltar a web

Na Vercel, promova novamente a implantação indicada acima, após confirmar que ela ainda está disponível. Alternativamente, publique uma nova implantação a partir da tag estável ou dos arquivos web arquivados. Promover/restaurar altera o site em produção: não execute os passos apenas para consultar a versão antiga.

## Voltar o Android

O APK original está guardado, mas o Android normalmente bloqueia instalar um `versionCode` menor sobre uma versão mais recente. Para preservar dados locais e login, prefira recompilar o código da tag com um `versionCode` maior que o instalado e com a mesma assinatura. Não desinstale o aplicativo apenas para voltar a versão sem avaliar os dados locais. Dados da igreja ficam no Supabase.

## Banco de dados e arquivos privados

Este é um ponto de retorno do software, não uma cópia dos registros, contas Auth, fotos e assinaturas do Supabase. Nenhum banco de produção foi apagado, exportado ou restaurado. Restaurar a tag não restaura dados alterados depois dela. As primeiras migrations da ampliação serão aditivas: a aplicação 2.0.2 continuará usando as tabelas e RPCs anteriores. Não reverta migrations com exclusão de tabelas para voltar a interface antiga. A recuperação de dados exige backup próprio do Supabase/PostgreSQL e Storage.
