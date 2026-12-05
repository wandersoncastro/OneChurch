# Funções, departamentos e responsabilidades — 2.3.0

## Função ministerial e histórico

Em **Membros**, salve o cadastro e abra **Funções e histórico**, pela lista ou pelo cadastro. Registre a função e sua data real de vigência:

Membro → Auxiliar → Diácono → Presbítero → Evangelista → Pastor.

Membro representa quem não é obreiro; os outros níveis representam obreiros. A ordem é de apresentação, sem exigir passagem por todos os níveis. É possível registrar mudanças antigas, saltos de nível e retorno a uma função anterior. A data não pode ser futura nem anterior ao nascimento. Há uma mudança válida por pessoa e dia.

O cargo atual do cadastro e da carteirinha acompanha o registro de vigência mais recente, e não a ordem em que os dados foram digitados. Cargos antigos foram preservados sem inventar datas. Para uma correção, anule o registro incorreto com um motivo e registre o dado correto; o original continua visível no histórico.

O painel **Tempo nas funções ministeriais**, na página Membros, consulta a função em uma data, filtra por função/congregação e calcula anos completos, meses adicionais e dias. O CSV exporta todas as páginas da consulta. Registros repetidos da mesma função, sem uma função diferente entre eles, mantêm o início do período contínuo. Datas desconhecidas aparecem como não informadas.

## Departamentos gerais e locais

Em **Departamentos e liderança**, cadastre primeiro o departamento geral da igreja/sede. Depois cadastre uma unidade local, escolhendo a congregação e seu departamento geral. Cada departamento geral admite uma unidade por congregação; o vínculo é preservado para não deslocar históricos entre unidades.

A sede pode cadastrar os integrantes diretamente no departamento geral. As congregações mantêm seus próprios integrantes e lideranças nas unidades locais. Ao selecionar o departamento geral, a lista consolida seus participantes diretos e os das unidades locais, sem duplicar uma pessoa. Cada usuário vê somente os dados permitidos pela sua abrangência.

Todos os departamentos respondem à presidência da igreja. A liderança tem presidente, 1º/2º/3º vice-presidente e vários coordenadores, secretários e tesoureiros. Presidente e cada vice admitem um ocupante por período, enquanto as outras funções admitem várias pessoas. Um integrante pode exercer mais de uma responsabilidade e participar de mais de um departamento.

Nomear uma pessoa na liderança também a inclui como integrante, se necessário. Um membro comum pode liderar um departamento. O vínculo de integrante é independente do mandato: encerrar a liderança não o remove automaticamente da equipe. Encerre as lideranças antes de encerrar a participação correspondente. Arquivar o departamento preserva o histórico e impede novas inclusões e lançamentos.

## Igreja e congregações

**Diretoria da igreja** contém a mesma estrutura de presidente, vices, coordenadores, secretários e tesoureiros. O presidente da igreja precisa ser Pastor, com registro ministerial válido desde o início da nomeação.

**Dirigentes e diretorias locais** registra o dirigente de cada congregação e sua diretoria. O dirigente precisa ser obreiro, em qualquer nível, desde o início da nomeação. Esta função é diferente de conduzir um culto específico na escala da agenda. O responsável mostrado na lista de congregações vem dessa nomeação; nomes antigos continuam como referência quando ainda não há histórico estruturado.

As nomeações e participações usam datas de início e último dia inclusivo. Uma nomeação que termina em 05/12 continua vigente durante esse dia e deixa de valer em 06/12. Anulações têm efeito imediato. Alterações ministeriais que invalidariam uma liderança cadastrada são recusadas até que a nomeação seja encerrada ou corrigida.

## Acessos por responsabilidade

O cargo ministerial, sozinho, não concede acesso ao sistema. Na liderança, o administrador usa **Criar / vincular acesso**. O formulário sugere pessoa, perfil e abrangência e exige e-mail e senha inicial para um novo usuário. Não cria senhas automáticas, não envia mensagens e não duplica contas de um mesmo membro.

