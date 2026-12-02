# Configuração do ambiente OneChurch

- Repositório: https://github.com/wandersoncastro/OneChurch
- Branch local: `codex/expo-supabase`.
- Supabase: projeto `OneChurch`, referência `sxfecgcyqganktyzgkxg`, organização `wandersoncastro's Org`.
- Supabase URL: `https://sxfecgcyqganktyzgkxg.supabase.co`.
- Região existente: `us-west-2`; plano Free.
- Cadastro público de usuários do aplicativo desabilitado no Supabase; confirmação de e-mail mantida habilitada.
- Vercel: importação preparada para o time `one-church1`, projeto `onechurch`, raiz do repositório, preset Other, instalação `npm ci`, build `npm run build` e saída `apps/onechurch/dist`.
- Variáveis públicas preparadas no formulário de importação Vercel. Nenhuma chave administrativa deve entrar no frontend.

Ainda não houve push dos commits, criação/deploy confirmado na Vercel ou aplicação das migrations no Supabase hospedado. O login dos sites não concede acesso às ferramentas locais: a autorização do Git Credential Manager e das CLIs precisa ser concluída separadamente.
