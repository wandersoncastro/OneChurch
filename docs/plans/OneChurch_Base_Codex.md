# OneChurch — Base para construção no Codex

## Objetivo

Construir um sistema de gestão para igrejas com congregações. Usar a Assembleia de Deus Sítio Ema como exemplo de apresentação, com nomes e horários fictícios. O projeto tem três interfaces:

| Interface | Público | Finalidade |
|---|---|---|
| Backoffice | Secretaria, tesouraria, dirigentes e demais responsáveis autorizados | Gestão da igreja, finanças, membros, cargos, oportunidades, eventos e escalas |
| Site público | Membros e visitantes | Consulta a horários, eventos, avisos e informações da igreja |
| App para celular | Membros e visitantes | Acesso ao conteúdo público e opção de acompanhar avisos da congregação |

A equipe mantém o conteúdo no backoffice e escolhe o que publicar. Site e app consomem as informações publicadas. A consulta pública dispensa login. As permissões do painel devem ser aplicadas também no servidor, por função e congregação.

## Backoffice

| Módulo | Funcionalidades discutidas |
|---|---|
| Secretaria e membros | Cadastro de membros e congregados, vínculo com congregação, batismo, transferências e histórico |
| Cargos e funções | Cargos, funções por congregação ou ministério, vigência e histórico de nomeações |
| Oportunidades | Planejar participações como leitura bíblica, louvor, testemunho e pregação. Registrar confirmação, realização e substituição |
| Tesouraria | Registrar dízimos, ofertas, despesas, recibos e fechamento de caixa. Consultar relatórios por congregação e período |
| Agenda e inscrições | Cadastrar cultos e eventos, responsáveis, vagas, inscrições e presença |
| Escalas | Definir dirigente e portaria por culto ou evento. Ver escalas do mês, vagas, pendências e conflitos |
| Publicação | Publicar avisos, eventos e horários de cultos no site e no app |
| Acessos e histórico | Permissões por função e congregação e histórico de alterações em registros sensíveis |

### Dirigentes de cultos e eventos

- Designar um dirigente principal por compromisso e um substituto quando necessário.
- Montar a escala mensal de cultos recorrentes e permitir ajustes em uma ocorrência específica.
- Registrar quem estava previsto e quem efetivamente dirigiu.
- Manter o cargo de dirigente da congregação no cadastro de cargos e a designação de quem conduz cada culto na escala.
- Permitir publicar o nome do dirigente quando a igreja desejar.

### Rodízio de porteiros

- Manter uma lista de porteiros por congregação e definir a quantidade necessária por culto.
- Sugerir os próximos da fila, considerando indisponibilidades e horários conflitantes.
- Como regra sugerida, ordenar a fila pelo último serviço realizado. Se houver substituição, creditar o serviço a quem efetivamente atuou na portaria.
- Permitir ajustes manuais, confirmação, registro de faltas e substituições.
- Mostrar vagas em aberto, confirmações pendentes e conflitos na visão mensal.
- Manter a escala de portaria, as confirmações e as substituições no backoffice.

Um membro pode ter o cargo de diácono, atuar na recepção e receber a oportunidade de ler a Bíblia em um culto. Cargo, função e participação no culto têm históricos próprios.

## Site e app públicos

| Seção | Conteúdo |
|---|---|
| Início | Próximo culto, aviso em destaque, links para agenda e localização |
| Agenda | Cultos, EBD, ensaios, congressos e eventos, com filtros por congregação e opção de adicionar ao calendário |
| Congregações | Endereços, horários de culto, contatos e mapa |
| Ministérios | Apresentação de grupos como jovens, crianças, louvor, círculo de oração e missões |
| Avisos | Mudanças de horário, campanhas, inscrições abertas e comunicados |
| Contato | WhatsApp da secretaria, formulário de contato e pedido de oração encaminhado à equipe responsável |

No app, as abas sugeridas são **Início**, **Agenda**, **Avisos** e **Congregações**. A pessoa pode acompanhar sua congregação para receber notificações sobre mudanças de horário e abertura de inscrições. Dados cadastrais, financeiros, escalas internas e pedidos de oração recebidos ficam restritos às equipes autorizadas.

## Exemplo ponta a ponta

A secretaria cadastra o **Culto da Família**, domingo às 18h30 na Congregação Sítio Ema. Designa o irmão Daniel como dirigente e sugere Marcos e Lucas para a portaria. Ao publicar o culto, o site e o app mostram o nome, a data, o horário e o local. A exibição do dirigente é opcional. Se André substituir Lucas, o painel registra a troca e, ao concluir o culto, o rodízio considera André e Marcos como quem serviu. Se o horário mudar, os canais públicos passam a exibir o novo horário e o app pode avisar quem acompanha a congregação.

## Critérios de aceite iniciais

1. Membros e visitantes conseguem consultar a agenda publicada pelo site e pelo app sem login.
2. Usuários sem permissão ficam impedidos de acessar dados internos, inclusive por chamadas diretas à API.
3. Uma ocorrência de culto recorrente pode ter sua escala ajustada individualmente.
4. A sugestão de portaria respeita disponibilidade e conflitos e sinaliza vagas quando faltarem pessoas.
5. Uma substituição preserva a escala originalmente planejada e atribui o serviço realizado à pessoa correta.
6. Alterações em um evento publicado aparecem no site e no app, com o nome do dirigente exibido conforme a configuração de publicação.

## Questões em aberto

- Tecnologia do projeto e formato de distribuição do app.
- Composição dos perfis administrativos e permissões por congregação.
- Desempate no rodízio, inclusão de novos porteiros e tratamento de pessoas ainda sem histórico.
- Prioridade de entrega dos módulos e canais de notificação.

## Prompt inicial para o Codex

> Leia o arquivo OneChurch_Base_Codex.md e inspecione o repositório atual. Identifique a estrutura, a stack e as funcionalidades existentes. Proponha um plano incremental para o OneChurch com backoffice, site público e app. Inclua o modelo de dados e as permissões para congregações, cultos e eventos, publicação, dirigentes e rodízio de porteiros. Indique as decisões em aberto e proponha critérios de aceite por etapa. Use as convenções do projeto e trate a regra de rodízio pelo último serviço realizado como sugestão inicial. Como primeiro recorte, proponha o fluxo de cadastrar um culto, montar sua escala, publicar e consultar no frontoffice.
