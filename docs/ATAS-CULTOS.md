# Atas de cultos · 2.5.0

Acesse **Atas de cultos**, consulte o período e selecione um culto já cadastrado. Administradores e dirigentes também encontram **Ata do culto** na Agenda e escalas. A secretaria acessa a ata pelo menu próprio, sem receber permissão para publicar agenda ou gerenciar escalas.

Em **+ Participação**, escolha membro cadastrado ou convidado pelo nome e informe o que a pessoa fez:

- Hino da Harpa: quem cantou, número(s) do(s) hino(s) e título opcional.
- Outros hinos e louvores: participante e título.
- Leitura da Palavra e pregação: participante, livro, capítulo(s) e versículo(s).
- Recolhimento das ofertas, fala/saudação, oração, testemunho, avisos ou outra participação, com observações livres.

O horário de cada participação é opcional. Uma pessoa pode aparecer várias vezes; para várias pessoas que recolheram ofertas, registre cada uma em uma participação. A quantidade de participantes identificados considera as pessoas registradas na ata, não a assistência total do culto.

## Salvar e corrigir

Confirmar o cadastro de uma participação salva a ata imediatamente. **Subir** e **Descer** ajustam e salvam a ordem. Alterações nas observações gerais precisam de **Salvar rascunho**; a impressão fica indisponível enquanto houver observações não salvas. Antes de sair da tela, salve as observações. **Descartar observações não salvas** permite recarregar o documento em caso de conflito de edição.

**Finalizar ata** protege o documento contra edição direta. Cultos futuros aceitam rascunhos; apenas cultos já iniciados podem ter a ata finalizada. Cultos cancelados precisam ser reativados para receber alterações. **Reabrir para correção** exige um motivo. Cada salvamento e reabertura guarda uma versão completa, com autor e data. Remover uma participação da versão atual preserva o registro nas versões anteriores. Edições simultâneas são recusadas quando a versão já foi alterada por outra pessoa.

Os nomes dos membros são copiados do cadastro, sem permitir substituir o nome por um texto falso. O nome registrado permanece no histórico mesmo que a pessoa mude de nome ou congregação posteriormente. O documento para impressão também usa título, data, local e congregação guardados no salvamento.

## Impressão e acesso

**Imprimir / salvar PDF** abre a impressão do navegador ou do celular em A4. Selecione **Salvar como PDF** no serviço de impressão disponível. Rascunhos saem identificados como rascunhos. Não há assinatura digital ou reconhecimento formal automático.

Administrador, dirigente e secretaria leem e registram atas dentro da sua abrangência. Convidados não precisam virar membros ou usuários. As atas e seus históricos são internos e não aparecem na agenda pública. Tesouraria e usuários exclusivos de departamento não recebem esse acesso. Registrar quem recolheu as ofertas não cria um lançamento financeiro e não confirma automaticamente a atuação das pessoas na escala.

## Preservação e validação

A versão anterior está na tag `v2.4.0`, no APK `output/android/OneChurch-2.4.0.apk` e no backup local `backups/before-2.5-2026-12-07/`. Esses arquivos preservam código e APK; não incluem uma cópia dos dados privados do Supabase. A migração é aditiva e não altera os lançamentos existentes.

Testes cobrem limites de congregação, convidados, validação dos campos, gravação atômica, versões concorrentes, finalização, reabertura e preservação dos nomes. A impressão valida o escape de texto e o contexto salvo. A interface foi conferida com dados sintéticos, incluindo largura de 390 px. A instalação e a impressão desta versão em aparelho físico ainda precisam de conferência no dispositivo.
