# OneChurch

> Implementação legada preservada. A versão principal agora usa React Native/Expo em `../apps/onechurch`, Supabase e Vercel. Consulte o `README.md` da raiz para executar e publicar a nova aplicação. Este servidor SQLite não é usado pela versão nova.

Nova implementação independente. Os diretórios `dizimos_project` e `carteirinha_export_v2` foram preservados como referência, sem migração automática dos dados antigos.

## Iniciar no Windows

Requer Node.js 24 ou superior. Não precisa executar `npm install`: esta versão utiliza apenas recursos nativos do Node e SQLite.

```powershell
cd C:\Users\wande\Documents\ChatGPT\OneChurch\onechurch
npm start
```

Abra http://127.0.0.1:3000. No primeiro acesso, informe o nome da sede, seu nome, e-mail e uma senha de pelo menos 10 caracteres. Não há senha padrão. Essa configuração só pode ser feita pelo próprio computador servidor.

O SQLite do Node 24 pode emitir um aviso de recurso experimental. O sistema usa esse recurso nativo; o aviso não indica falha na inicialização.

## Fluxo de trabalho

1. Cadastre as congregações e seus responsáveis.
2. Em Configurações, cadastre os usuários, seus perfis e sua abrangência. Selecione uma congregação para limitar o acesso a ela; deixe “Todas as congregações” apenas para a equipe central autorizada. O perfil Administração exige abrangência geral. Use Editar acesso para desativar usuários ou redefinir suas senhas; as sessões do usuário alterado são revogadas.
3. Cadastre os membros, seus dados pessoais, congregação e foto. Campos adicionais atendem à carteirinha: RG, CPF, nascimento, batismo, cargo, estado civil, nacionalidade, naturalidade e filiação.
4. Cadastre os tipos de despesa em Configurações.
5. Registre os dízimos, ofertas e despesas. Dízimos exigem um membro ativo da congregação selecionada. Ofertas podem ser anônimas ou identificadas. Despesas exigem um tipo previamente cadastrado.
6. Consulte relatórios por período e congregação. Entradas brutas = dízimos + ofertas; saldo líquido = entradas − despesas. Despesas também são agrupadas por tipo. É um relatório de movimentação de caixa, sem regime de competência ou saldo inicial.
7. Em Carteirinhas, selecione o membro e use Imprimir / Salvar PDF. Os dados e a foto vêm do cadastro, sem planilha ou pasta externa.

Lançamentos não são apagados ou sobrescritos. Para corrigir, estorne com um motivo e registre o valor correto. O estorno permanece no histórico e no CSV e deixa de compor os totais. Alterações de cadastro e lançamentos são registradas em auditoria, visível à administração.

## Perfis

| Perfil | Funcionalidades |
|---|---|
| Administração | Todos os cadastros, financeiro, relatórios, carteirinhas, usuários e auditoria |
| Tesouraria | Consulta, lançamentos, estornos e cadastro de tipos de despesa |
| Secretaria | Consulta, cadastro e atualização de membros, fotos e carteirinhas |
| Consulta | Somente leitura e emissão dos relatórios e carteirinhas |

A restrição de congregação é aplicada no servidor. As sessões expiram após oito horas; as senhas são derivadas com scrypt e salt aleatório. Fotos e dados financeiros não ficam em cache offline.

## Carteirinhas

Atualização: o cadastro agora aceita a imagem da assinatura do membro, e Configurações permite registrar a assinatura do pastor. **A aplicação dessas duas assinaturas à carteirinha e a reprodução exata do layout original ainda estão pendentes.** O renderer da carteirinha continua sendo o da primeira versão; não considere essa parte concluída.

A frente e o verso foram adaptados usando os elementos fornecidos em `carteirinha_export_v2`, incluindo o cabeçalho da Assembleia de Deus de Cascavel. Os campos agora são dinâmicos. O arquivo fornecido continha textos fixos e imagens, sem todos os elementos de fundo do gerador; por isso esta versão recria o fundo nas cores da logo. Confira a prova antes de imprimir em lote.

O formato de impressão é 85,6 × 53,9 mm. Use escala 100%, sem cabeçalhos e rodapés do navegador, e habilite os gráficos de fundo. A impressão gera frente e verso lado a lado; o alinhamento para impressão duplex ou impressora de PVC depende do equipamento. A exportação PDF usa o diálogo de impressão do navegador.

## Assinaturas e comprovantes de dízimo

