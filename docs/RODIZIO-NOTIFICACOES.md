# Rodízio e avisos — 2.2.0

## Rodízio de portaria

Na gestão, o Administrador abre **Agenda e escalas → Gerenciar equipe e indisponibilidades**. Escolha a congregação e inclua seus membros ativos na equipe. Retirar alguém da fila preserva a data de entrada e o histórico; reativá-lo mantém essa data.

A ordem confirmada pelo usuário é: quem nunca serviu primeiro; depois quem está há mais tempo sem servir; empate pela data de entrada na equipe e, somente se idêntica, pelo ID estável. A última atuação vem das participações de portaria marcadas **Realizado**, atribuídas à pessoa que efetivamente atuou. Escalas futuras e faltas não contam como serviço prestado.

Registre indisponibilidades com início/fim no horário de Brasília. O servidor rejeita novas participações nesses períodos. Se já houver escala, a tela informa a quantidade de conflitos para revisão; uma declaração de indisponibilidade não apaga uma participação.

Abra **Montar escala → Consultar sugestão do rodízio** na ocorrência desejada. Revise a ordem, os motivos de exclusão e as vagas sem candidato. **Preencher vagas automaticamente** recalcula a disponibilidade no servidor, ocupa somente vagas de portaria e mantém os participantes existentes. O preenchimento é por ocorrência futura, com confirmação pendente e histórico. Não há geração automática de um mês inteiro.

## Avisos no site e no aplicativo

Na área pública, **Avisos** permite seguir congregações neste aparelho, sem login. Publicar um compromisso futuro cria um aviso; mudanças de título, descrição pública, local, horário ou cancelamento criam atualizações. Alterações de observações internas, escala ou apenas nome do dirigente não geram avisos. Despublicar remove os avisos e a fila correspondente. Uma notificação já entregue ao celular não pode ser recolhida.

Os avisos exibem somente dados públicos; motivos de indisponibilidade, portaria, membros e financeiro permanecem privados. A lista mostra os 200 avisos mais recentes, filtrados pelas congregações seguidas. As preferências ficam no aparelho/navegador e não são sincronizadas com uma conta.

## Push com o aplicativo fechado: ativação pendente

Progresso da configuração: projeto Expo `019f2fc1-5e69-4295-b8fd-d1e9e181c8f3`, equipe `wcastro8s-team`; CLI autenticada. Projeto Firebase `onechurch-87f0c` e app Android `br.org.onechurch.app` cadastrados. A geração da credencial foi autorizada pelo usuário, mas o download no navegador integrado não forneceu um arquivo acessível. Antes de gerar outra chave, verificar as chaves dessa conta de serviço e revogar qualquer chave recém-criada que não tenha sido recuperada/usada. Ainda faltam os arquivos locais, o cadastro da credencial FCM v1 no Expo, o novo build e o teste físico; manter `EXPO_PUBLIC_PUSH_ENABLED` desativado até concluir.

O backend de envio está implementado com Expo Push, fila, tentativas com intervalo, bloqueio por lote, tickets, conferência de recibos após 15 minutos e desativação de dispositivos revogados. Isso não significa que o Android já esteja recebendo push: faltam as contas Expo/Firebase e a configuração FCM. O APK 2.2.0 mantém essa opção desativada e oferece avisos dentro do aplicativo.

Passos assistidos para ativar, sem colar senhas ou chaves no chat:

1. Criar uma conta em [Expo](https://expo.dev/signup) e entrar na ferramenta oficial com `npx eas-cli login`.
2. Criar/vincular um projeto Expo para OneChurch e guardar seu ID em `EXPO_PUBLIC_EAS_PROJECT_ID`.
3. Entrar no [Firebase Console](https://console.firebase.google.com/), criar o projeto OneChurch e registrar o Android com o pacote **br.org.onechurch.app**.
4. Baixar `google-services.json` para uma pasta privada/ignorada. Informar seu caminho em `GOOGLE_SERVICES_FILE` no build. O arquivo não entra no Git.
5. Configurar Firebase Cloud Messaging v1 no projeto e cadastrar sua credencial de serviço no EAS pela ferramenta oficial. A chave privada não deve entrar no app, no Git nem no chat.
6. Configurar `EXPO_PUBLIC_PUSH_ENABLED=true` somente depois dessas credenciais estarem corretas e gerar um novo APK com código de versão maior que 5.
7. Instalar em aparelho físico, seguir uma congregação e ativar as notificações conscientemente. Testar publicação, alteração, cancelamento e revogação com autorização, sem disparar testes para usuários reais indiscriminadamente.

Referência: [configuração oficial do Expo Push](https://docs.expo.dev/push-notifications/push-notifications-setup/).

## Operação e segurança

Migrações aditivas: `202612040001_porter_rotation.sql` e `202612040002_notifications.sql`. Não alteram o financeiro nem ampliam as permissões da Secretaria, Tesouraria ou Consulta.

Funções `push-register` e `dispatch-notifications`: a primeira valida a capacidade secreta de cada aparelho; a segunda exige `PUSH_WORKER_SECRET`, nunca distribuído ao aplicativo. O banco guarda apenas o hash da capacidade do aparelho. As RPCs de envio são exclusivas de `service_role`.

`scripts/setup-notifications.ps1` configura o segredo no ambiente da Edge Function e no Vault, e agenda `onechurch-notifications` a cada minuto via pg_cron/pg_net. Arquivos intermediários são ignorados e removidos após a configuração. Reexecutar troca a credencial nos dois lados. O script nunca deve ter seu conteúdo temporário registrado em logs.

Envio externo tem semântica de pelo menos uma tentativa: uma interrupção depois de o provedor aceitar e antes de o ticket ser salvo pode causar duplicidade. Aceite pelo Expo não comprova visualização pelo usuário. Entregas sem recibo por 24 horas e tentativas esgotadas são encerradas com erro.

Os pontos de retorno `v2.0.2-stable` e `v2.1.0` permanecem preservados. Voltar o código não requer apagar tabelas novas; restauração de dados exige backup próprio do banco, Auth e Storage.

## Validação da entrega

Em 03/12/2026: 42 testes automatizados passaram, além do TypeScript, exportação web e compilação Android. Migrações e funções foram aplicadas no Supabase; o agendamento respondeu HTTP 200 sem dispositivos cadastrados. A checagem remota confirmou bloqueio anônimo das tabelas internas e do disparador. A aba Avisos foi conferida em produção, inclusive com largura de 390 px e sem rolagem horizontal. A gestão foi validada pelos testes de banco e compilação; falta teste de aceitação em aparelho físico e de push após configurar as contas.

APK: `output/android/OneChurch-2.2.0.apk`, versão 2.2.0, código 5, pacote `br.org.onechurch.app`, 72.444.794 bytes. SHA-256: `443751326f6baf0c82772b4df25070ecc595623fbd041ce89351d4503d8cbfc5`. A assinatura foi validada e é a mesma do APK 2.1.0, permitindo atualização sem desinstalação.