| Responsabilidade vinculada | Acesso |
|---|---|
| Pastor presidente da igreja | Administração geral |
| Dirigente de congregação | Cadastros, organização e agenda da sua congregação; consulta financeira local, sem lançar ou estornar |
| Secretário da igreja/congregação | Cadastros e organização na abrangência definida, sem financeiro |
| Tesoureiro da igreja/congregação | Financeiro na abrangência definida |
| Secretário de departamento | Integrantes e lideranças do departamento autorizado, sem financeiro |
| Tesoureiro de departamento | Somente o financeiro do departamento autorizado e consulta à sua equipe |

Perfis manuais existentes permanecem como estavam. Uma conta vinculada depende da vigência da nomeação e da situação ativa do membro. Para departamentos, uma mesma conta pode receber várias responsabilidades, cada uma aprovada pelo administrador. Uma nomeação criada pela secretaria do departamento não concede acesso financeiro por si só: é preciso a aprovação administrativa do acesso correspondente. Quando uma responsabilidade termina, a autorização correspondente deixa de valer; se houver outras autorizações aprovadas e vigentes, elas continuam válidas.

O banco e a função de administração de usuários validam essas regras. A projeção pública da agenda não revela cadastros, lideranças internas, motivos, contas ou movimentações.

## Eventos e financeiro do departamento

**Eventos deste departamento** abre a agenda filtrada. No cadastro do evento, selecione o departamento organizador. Datas recorrentes, escalas, publicação e rodízio continuam funcionando. Um evento de unidade local deve usar a mesma congregação dessa unidade; na agenda pública, só aparece o nome do departamento, além dos campos públicos já existentes.

Em **Financeiro do departamento**, pessoas autorizadas consultam ofertas, despesas e saldo por período. As despesas exigem um tipo previamente cadastrado na tesouraria. Dízimos continuam no lançamento normal da congregação. O departamento geral consolida as movimentações de suas unidades locais; um tesoureiro local não vê o restante do financeiro da congregação.

Movimentações departamentais também compõem os totais da igreja e da congregação, sem duplicação. Lançamentos anteriores não foram atribuídos a departamentos automaticamente. Estornos preservam o lançamento e o motivo.

## Validação e retorno

Migrações `202612050001` a `202612050004` adicionam o histórico ministerial, a estrutura e os acessos. Os testes cobrem saltos, retroatividade, correções, consolidação de escopos, nomes públicos, bloqueio financeiro e perda de acesso por encerramento. A conferência da interface usa PostgreSQL em memória e dados sintéticos, sem gravar exemplos na igreja real.

A versão anterior está preservada na tag `v2.2.1` e em `backups/before-2.3-2026-12-05/` (bundle Git e APK). Isso preserva código e aplicativo; não é um backup de banco, Auth ou Storage. A interface antiga não conhece os novos perfis nem o lançamento de funções com histórico: os novos usuários precisam da versão 2.3.0. Reverter interface não exige apagar as tabelas novas.

### Repetir a conferência visual local

Gere uma exportação web separada em `tmp/ui-fixture-web`, usando URL `http://127.0.0.1:3161` e chave fictícia nas variáveis públicas do processo de compilação. Execute `node tests/helpers/ui-fixture-server.mjs` na raiz e abra `http://127.0.0.1:3111/`. A identidade `admin@fixture.test` é sintética, aceita uma senha fictícia não vazia e não existe no Supabase. Os servidores ficam vinculados somente a `127.0.0.1`; encerrar o processo descarta o banco em memória. Nunca use essa exportação na Vercel ou no APK.

## Validação da versão 2.3.0

64 testes automatizados aprovados, incluindo PostgreSQL, limites de acesso e compatibilidade da administração de usuários. Interface conferida com dados sintéticos em largura de 390 px; histórico, nomeações, relatório e lançamento departamental exercitados. APK Android 2.3.0 (código 7), certificado compatível com 2.2.1. SHA-256: `cc595c52c82a5ff9a779f0af8da64ff8b2d5b388bc922a6dceeee9b2d8deff79`. A conferência em aparelho físico desta versão e a entrega de push ainda dependem de teste no dispositivo.
