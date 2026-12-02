# Conectar Supabase e Vercel

O ambiente deste repositório já está conectado: [aplicação pública](https://onechurch-ten.vercel.app), projeto Supabase `sxfecgcyqganktyzgkxg`, time Vercel `one-church1` e projeto `onechurch`. As instruções abaixo também servem para manutenção e novas instalações. Consulte `DEPLOYMENT-STATUS.md` antes de repetir a configuração inicial.

## 1. Criar Supabase

Crie um projeto na sua conta e escolha a região adequada para os usuários. Guarde a senha do banco fora do repositório. A aplicação usa a URL e a chave publicável, conforme o [guia oficial React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native).

Instale/use a CLI oficial:

```powershell
npx --yes supabase@3.5.0 login --output-format text --agent no
npx --yes supabase@3.5.0 link --project-ref SEU_PROJECT_REF
npx --yes supabase@3.5.0 db push --remote=SEU_PROJECT_REF --dry-run
npx --yes supabase@3.5.0 db push --remote=SEU_PROJECT_REF --yes
npx --yes supabase@3.5.0 functions deploy manage-user --remote=SEU_PROJECT_REF --use-api --yes
```

Execute da raiz do repositório. As migrations criam tabelas, funções, políticas e o bucket privado `church-media`. A chave administrativa usada por `manage-user` é a variável de servidor `SUPABASE_SERVICE_ROLE_KEY`, disponível no ambiente padrão das Edge Functions; nunca a configure no Expo/Vercel web.

A CLI v3 usa o banco **local** por padrão. O parâmetro explícito `--remote=...` seleciona o projeto hospedado; revise o alvo e a simulação antes da confirmação de escrita. As implementações privilegiadas dos RPCs ficam no schema não exposto `private`; os pontos de entrada públicos são wrappers sem elevação de privilégios.

`verify_jwt=false` da função permite os formatos atuais de chave. **Não significa acesso livre:** o handler valida o bearer token com `auth.getUser()` e consulta o perfil administrativo ativo antes de qualquer operação.

Alternativa sem CLI para schema: execute os arquivos SQL da pasta `supabase/migrations` em ordem no SQL Editor. A função administrativa ainda precisa ser publicada separadamente para o cadastro de usuários funcionar.

## 2. Primeiro administrador

No painel Supabase:

1. Desabilite o cadastro público de usuários em Authentication. O `config.toml` já o desabilita no desenvolvimento local; confirme a configuração do projeto hospedado no painel.
2. Crie o primeiro usuário em Authentication → Users, com e-mail confirmado e senha escolhida por você.
3. Preencha `apps/onechurch/.env` a partir do exemplo.
4. Abra o aplicativo e entre com essa conta.
5. Informe o nome da sede e do administrador. O RPC `bootstrap_church` permite essa operação uma única vez, sob bloqueio transacional.

Os demais usuários são criados pela administração na aplicação. Desativar um perfil impede acesso a dados por RLS mesmo enquanto existir um token Auth válido.

## 3. Vercel

Importe o repositório remoto na sua conta Vercel. Configure:

| Item | Valor |
|---|---|
| Root Directory | Raiz do repositório |
| Framework | Other |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `apps/onechurch/dist` |
| Variável pública | `EXPO_PUBLIC_SUPABASE_URL` |
| Variável pública | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |

O `vercel.json` já contém os comandos e o fallback da SPA. A exportação segue o [fluxo oficial Expo para web](https://docs.expo.dev/guides/publishing-websites/). Defina as variáveis para Preview e Production antes do build; elas são incorporadas ao JavaScript no momento da compilação. Modificar uma variável exige novo deploy.

Depois de obter a URL, configure o Site URL e Redirect URLs no Supabase Auth para esse endereço. Não exponha chaves administrativas como variáveis do build web.

## 4. Validar conectado

- Primeiro acesso, login, persistência de sessão e logout.
- Criar um usuário de congregação e confirmar que não acessa outra filial.
- Cadastro, foto e assinatura de membro; verificar upload e leitura no bucket privado.
- Dízimo, oferta, despesa e estorno; conferir os totais com a equipe de tesouraria.
- Assinatura do tesoureiro, emissão e download/compartilhamento do comprovante.
- Cadastro e desativação de usuários pela Edge Function.

Os testes automatizados locais validam o SQL em PostgreSQL com os papéis Auth simulados; eles não substituem essa validação da infraestrutura real.

## Dados preexistentes

Não substitua o banco antigo pela nova aplicação sem importar e conciliar os registros. A exportação somente leitura em `scripts/export-legacy.mjs` é a primeira etapa. As imagens embutidas no SQLite precisam ser convertidas em objetos do Storage e os relacionamentos precisam ser remapeados para UUIDs.
