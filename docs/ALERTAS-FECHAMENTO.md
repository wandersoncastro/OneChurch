# Alertas de fechamento · 2.8.0

O administrador geral recebe um aviso dentro da gestão quando uma competência anterior continua aberta a partir do **primeiro sábado do mês seguinte**. O aviso identifica o mês pendente e oferece **Conferir e fechar mês**. Ele também orienta a primeira abertura quando o controle mensal ainda não foi iniciado.

A consulta é renovada ao navegar pela gestão, a cada minuto enquanto ela está aberta e ao retornar ao aplicativo. Depois de fechar e atualizar os dados, o aviso desaparece quando não restam competências anteriores pendentes. Reabrir um mês pode fazer o aviso reaparecer. Esses lembretes não alteram datas, não criam lançamentos e não fecham meses automaticamente. Permanecem as regras de bloqueio de competências da versão 2.7.0.

## Lembrete com o aplicativo fechado

No aplicativo atualizado, entre como administrador e acesse **Competências mensais → Ativar lembretes neste aparelho**. Autorize as notificações do OneChurch. O calendário agenda o **primeiro sábado, às 9h, no horário de Brasília**, mesmo que o aparelho use outro fuso.

O agendamento é local, no próprio aparelho, e não usa a agenda pública nem envia mensagens a outras pessoas. Ao tocar no lembrete, o aplicativo abre a gestão de competências; o acesso aos dados continua dependendo do login e das permissões. No navegador, há o alerta dentro da gestão, mas não uma notificação com o navegador fechado.

O lembrete do celular é de calendário, não uma confirmação em tempo real de pendência no servidor. Se o fechamento já tiver sido feito pelo site, o lembrete mensal pode aparecer mesmo assim; seu texto orienta a conferir e informa que, se já conferiu, nenhuma ação está pendente. Ao abrir o aplicativo, o aviso interno usa a situação atual do banco.

São programadas as próximas 12 datas, renovadas ao abrir a gestão ou esta tela. A ativação vale para este aparelho e pode ser desativada pelo mesmo botão. Sair da conta, trocar a conta ou revogar a permissão cancela os agendamentos ao sincronizar, preservando as notificações da agenda. As configurações de energia, permissões e funcionamento do Android/iOS podem afetar o horário de entrega.

## Preservação e validação

A versão anterior está na tag `v2.7.0`, no APK `output/android/OneChurch-2.7.0.apk` e em `backups/before-2.8-2026-12-07/`. Essas cópias preservam código e aplicativo, não os dados privados do Supabase. A migração acrescenta consultas protegidas e não abre ou fecha competências existentes.

Testes cobrem cálculo do primeiro sábado, horário de Brasília, permissões, ausência de duplicação, recuperação de falhas no agendamento, cancelamento durante saída da conta e abertura da tela ao tocar no lembrete. A interface foi conferida com dados sintéticos: alerta presente, atalho, retirada após fechamento e retorno após reabertura, incluindo largura de 390 px. A entrega real da notificação com o aplicativo fechado ainda precisa de conferência em aparelho físico.
