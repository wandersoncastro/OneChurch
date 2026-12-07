# Oportunidades e rodízio · 2.6.0

Em **Atas de cultos → Oportunidades e rodízio**, consulte os membros para apoiar a distribuição de oportunidades. O período inicial é de um ano atrás até hoje; as datas podem ser alteradas, inclusive para consultar um período histórico. O sistema não concede oportunidades ou altera a escala automaticamente.

Cada participação registrada conta como uma oportunidade. Se a pessoa cantar e pregar no mesmo culto, terá **2 oportunidades em 1 culto**. O relatório mostra tanto a quantidade de oportunidades quanto a de cultos distintos.

## Ordenação e filtros

Primeiro aparecem membros sem registro de oportunidade nos tipos consultados. Depois aparecem os que tiveram sua última oportunidade há mais tempo. Em caso de mesma data, o desempate considera a menor quantidade no período, nome e identificador. A última oportunidade usa todo o histórico disponível até a data de referência; a quantidade considera apenas o intervalo escolhido. Os dias sem oportunidade são calculados até a data de referência, que pode ser diferente de hoje.

O filtro inicial considera Harpa, outros louvores, leitura da Palavra, pregação, fala/saudação, oração e testemunho. É possível consultar um único tipo ou todos os tipos, incluindo recolhimento de ofertas, avisos e outras participações. O filtro de congregação, quando preenchido, seleciona tanto os membros atuais daquela congregação quanto os cultos realizados nela. Sem selecionar congregação, vale toda a abrangência autorizada do usuário.

Por padrão, apenas membros ativos são listados. Há filtros para inativos, todos os membros e busca por nome. **Exportar relatório CSV** exporta todas as páginas da consulta aplicada, com as datas e os tipos considerados.

## Origem e limites dos dados

- Só entram as versões atuais das atas **finalizadas**, de cultos não cancelados. Rascunhos, versões antigas e participações previstas na escala não entram na contagem.
- Reabrir uma ata retira suas participações da contagem até que seja finalizada novamente. Corrigir a versão atual não soma novamente as versões antigas.
- A data utilizada é a data do culto guardada no salvamento da ata, em horário de Brasília. A data de preenchimento da ata não é a data da oportunidade.
- O relatório mostra desde quando há atas finalizadas na abrangência consultada e quantos rascunhos estão fora da contagem no período.
- **Sem registro** não comprova que a pessoa nunca participou: pode faltar uma ata antiga ou a participação ter sido registrada como convidado.
- O rodízio por pessoa usa o identificador do membro cadastrado. Convidados informados apenas pelo nome permanecem nas atas e não são agrupados automaticamente, evitando juntar pessoas diferentes com o mesmo nome.

Administrador, dirigente e secretaria acessam o relatório dentro das suas permissões. Tesouraria, contas exclusivas de departamento e visitantes sem login não recebem acesso a esse histórico.

## Preservação e validação

A versão anterior está preservada na tag `v2.5.0`, no APK `output/android/OneChurch-2.5.0.apk` e no backup local `backups/before-2.6-2026-12-07/`. São cópias do código e APK, não dos dados privados do Supabase. A migração acrescenta apenas uma consulta protegida, sem reescrever atas ou participações.

Testes exercitam contagem individual por participação, cultos distintos, histórico fora do período, datas de referência, filtros por tipo, atas reabertas/canceladas, restrição de congregação e paginação com mais de mil membros. O uso da nova versão em aparelho físico ainda precisa de conferência no dispositivo.
