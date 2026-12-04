# Rodízio, avisos e notificações Android — 2.2.1

## Rodízio de portaria

Na gestão, o Administrador abre **Agenda e escalas → Gerenciar equipe e indisponibilidades**. Escolha a congregação e inclua seus membros ativos na equipe. Retirar alguém da fila preserva a data de entrada e o histórico; reativá-lo mantém essa data.

A ordem confirmada pelo usuário é: quem nunca serviu primeiro; depois quem está há mais tempo sem servir; empate pela data de entrada na equipe e, somente se idêntica, pelo ID estável. A última atuação vem das participações de portaria marcadas **Realizado**, atribuídas à pessoa que efetivamente atuou. Escalas futuras e faltas não contam como serviço prestado.

Registre indisponibilidades com início/fim no horário de Brasília. O servidor rejeita novas participações nesses períodos. Se já houver escala, a tela informa a quantidade de conflitos para revisão; uma declaração de indisponibilidade não apaga uma participação.

Abra **Montar escala → Consultar sugestão do rodízio** na ocorrência desejada. Revise a ordem, os motivos de exclusão e as vagas sem candidato. **Preencher vagas automaticamente** recalcula a disponibilidade no servidor, ocupa somente vagas de portaria e mantém os participantes existentes. O preenchimento é por ocorrência futura, com confirmação pendente e histórico. Não há geração automática de um mês inteiro.

## Avisos no site e no aplicativo

Na área pública, **Avisos** permite seguir congregações neste aparelho, sem login. Publicar um compromisso futuro cria um aviso; mudanças de título, descrição pública, local, horário ou cancelamento criam atualizações. Alterações de observações internas, escala ou apenas nome do dirigente não geram avisos. Despublicar remove os avisos e a fila correspondente. Uma notificação já entregue ao celular não pode ser recolhida.

Os avisos exibem somente dados públicos; motivos de indisponibilidade, portaria, membros e financeiro permanecem privados. A lista mostra os 200 avisos mais recentes, filtrados pelas congregações seguidas. As preferências ficam no aparelho/navegador e não são sincronizadas com uma conta.

## Push Android: configuração 2.2.1

Projeto Expo `019f2fc1-5e69-4295-b8fd-d1e9e181c8f3`, equipe `wcastro8s-team`, CLI autenticada. Projeto Firebase `onechurch-87f0c`, API FCM v1 ativa e app Android `br.org.onechurch.app` cadastrados. Os arquivos fornecidos pelo usuário foram validados; a conta de serviço foi cadastrada e associada ao aplicativo no Expo para FCM v1. A chave privada fica apenas em local ignorado e no serviço Expo autorizado, nunca no app ou Git.

O backend usa Expo Push, fila, tentativas com intervalo, tickets, conferência de recibos após 15 minutos e desativação de aparelhos revogados. O APK 2.2.1 é compilado com push Android habilitado; o recebimento ainda precisa ser validado em aparelho físico. A versão 2.2.0 anterior mantém essa opção desativada. iOS continua sem push até configurar APNs; a web oferece avisos dentro do sistema.

No Android, o usuário segue uma congregação em **Avisos**, toca em **Ativar notificações neste aparelho** e concede a permissão do sistema. Sem congregações publicadas, a administração deve publicar um compromisso real antes para permitir seguir a congregação. Somente novos avisos, criados depois da ativação, entram na fila do aparelho. Ao tocar na notificação, o app abre a agenda da congregação; ao voltar ao primeiro plano atualiza o token sem pedir permissão novamente. Revogar a permissão ou desativar no app suspende o registro no servidor na próxima sincronização.

Build local com Firebase (não requer upload da chave privada ao aplicativo):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1 -EnablePush
```

Esse comando valida `tmp/firebase/google-services.json`, ativa a flag pública do build e configura o plugin Google Services. Sem `-EnablePush`, o script gera um pacote sem push. A credencial de serviço enviada ao Expo não é lida pelo script de compilação.

Referência para reconfigurar o ambiente, sem colar senhas ou chaves no chat:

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

Em 03/12/2026: 42 testes automatizados passaram, além do TypeScript, exportação web e compilação Android. Migrações e funções foram aplicadas no Supabase; o agendamento respondeu HTTP 200 sem dispositivos cadastrados. A checagem remota confirmou bloqueio anônimo das tabelas internas e do disparador. A aba Avisos foi conferida em produção, inclusive com largura de 390 px e sem rolagem horizontal. A gestão foi validada pelos testes de banco e compilação; falta teste de aceitação em aparelho físico. Na 2.2.1, quatro testes adicionais validam consentimento, revogação, abertura da notificação e bloqueio de push no iOS ainda sem APNs.

APK: `output/android/OneChurch-2.2.0.apk`, versão 2.2.0, código 5, pacote `br.org.onechurch.app`, 72.444.794 bytes. SHA-256: `443751326f6baf0c82772b4df25070ecc595623fbd041ce89351d4503d8cbfc5`. A assinatura foi validada e é a mesma do APK 2.1.0, permitindo atualização sem desinstalação.

Atualização 2.2.1: APK `output/android/OneChurch-2.2.1.apk`, código 6, 72.450.618 bytes; SHA-256 `ed124391787054d202f29f981c63f495cacf873c357a1a8162196becfd71b7a2`. Compilação com `-EnablePush`, processamento Google Services e permissão Android `POST_NOTIFICATIONS` verificados. Assinatura idêntica à 2.2.0. Os 42 testes existentes e os quatro testes do cliente push passaram; TypeScript e exportação web também passaram. O APK e os arquivos versionados foram verificados contra o conteúdo da chave privada e não a contêm. Recebimento real no aparelho permanece pendente; não foi feito disparo de teste para usuários reais.
