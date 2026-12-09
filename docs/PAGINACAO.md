# Paginação e carregamento sob demanda · 2.10.0

Os nomes de membros, pais, mães, usuários, congregações, responsáveis, departamentos, projetos, participantes de carnês e pastor são normalizados em caixa alta no cadastro e no PostgreSQL. E-mails, descrições, arquivos e comprovantes históricos não são convertidos.

As listagens operacionais consultam uma página de 25 registros por vez, com contagem total e ordenação estável. Competências continuam com 24 meses por página. Buscas são feitas no servidor e reiniciam na primeira página, encontrando registros além dos primeiros mil. As consultas respeitam as políticas de acesso e a congregação do usuário. A API limita cada página a 50 registros, inclusive rejeitando limites nulos.

Entrar na gestão não baixa a base inteira de membros, lançamentos, usuários ou auditoria. Cada tela consulta seus registros ao ser aberta; equipes, históricos e seletores consultam dados quando expandidos. A busca em seletores de membros, congregações, departamentos e eventos também é paginada. Pequenos metadados de referência são separados das listagens, com consultas limitadas. Respostas de uma página anterior são canceladas/ignoradas ao mudar filtros, trocar de área ou sair.

Carteirinhas, agenda, organização, atas e competências têm módulos web separados, baixados na primeira abertura. A seleção de até cinco membros para a folha A4 é preservada entre páginas e buscas, mantendo em memória as carteirinhas selecionadas. A renderização de documentos e seus históricos acontece após selecionar o registro; uma ata em edição é um documento único, necessário por inteiro para ordenar participações, salvar e imprimir, com sua visualização dividida em páginas.

Totais financeiros, gráfico mensal, saldos acumulados e valores a receber são calculados no servidor sobre todos os registros autorizados do período, não só sobre a página visível. Exportações completas continuam disponíveis e percorrem as páginas somente quando o usuário solicita o arquivo.

## Preservação e validação

A versão anterior permanece na tag `v2.9.1`, no APK `output/android/OneChurch-2.9.1.apk` e em `backups/before-2.10-2026-12-08/`. O backup dos campos anteriores à conversão fica nessa pasta, fora do Git, assim como os demais dados privados.

Os testes cobrem nomes acentuados, mais de mil membros, busca fora da página atual, contagens, limites, escopo local e acesso anônimo, além de cancelamento de consultas e respostas fora de ordem. A interface foi conferida com dados fictícios: 25 linhas, avanço, busca de um membro da última página, seleção de carteirinhas entre páginas e busca sob demanda no lançamento de dízimo. A compilação web produz seis arquivos JavaScript, com o módulo de carteirinhas separado do arquivo inicial. A execução do APK em aparelho físico continua pendente.
