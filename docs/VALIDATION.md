# Validação da migração

## Código e dependências

- TypeScript com `strict` e `noUncheckedIndexedAccess`.
- Instalação reproduzível com `npm ci` e lockfile versionado.
- Dependências nativas alinhadas ao mapa de versões do SDK Expo 58.
- Exportação web Metro concluída e exportações Hermes Android/iOS concluídas.
- Auditoria npm: três avisos moderados na cadeia Expo/fingerprint/minimatch; nenhum alto/crítico. A atualização sugerida pelo npm implica downgrade incompatível, por isso não foi aplicada.

## Banco

As migrations de schema, Storage e validações executaram em PostgreSQL via PGlite. Papéis `anon`, `authenticated` e `service_role`, função `auth.uid()` e tabelas de Auth/Storage foram simulados somente para testar o SQL. Foram verificados:

- Configuração inicial autenticada e única.
- Leitura por congregação e impossibilidade de elevar o próprio perfil.
- Escopo de atualização de membros, CPF e caminhos de imagens.
- Permissões de upload, inclusive tentativa de gravar assinatura de outro usuário.
- Mutações financeiras permitidas apenas pelos RPCs.
- Dízimo sem membro, despesa sem tipo e valores negativos recusados.
- Totais em centavos, estorno e bloqueio de reemissão.
- Histórico de assinatura imutável no comprovante.
- Agregação com mais de mil lançamentos.
- Perda imediata de acesso aos dados quando o perfil é desativado.

## Administração

O handler real da Edge Function foi executado em sandbox de teste com o cliente Supabase substituído por um stub. A ausência de identidade, token inválido, perfil sem permissão, perfil inativo e entradas inválidas não realizaram mutações no Auth. Também foram verificados a preservação da abrangência na criação autorizada e o ator da auditoria. Esse teste não faz chamadas remotas nem substitui a execução em Deno/Supabase.

## Interface

A exportação web foi aberta no navegador. A demonstração somente leitura apresentou painel, valores e navegação. Em viewport 390 × 844, a largura do documento permaneceu em 390 px, sem overflow horizontal global. O menu móvel e a navegação para membros foram verificados.

## Compartilhamento de comprovantes

A imagem PNG é preparada antes do toque em Compartilhar, preservando a ativação exigida pela Web Share API. Testes com APIs de navegador simuladas verificam envio do arquivo ao seletor, cancelamento sem efeitos adicionais, download alternativo e bloqueio enquanto a imagem não foi preparada. O envio efetivo para um contato do WhatsApp não foi executado.

O atalho Carteirinha foi restaurado na grade e no cadastro do membro, levando o membro selecionado ao módulo. O módulo passou a renderizar frente e verso com os dados cadastrados, foto e assinaturas.

## Infraestrutura hospedada

Supabase e Vercel foram vinculados e publicados. As quatro migrations foram executadas no PostgreSQL hospedado; as oito tabelas têm RLS e as funções privilegiadas ficam no schema `private`, atrás dos RPCs públicos invoker. O diagnóstico Supabase após a migração não retornou avisos/erros no nível WARN. Há 21 testes locais aprovados.

`npm run check:remote` usa apenas a chave publicável: confirmou Auth ativo com cadastro público bloqueado, rejeição de acesso anônimo às oito tabelas e relatórios, rejeição de token ausente/inválido pela Edge Function em Deno, resposta da aplicação web e presença do Supabase correto no bundle. A checagem de chaves administrativas procura valores completos, não apenas o prefixo citado pelo próprio SDK.

A tela de login publicada foi aberta e conferida no navegador. Logs Vercel dos últimos cinco minutos não retornaram erros de runtime no momento da verificação. O primeiro administrador já acessou a produção; a navegação autenticada, os formulários em computador/celular e as prévias de assinaturas cadastradas foram conferidos. O fluxo completo de emissão/compartilhamento com lançamento real ainda precisa de validação pelo proprietário. Não houve importação dos dados antigos, build APK/IPA assinado ou envio às lojas. A emissão da carteirinha usa o modelo institucional fornecido e as assinaturas cadastradas.

## Carteirinha integrada

PDF A4 com duas faces de 85,6 × 53,9 mm e preferência de escala sem ajuste. Testes verificam o tamanho da página, as duas imagens embutidas, a escala física e a recusa de URLs externas/HTML nas imagens de impressão. A geração ocorre no cliente, a partir das imagens que o usuário autenticado pode acessar no Storage privado; o PDF não contém URLs assinadas. Membros inativos não podem emitir; foto/assinaturas ausentes geram aviso e espaços em branco.

Conferência local: prévia em dados fictícios, troca de membro, preparação da impressão e download do PDF no navegador. O arquivo foi reaberto com pdfinfo e renderizado com Poppler; as duas faces ficaram visíveis, sem cortes, em uma página A4. Viewport 390 × 844: largura do documento de 390 px e cartões de 290 px, empilhados. As exportações web e Hermes Android/iOS passaram; não houve impressão física nem teste em aparelho nativo.

## Referência visual correta da carteirinha

O modelo vigente é `carteirinha_export/index.html`. Usa `fundo_frente.png` e `fundo.png` originais, foto circular de 100 × 100 px em (10,22), cabeçalho em (117,1), nome laranja em y=138 e função em y=150. As posições, cores e famílias tipográficas da frente e do verso seguem esse HTML. As famílias não vêm acompanhadas de arquivos de fonte no modelo; no navegador são usadas as mesmas cadeias de fallback declaradas nele. As assinaturas continuam vindo do cadastro, sem incorporar a assinatura de exemplo do gerador antigo.

Conferência do modelo correto: o HTML foi renderizado localmente com dados fictícios e comparado à prévia do sistema. O PDF baixado foi reaberto com pdfinfo e renderizado com Poppler: fundos originais, foto circular, nome/função em laranja e linhas do verso ficaram presentes e sem cortes, em A4.
