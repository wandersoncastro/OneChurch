# Competências mensais · 2.7.0

O fechamento é **único para toda a igreja**. Apenas o administrador geral pode iniciar, fechar ou reabrir competências. Sede, congregações, departamentos, projetos e recebimentos de carnês usam o mesmo calendário porque suas movimentações compõem o mesmo livro de lançamentos.

## Primeira abertura

Em **Competências mensais**, selecione o consolidado e **Abrir primeira competência**. O sistema sugere o mês do lançamento mais antigo. É permitido começar antes desse mês, mas não depois, para que todo o histórico existente possa ser conferido e fechado em sequência. Sem lançamentos, é sugerido o mês atual.

A publicação da atualização não inicia o controle ou fecha registros automaticamente. Até a primeira abertura, o fluxo atual continua disponível. Ao iniciar, os registros existentes são mantidos e somente meses abertos aceitam novas movimentações ou estornos. Se houver registros antigos, feche os meses em ordem até alcançar o atual. Os dados futuros já existentes não são apagados; sua competência precisa estar aberta para permitir alterações.

## Fechamento e reabertura

- Confira os valores e use **Fechar mês e abrir o próximo**. Não há dia da semana obrigatório, limite pelo primeiro sábado ou obrigação de fechar no último dia do mês. A competência corresponde ao mês da data do lançamento; a data real do fechamento é registrada separadamente.
- O mês seguinte é aberto automaticamente. Se já estiver aberto por causa de uma reabertura anterior, ele é preservado, sem duplicar meses ou lançamentos.
- Meses fechados não aceitam novos lançamentos, alterações ou estornos, inclusive pelas funções de departamentos, projetos e pagamentos de carnês. Consultar os registros ou emitir um comprovante válido continua possível.
- **Reabrir último mês fechado** exige motivo. Meses anteriores a outro mês ainda fechado não podem ser reabertos. É possível retornar em sequência, um último fechado por vez; os novos fechamentos devem ocorrer do mais antigo aberto para o mais recente.
- O mês seguinte pode continuar aberto enquanto o anterior é corrigido. Seus saldos são recalculados imediatamente. Ele só pode ser fechado depois do anterior.
- O histórico guarda autor, horário, motivo da reabertura e os valores de cada fechamento anterior. Reabrir não apaga essa conferência.

## Saldos e relatórios

**Saldo anterior + entradas − despesas = saldo acumulado.** O resultado do mês é apenas entradas menos despesas; o saldo acumulado inclui o histórico anterior. Saldos positivos e negativos passam para o próximo mês, inclusive de dezembro para janeiro, sem reiniciar no ano novo.

Os valores são calculados a partir dos lançamentos válidos cadastrados, sem considerar estornos. Não há importação automática de saldo bancário nem lançamento artificial de receita para transportar saldo.

Em **Relatórios**, o filtro de datas também mostra o saldo anterior ao período e o saldo acumulado ao final, no consolidado e por congregação. Nos caixas de departamentos e projetos, o mesmo cálculo respeita os lançamentos identificados com cada caixa. A soma da igreja usa os registros originais uma única vez.

**Exportar competências CSV** exporta todos os meses da abrangência consultada. Tesouraria, dirigentes e perfis de consulta continuam vendo somente seus valores autorizados. O calendário é global, mas os valores de outras congregações e as conferências globais não são liberados a usuários locais. A secretaria e contas exclusivas de departamento não recebem acesso ao controle geral; a tesouraria de departamento continua utilizando seu próprio caixa.

## Preservação e validação

A versão 2.6.0 está preservada na tag `v2.6.0`, no APK `output/android/OneChurch-2.6.0.apk` e em `backups/before-2.7-2026-12-07/`. São cópias de código e APK, não dos dados privados do Supabase. Voltar à interface antiga não desativa o controle mensal já iniciado no banco: os bloqueios de competências continuam valendo.

Testes exercitam saldo negativo, fechamento sem dia fixo, abertura automática, reabertura do último fechado, correções e histórico, bloqueio dos lançamentos gerais e departamentais, isolamento financeiro e passagem de dezembro para janeiro. A conferência visual local usou dados sintéticos, com abertura, fechamento e reabertura, também em largura de 390 px. Nenhum fechamento foi realizado na produção pelo desenvolvimento. O uso desta versão em aparelho físico ainda precisa de conferência no dispositivo.
