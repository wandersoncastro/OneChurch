# OneChurch · Web, Android e iOS

A implementação principal está em **`apps/onechurch`**, com **React Native + Expo + TypeScript**. Web e aplicativos usam o mesmo Supabase para autenticação, PostgreSQL e armazenamento privado. A versão web está configurada para Vercel.

Os projetos em `onechurch`, `dizimos_project`, `carteirinha_export` e `carteirinha_export_v2` são referências preservadas no Git. O servidor SQLite da primeira versão não é o backend da nova aplicação e não deve ser publicado na Vercel.

## Começar

Requer Node.js 24 e npm. Na raiz deste repositório:

```powershell
npm ci
Copy-Item apps/onechurch/.env.example apps/onechurch/.env
```

Depois de configurar Supabase conforme [DEPLOY.md](docs/DEPLOY.md), preencha `apps/onechurch/.env` com a URL e a chave **publicável** do projeto. Nunca use `service_role` no aplicativo, em uma variável `EXPO_PUBLIC_*` ou no Git.

```powershell
npm run web
```

Sem as variáveis, a tela inicial oferece uma demonstração **somente leitura**, identificada como fictícia. Ela não simula gravações nem representa uma conexão ativa com Supabase.

## Funcionalidades implementadas

- Login Supabase Auth e configuração inicial da sede pelo primeiro administrador autenticado.
- Perfis de administração, tesouraria, secretaria e consulta; abrangência geral ou restrita a uma congregação, validada com RLS no banco.
- Cadastro e edição de congregações e membros, com foto e assinatura opcionais em bucket privado.
- Dízimos vinculados a membro ativo da congregação, ofertas identificadas ou anônimas e despesas com tipo cadastrado.
- Valores inteiros em centavos; estorno com motivo; histórico de auditoria no banco; lançamentos sem edição/descarte direto pelo cliente.
- Relatórios agregados no PostgreSQL por período, congregação e tipo de despesa, sem truncar totais no limite de linhas da API; exportação CSV.
- Assinaturas de pastor e tesoureiros; comprovante de dízimo com assinatura do autor do lançamento, valor por extenso e histórico preservado na primeira emissão.
- PNG do comprovante: download e compartilhamento de arquivo em navegadores compatíveis; seletor nativo no Android/iOS. Nenhuma mensagem é enviada automaticamente.
- Gerenciamento de usuários por Edge Function, com verificação do administrador no servidor. A chave administrativa fica apenas no ambiente da função.

**Carteirinha:** prévia de frente e verso integrada ao cadastro, com a arte institucional e as posições do modelo correto `carteirinha_export/index.html`, incluindo os fundos PNG originais, foto circular e cores/tipografia declaradas no HTML, foto do membro e assinaturas do membro/pastor. O atalho na grade e no cadastro já seleciona o membro. **Imprimir** abre a impressão; **Salvar PDF** gera uma folha A4 com as duas faces no tamanho físico de 85,6 × 53,9 mm. Campos/imagens ausentes são indicados na tela; não são substituídos pelos dados de exemplo. Membros inativos não podem emitir. QR e símbolos institucionais são os arquivos fornecidos no modelo, sem serviço de verificação de identidade por QR.

## Aplicativos para celular

```powershell
npm start
```

Use o Expo Go compatível com SDK 58 para desenvolvimento. Android e iPhone podem se conectar ao servidor de desenvolvimento pela rede local. O aplicativo deve estar configurado com as variáveis Supabase antes de abrir cadastros reais.

Perfis EAS estão em `apps/onechurch/eas.json`: APK de teste Android, simulador iOS e produção para as lojas. Veja [MOBILE.md](docs/MOBILE.md). As compilações JavaScript/Hermes das duas plataformas foram verificadas; **isso não equivale a um APK/IPA assinado**. Esses binários precisam do projeto Expo e, para iPhone físico/distribuição, das credenciais Apple pertinentes.

## Publicação

Veja [DEPLOY.md](docs/DEPLOY.md) para criar Supabase, aplicar migrations, publicar a função administrativa e configurar Vercel. O `vercel.json` da raiz exporta `apps/onechurch/dist`.

Ambiente web publicado: **https://onechurch-ten.vercel.app**. Supabase, Vercel e o repositório https://github.com/wandersoncastro/OneChurch estão vinculados. Veja [DEPLOYMENT-STATUS.md](docs/DEPLOYMENT-STATUS.md) para o estado verificado. O primeiro usuário administrador do aplicativo ainda precisa ser criado; não há binário mobile distribuído.

## Validar

```powershell
npm run typecheck
npm test
npm run build
npm run preview
```

A prévia da compilação web abre em http://127.0.0.1:3100. Os testes executam as migrations e políticas em PostgreSQL via PGlite, sem tocar no banco da igreja. Incluem isolamento de congregação, tentativas de elevação de perfil, acesso inativo, estornos, histórico de assinaturas e relatórios com mais de mil registros. Auth, Storage real e Edge Functions ainda precisam de validação após a conexão ao projeto Supabase.

Para verificar o empacotamento nativo:

```powershell
cd apps/onechurch
npx expo export --platform android --platform ios --output-dir dist-native
```

## Dados antigos e Git

O banco SQLite existente foi preservado e está ignorado pelo Git. A migração para Supabase **não importou dados reais**. Para preparar uma exportação local sem senhas/hashs:

```powershell
node scripts/export-legacy.mjs
```

O resultado fica em `migration-data`, também ignorado. A importação exige mapear IDs antigos para UUIDs, cadastrar contas Supabase Auth, carregar fotos/assinaturas e conciliar os totais. Não copie hashes scrypt do servidor antigo para o Supabase Auth.

O repositório local usa a branch `codex/expo-supabase`; o código foi enviado para ela e para `main` em `wandersoncastro/OneChurch`. Bancos, arquivos de ambiente, credenciais de ferramentas, exportações, dependências e binários ficam fora do Git. A Vercel publica a branch `main`.

## Estrutura

```text
apps/onechurch/       Aplicativo universal Expo / React Native
supabase/migrations/ Schema, RLS, financeiro, assinaturas e Storage
supabase/functions/  Administração de usuários
tests/               Testes PostgreSQL e regras de comprovantes
scripts/             Prévia local e exportação do SQLite
docs/                Publicação e builds móveis
.github/workflows/   Typecheck, testes e build web no GitHub Actions
```

Há avisos moderados de auditoria na cadeia de ferramentas Expo/fingerprint/minimatch desta versão; não foi aplicado o downgrade para Expo 52 sugerido pelo `npm audit`, por incompatibilidade com a base SDK 58. Revise a atualização oficial antes de uma publicação operacional. Não há avisos de severidade alta ou crítica no resultado verificado.
