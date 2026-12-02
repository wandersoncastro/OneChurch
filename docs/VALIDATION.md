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

O atalho Carteirinha foi restaurado na grade e no cadastro do membro, levando o membro selecionado ao módulo. A emissão da carteirinha continua pendente.

## Infraestrutura hospedada

Supabase e Vercel foram vinculados e publicados. As quatro migrations foram executadas no PostgreSQL hospedado; as oito tabelas têm RLS e as funções privilegiadas ficam no schema `private`, atrás dos RPCs públicos invoker. O diagnóstico Supabase após a migração não retornou avisos/erros no nível WARN. Há 19 testes locais aprovados.

`npm run check:remote` usa apenas a chave publicável: confirmou Auth ativo com cadastro público bloqueado, rejeição de acesso anônimo às oito tabelas e relatórios, rejeição de token ausente/inválido pela Edge Function em Deno, resposta da aplicação web e presença do Supabase correto no bundle. A checagem de chaves administrativas procura valores completos, não apenas o prefixo citado pelo próprio SDK.

A tela de login publicada foi aberta e conferida no navegador. Logs Vercel dos últimos cinco minutos não retornaram erros de runtime no momento da verificação. O primeiro administrador já acessou a produção; a navegação autenticada, os formulários em computador/celular e as prévias de assinaturas cadastradas foram conferidos. O fluxo completo de emissão/compartilhamento com lançamento real ainda precisa de validação pelo proprietário. Não houve importação dos dados antigos, build APK/IPA assinado ou envio às lojas. A emissão da carteirinha com layout original e assinaturas continua pendente.
