# OneChurch · Web, Android e iOS

A implementação principal está em **`apps/onechurch`**, com **React Native + Expo + TypeScript**. Web e aplicativos usam o mesmo Supabase para autenticação, PostgreSQL e armazenamento privado. A versão web está configurada para Vercel.

Os projetos em `onechurch`, `dizimos_project`, `carteirinha_export` e `carteirinha_export_v2` são referências preservadas no Git. O servidor SQLite da primeira versão não é o backend da nova aplicação e não deve ser publicado na Vercel.

## Versão estável e evolução

A versão anterior está preservada na tag **`v2.0.2-stable`**. O guia [RESTORE-2.0.2.md](docs/RESTORE-2.0.2.md) registra código, APK, arquivos web e instruções de retorno. As cópias locais ficam em `backups/stable-2.0.2-2026-12-03/`, fora do Git; não incluem os dados privados do Supabase.

O [plano de evolução](docs/plans/EVOLUCAO.md) acompanha o documento fornecido pelo usuário. A primeira etapa acrescenta a agenda pública sem login, mantendo a gestão em **Entrar / Gestão**. A nova gestão de agenda e escalas está disponível ao Administrador; os demais perfis conservam os acessos anteriores.

A versão **2.3.0** acrescenta funções ministeriais com histórico datado, departamentos gerais e locais, liderança e acessos vinculados às responsabilidades. Consulte [Funções, departamentos e acessos](docs/FUNCOES-DEPARTAMENTOS.md). Dirigentes consultam o financeiro local; tesoureiros de departamento acessam somente seu departamento. A versão anterior está preservada em `v2.2.1`.

A versão **2.4.0** inclui [projetos de arrecadação e carnês](docs/PROJETOS-DEPARTAMENTOS.md), integrados ao caixa de cada departamento, com ofertas avulsas, despesas e pagamentos parciais. A versão 2.3.0 continua preservada na tag `v2.3.0`.

A versão **2.5.0** acrescenta [atas de cultos](docs/ATAS-CULTOS.md), com membros e convidados, hinos da Harpa, leituras e pregações, demais participações, histórico e impressão A4. A versão 2.4.0 segue preservada.

A versão **2.6.0** acrescenta o [relatório de oportunidades e rodízio](docs/RELATORIO-OPORTUNIDADES.md): última participação, dias sem oportunidade e contagem por período, tipo e congregação.

A versão **2.7.0** acrescenta [abertura e fechamento mensal](docs/COMPETENCIAS-MENSAIS.md), com competência global da igreja, saldo acumulado positivo ou negativo e reabertura do último mês fechado. Somente o administrador inicia e opera o controle.

A versão **2.8.0** inclui [alertas para fechamento mensal](docs/ALERTAS-FECHAMENTO.md), com aviso na gestão e lembrete local opcional no celular no primeiro sábado, às 9h de Brasília.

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

- Agenda pública de cultos/eventos; publicação explícita, nome do dirigente opcional e observações internas restritas.
- Gestão de ocorrências avulsas/semanais, escala manual, conflitos de horário e histórico de substituições. Rodízio automático e notificações ficam para as próximas etapas.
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

Perfis EAS estão em `apps/onechurch/eas.json`: APK de teste Android, simulador iOS e produção para as lojas. Veja [MOBILE.md](docs/MOBILE.md). As compilações JavaScript/Hermes das duas plataformas foram verificadas; o APK Android também pode ser gerado localmente por `scripts/build-android.ps1`. A distribuição para iPhone exige as credenciais Apple pertinentes.

## Publicação

Veja [DEPLOY.md](docs/DEPLOY.md) para criar Supabase, aplicar migrations, publicar a função administrativa e configurar Vercel. O `vercel.json` da raiz exporta `apps/onechurch/dist`.

Ambiente web publicado: **https://onechurch-ten.vercel.app**. Supabase, Vercel e o repositório https://github.com/wandersoncastro/OneChurch estão vinculados. Veja [DEPLOYMENT-STATUS.md](docs/DEPLOYMENT-STATUS.md) para o estado verificado. O sistema já está conectado e tem APK Android de teste. Acesso à gestão usa as contas existentes; a agenda pública dispensa login.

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

Permissões locais para cadastrar, editar e excluir membros: [orientações da versão 2.9.1](docs/PERMISSOES-MEMBROS.md).

## Estrutura

Seletores com autocomplete, labels em negrito e linhas alternadas: [orientações da versão 2.11.0](docs/AUTOCOMPLETE.md).

Listagens paginadas, nomes em caixa alta e carregamento sob demanda: [orientações da versão 2.10.0](docs/PAGINACAO.md).

Comprovantes opcionais de despesas, formatos e regras de competência: [orientações da versão 2.9.0](docs/COMPROVANTES-DESPESAS.md).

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
