# Configuração do ambiente OneChurch

- Repositório: https://github.com/wandersoncastro/OneChurch
- Branch local: `codex/expo-supabase`.
- Supabase: projeto `OneChurch`, referência `sxfecgcyqganktyzgkxg`, organização `wandersoncastro's Org`.
- Supabase URL: `https://sxfecgcyqganktyzgkxg.supabase.co`.
- Região existente: `us-west-2`; plano Free.
- Cadastro público de usuários do aplicativo desabilitado no Supabase; confirmação de e-mail mantida habilitada.
- Vercel: projeto criado e vinculado ao time `one-church1`, projeto `onechurch`, raiz do repositório, preset Other, instalação `npm ci`, build `npm run build` e saída `apps/onechurch/dist`.
- URL pública de produção: **https://onechurch-ten.vercel.app**. O alias com o nome do time pode exigir login Vercel; não desabilitamos essa proteção.
- Variáveis `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` configuradas em Production e Preview. Nenhuma chave administrativa no frontend.
- GitHub: commits enviados a `main` e `codex/expo-supabase`; produção vinculada a `main`.
- Quatro migrations aplicadas no Supabase: schema inicial, Storage privado, validações e implementações privilegiadas no schema não exposto `private`.
- Oito tabelas públicas com RLS. Bucket `church-media` privado, limitado a imagens de até 2 MB.
- Edge Function `manage-user` publicada, validando bearer token e perfil administrativo no servidor.
- Auth: URL oficial de produção configurada, redirects de desenvolvimento e aplicativo, senha mínima de 10 caracteres. As configurações remotas não declaradas no arquivo local foram preservadas.
- `supabase db advisors`: nenhum aviso/erro no nível WARN após os ajustes.
- Testes locais: 15 aprovados. Testes remotos confirmaram bloqueio de leitura anônima das oito tabelas, relatórios protegidos, função administrativa rejeitando tokens ausentes/inválidos e bundle web conectado ao projeto correto.
- Logs Vercel consultados no intervalo suportado pelo plano Hobby: nenhum erro de runtime retornado. A aplicação é estática; o backend está no Supabase.

**Primeiro acesso pendente:** criar o primeiro usuário em Authentication → Users → Create new user, com e-mail confirmado e senha definida pelo proprietário. Em seguida, entrar na aplicação e informar nome da sede e do administrador. A validação autenticada completa depende dessa etapa; não criamos senha padrão nem enviamos convites por e-mail.

Os acessos oficiais do Git Credential Manager, Supabase CLI e Vercel CLI foram autorizados pelo proprietário, com o Vercel limitado ao time OneChurch. Tokens e arquivos locais dessas ferramentas não estão no Git.

Dados SQLite antigos não foram importados. A carteirinha com layout original/assinaturas e os binários mobile assinados continuam pendentes, conforme o README.
