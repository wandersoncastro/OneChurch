# Evolução do OneChurch

Base: plano fornecido em `OneChurch_Base_Codex.md`. As instruções de prompt contidas no documento são referência de planejamento; as decisões abaixo seguem as solicitações do usuário e o repositório existente.

## Decisões confirmadas

- Preservar React Native, Expo, TypeScript, Supabase Auth/PostgreSQL/Storage e Vercel; interface em português e identidade OneChurch atual.
- Começar pelo fluxo cadastrar culto/evento → montar escala → publicar → consultar sem login.
- Site e aplicativo compartilham a área pública; a gestão atual permanece acessível por “Entrar”.
- Preservar as permissões existentes. Secretaria continua somente em Membros, Congregações e Carteirinhas. Na primeira etapa, a nova gestão da agenda é do Administrador; não ampliar perfis implicitamente.
- Financeiro, membros e imagens privadas nunca entram na consulta pública.

## Primeira entrega

- Agenda por congregação, data, início/fim e local; descrição pública separada de observações internas.
- Criação avulsa ou de até 12 ocorrências semanais; cada ocorrência pode ser ajustada individualmente.
- Escala manual de dirigente, substituto e portaria; membros ativos da mesma congregação; bloqueio de conflitos de horário no servidor.
- Confirmação, realização, falta e substituição com motivo, preservando o membro inicialmente previsto e o histórico.
- Publicar/despublicar e cancelar sem apagar o histórico. Nome do dirigente publicado somente por opção explícita.
- Projeção pública com lista fechada de campos, atualizada na mesma transação da alteração interna. Anônimo não recebe acesso às tabelas internas nem aos cadastros de membros.
- Página inicial e agenda pública no mesmo aplicativo, sem exigir conta. Estados vazios honestos, sem publicar exemplos fictícios na igreja real.

## Modelo inicial

| Tabela | Conteúdo | Leitura |
|---|---|---|
| `church_events` | Congregação, série semanal, horário, local, descrição pública, observações internas e publicação | Administração autorizada |
| `event_assignments` | Papel, membro planejado, membro efetivo e situação | Administração autorizada |
| `event_assignment_history` | Alterações de responsável/situação, motivo e autor | Administração autorizada |
| `public_agenda_entries` | Somente título, descrição pública, horário, local, congregação e dirigente opcional | Sem login |

Gravações sensíveis usam RPCs, implementação elevada no schema `private` e validação do perfil ativo. RLS continua protegendo chamadas diretas. Publicação usa uma tabela de projeção, sem conceder leitura anônima sobre membros ou escalas.

## Próximas entregas

1. Entregue em 2.2.0: rodízio por ocorrência, equipe por congregação, indisponibilidades e vagas. Regra confirmada: nunca serviu primeiro; depois maior tempo sem servir; empate pela entrada na equipe. Push externo depende da criação/configuração das contas Expo/Firebase.
2. Avisos, horários regulares, ministérios e informações públicas das congregações; acompanhamento e notificações com consentimento e tratamento de dispositivos revogados.
3. Inscrições, presença e oportunidades nos cultos; permissões específicas aprovadas por módulo, sem promover Secretaria à Tesouraria.
4. Cargos e funções com vigência, transferências e histórico de membros/congregados; fechamento de caixa conforme novas regras contábeis aprovadas.

## Aceite e validação

- Consulta pública sem login mostra somente eventos publicados e campos permitidos; despublicação remove o conteúdo público.
- API rejeita operações internas por anônimos e perfis não autorizados; tesouraria/consulta/secretaria mantêm seus limites atuais.
- Alterar uma ocorrência não modifica as demais da série; horário final inválido e conflito de membro são recusados no servidor.
- Substituição mantém a escala original, identifica quem efetivamente atuou e preserva o motivo no histórico.
- Publicação e atualização do dirigente opcional aparecem no site/app sem expor IDs ou dados do cadastro do membro.
- Testes PostgreSQL locais, typecheck, export web e build Android; nenhuma massa de dados fictícia na produção.

O rodízio e os avisos dentro do aplicativo foram implementados na segunda etapa. A ativação de notificações com o aplicativo fechado continua pendente de Expo/Firebase. Consulte [RODIZIO-NOTIFICACOES.md](../RODIZIO-NOTIFICACOES.md).
