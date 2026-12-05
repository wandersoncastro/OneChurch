# Projetos e caixa dos departamentos · 2.4.0

Em **Departamentos e liderança**, selecione o departamento e abra **Projetos de arrecadação**. Cadastre nome, tipo (lanches, bazar, sorteio, carnê ou outro), período, situação, descrição, meta opcional e evento opcional do mesmo departamento. As unidades locais mantêm seus projetos próprios. Para consultar uma unidade, selecione-a na lista de departamentos.

Projetos ativos aceitam arrecadações e despesas. Despesas exigem um tipo previamente cadastrado. Projetos planejados, concluídos ou cancelados preservam seus registros e precisam ser reativados para novos lançamentos. Inativar o departamento também impede novas entradas. Um projeto com carnês cadastrados mantém seu tipo para preservar o acesso às parcelas.

## Caixa e prestação de contas

- **Financeiro do departamento** registra ofertas recebidas e despesas avulsas e reúne as movimentações dos projetos. O departamento geral também consolida as unidades locais.
- **Recebimentos e despesas**, dentro do projeto, registra suas movimentações e mostra sua arrecadação, despesas e resultado de todo o histórico. O extrato abaixo permite consultar um período.
- Cada recebimento produz um único lançamento. O mesmo lançamento compõe os totais do projeto, departamento e congregação, sem somar novamente por aparecer em várias telas.
- Ofertas avulsas e arrecadações de projetos aparecem separadas no resumo do caixa. Para compatibilidade com o financeiro anterior, as receitas de projeto usam a categoria de entrada `oferta` no banco, com vínculo explícito ao projeto; a interface as identifica como arrecadação de projeto. O total de ofertas do relatório geral inclui essas receitas.
- Estornos exigem motivo e preservam o histórico. Não há edição direta de valor ou exclusão de lançamentos.
- Nenhum valor antigo é atribuído automaticamente a um projeto. O saldo exibido é o resultado das movimentações cadastradas no período consultado; não representa um saldo bancário importado.

## Carnês

Em um projeto do tipo **Carnê**, abra **Recebimentos e despesas** e **+ Participante / carnê**. Informe o nome do participante, quantidade de parcelas mensais (1 a 120), valor de cada parcela e primeiro vencimento. Não é necessário que o participante tenha conta no sistema. Vencimentos usam o dia inicial ou o último dia do mês: 31/01, 28/02 e 31/03, por exemplo.

Cadastrar parcelas cria valores **a receber**, sem aumentar o caixa. Em **Registrar pagamento**, informe o valor efetivamente recebido, data, forma de pagamento e congregação. Pagamentos parciais são permitidos; valores acima do saldo são recusados. A tela mostra parcelas quitadas, pendentes e atrasadas, além do total a receber. Registrar novamente a mesma solicitação após uma falha de conexão não duplica o recebimento.

O estorno do recebimento reabre o saldo da parcela. Um carnê só pode ser cancelado integralmente quando não houver pagamentos válidos; o cancelamento exige motivo e mantém o histórico. Carnês concluídos permanecem disponíveis para consulta.

## Permissões

A secretaria organiza projetos na sua abrangência, sem acesso a recebimentos, despesas, participantes de carnês ou saldos. A administração e a tesouraria autorizada registram movimentações. Dirigentes e perfis de consulta financeira consultam os valores na sua abrangência, sem lançar. Tesoureiros de departamento continuam restritos aos departamentos aprovados, sem acessar o financeiro geral. A tesouraria da congregação também pode acessar o caixa e os projetos locais, sem ganhar permissão para alterar lideranças.

O tipo **Sorteio** organiza o projeto e seus recebimentos; esta versão não vende bilhetes, não executa sorteios, não realiza cobranças bancárias e não envia mensagens ou lembretes automaticamente.

## Preservação e validação

A versão anterior está preservada na tag Git `v2.3.0`, no APK `output/android/OneChurch-2.3.0.apk` e na cópia local `backups/before-2.4-2026-12-05/`. Esses arquivos preservam o código e o aplicativo, não uma cópia dos dados privados do Supabase. As migrações são aditivas; voltar à interface anterior não exige apagar tabelas ou registros novos, mas a interface antiga não exibirá os projetos.

Validação automatizada cobre RLS, isolamento dos departamentos, secretaria sem financeiro, tesouraria local, eventos, datas mensais, pagamentos parciais, repetição de solicitação, estorno e totais sem duplicação. Conferência visual local em 390 px exerceu criação de projeto, carnê e pagamento parcial com dados sintéticos. Não foram criados registros de teste na produção nem realizadas cobranças reais. A instalação e o uso desta versão em aparelho físico ainda precisam de conferência no dispositivo.
