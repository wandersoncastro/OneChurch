# Seletores e listagens · 2.11.0

Os campos ligados a cadastros do banco — membros, congregações, departamentos, eventos e tipos de despesa — usam uma lista de seleção com autocomplete. Clique no campo ou na seta, digite parte do nome e escolha uma opção. A busca é feita no Supabase após uma breve pausa na digitação, com páginas de 25 resultados e as permissões existentes. Datas acompanham os títulos dos eventos para distinguir ocorrências com o mesmo nome.

É possível escolher com as setas do teclado e Enter. Escape fecha somente a lista e mantém o formulário e seus dados. Digitar um texto não cria um cadastro nem substitui a seleção: é necessário escolher um resultado. O botão de limpar remove a seleção. Resultados vazios e falhas de consulta são indicados no próprio campo. A seleção atual é carregada individualmente, inclusive quando está fora da primeira página.

No novo cadastro de membro, usuários com mais de uma congregação disponível escolhem explicitamente a congregação; quem tem somente uma disponível recebe esse preenchimento inicial. Ao editar, selecionar novamente a mesma congregação preserva a foto e a assinatura. Uma mudança efetiva continua exigindo arquivos compatíveis com a nova abrangência.

As labels dos campos estão em negrito. Tabelas e listagens usam fundos alternados branco e azul acinzentado, também na apresentação em cartões no celular. Os seletores mantêm a indicação da opção escolhida e do resultado destacado pelo teclado.

## Validação e preservação

A versão anterior está na tag `v2.10.0`, no APK `output/android/OneChurch-2.10.0.apk` e em `backups/before-2.11-2026-12-14/`. Esta alteração não exige migration nem alteração dos dados de produção.

Foram conferidos na interface com dados fictícios: seleção de congregação além da primeira página, busca sem resultados, seleção de membro com teclado, labels em negrito, fundos alternados, layout em 390 px e Escape preservando o formulário. Typecheck, testes existentes e builds web/Android completam a verificação. A execução do APK em aparelho físico permanece pendente.