- Em Configurações → Assinaturas, administração e tesouraria podem cadastrar a própria assinatura para comprovantes. A administração pode cadastrar a assinatura dos demais usuários em Usuários → Editar acesso e a assinatura do pastor no painel próprio.
- Em Membros → Editar, há um campo opcional para a assinatura do membro.
- As imagens aceitas são PNG, JPEG e WebP de até 1 MB. A interface apara as margens vazias e mostra uma prévia, preservando a proporção do traço. Imagens sem traço detectável são recusadas.
- Após salvar um dízimo, o sistema abre o comprovante. Ele também fica disponível em Lançamentos → Comprovante. Para emitir, primeiro cadastre a assinatura do usuário responsável pelo lançamento; a assinatura não é escolhida arbitrariamente por quem reabre o comprovante.
- O PNG contém o número do lançamento, nome do membro, igreja/congregação, data, valor numérico, valor por extenso e assinatura do tesoureiro. Os campos seguem o comprovante do embrião, com apresentação adaptada para imagem.
- A primeira emissão guarda os dados e a assinatura em um registro histórico. Alterar posteriormente o cadastro ou a assinatura não muda comprovantes já emitidos. Estornar um dízimo bloqueia novas emissões, mas arquivos previamente compartilhados continuam fora do controle do sistema.
- Baixar PNG salva a imagem para anexar no WhatsApp. Compartilhar imagem abre o seletor nativo quando o navegador oferece compartilhamento de arquivos; em outros casos, baixa o PNG e orienta o envio manual. Nenhuma mensagem é enviada automaticamente.

Depois de atualizar o código, reinicie o servidor e recarregue o navegador. A inicialização adiciona os campos novos ao SQLite sem apagar os dados existentes. Faça o backup habitual antes de atualizar uma instalação em uso.

## Aplicativo para Android e iOS

Esta primeira versão é uma aplicação web responsiva com manifesto e service worker, preparada para instalação como PWA. Não é um binário nativo nem exige publicação nas lojas.

Para instalar em aparelhos reais, publique este mesmo servidor em um endereço HTTPS acessível. `127.0.0.1` só funciona no próprio computador. No iPhone, abra o endereço no Safari e escolha Compartilhar → Adicionar à Tela de Início. No Android, use Instalar aplicativo / Adicionar à tela inicial no navegador compatível. Os nomes das opções dependem da versão do navegador.

Os dados ficam no servidor da igreja, e não no celular. O aplicativo precisa de conexão para consultar e registrar dados. A instalação ainda precisa ser validada em aparelhos iOS e Android reais após configurar o domínio HTTPS.

## Dados e cópia de segurança

Banco: `data/onechurch.sqlite`. Fotos estão no mesmo banco, vinculadas aos membros. O diretório `data` está ignorado pelo Git. Não compartilhe esse diretório publicamente.

Para uma cópia simples e consistente, encerre o servidor com Ctrl+C e copie toda a pasta `data` para um local protegido. Para restaurar, com o servidor parado, substitua a pasta `data` pela cópia e inicie novamente. Não copie apenas o arquivo `.sqlite` com o servidor em execução: pode haver transações nos arquivos WAL.

## Publicação

O servidor escuta apenas em `127.0.0.1` por padrão. Para hospedar em uma máquina própria, configure `HOST`, `PORT`, `DB_PATH` e `COOKIE_SECURE=1` em um ambiente com HTTPS e proxy reverso. O proxy deve preservar o cabeçalho Host. O banco precisa de disco persistente. Antes do uso operacional, configure domínio, HTTPS, rotina de backup e validação com a equipe. Esta entrega não publicou o sistema na internet.

Exemplo de porta alternativa:

```powershell
$env:PORT = '3100'
npm start
```

## Validação

```powershell
npm test
```

Testes com banco em memória, sem alterar dados reais: configuração inicial, autenticação, perfis, isolamento, validação de cadastros e lançamentos, centavos, relatórios, estornos, auditoria e revogação de sessão.

Também há testes de assinaturas, restrição de emissão por congregação, histórico dos comprovantes e valores por extenso. Para inspeção manual com dados fictícios em memória, execute `node test/ui-preview.js`, abra http://127.0.0.1:3102 e use as credenciais de teste indicadas no terminal. A prévia não abre o banco real.

## Estrutura

- `server.js`: API HTTP, autenticação, permissões, validações, SQLite e auditoria.
- `public/`: interface responsiva, gráficos, formulários, impressão, CSV e PWA.
- `test/system.test.js`: testes de integração da API.

Não há importação do banco antigo nem funcionalidades de folha de pagamento, conciliação bancária, integração Pix, contabilidade fiscal ou envio automático de mensagens nesta versão.
