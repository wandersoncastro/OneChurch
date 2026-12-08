# Comprovantes de despesas · 2.9.0

No novo lançamento de despesa, **Comprovante da despesa (opcional)** permite selecionar uma imagem PNG, JPEG, WebP ou um PDF de até 10 MB. É permitido um arquivo por despesa. O lançamento continua podendo ser salvo sem comprovante, tanto no caixa geral quanto no caixa de departamentos e projetos.

Depois de salvar, use **Comprovante da despesa** na lista de lançamentos. Se ainda não houver anexo, usuários autorizados a lançar naquela abrangência podem incluí-lo **somente em mês aberto e antes do estorno**. Quando o controle mensal ainda não foi iniciado, vale o funcionamento anterior sem competências. Após iniciar o controle, o mês da despesa precisa estar aberto. Reabrir a última competência fechada permite a inclusão conforme as regras existentes.

O arquivo vinculado não pode ser substituído nem excluído pela interface. Continua disponível para consulta após fechamento ou estorno, respeitando as mesmas permissões de leitura do lançamento. Acrescentar o arquivo não modifica valores nem saldos.

Os arquivos ficam em um bucket privado do Supabase. A abertura utiliza um link temporário de 120 segundos. A secretaria não recebe acesso financeiro; a tesouraria de departamento continua restrita ao seu departamento. A criação com anexo é transacional e possui identificador de repetição para evitar duplicar a despesa quando uma requisição é reenviada.

## Preservação e validação

A versão anterior permanece na tag `v2.8.0`, no APK `output/android/OneChurch-2.8.0.apk` e em `backups/before-2.9-2026-12-08/`. As cópias preservam código e aplicativo, não os dados privados do Supabase.

Testes cobrem arquivo opcional, limites e formatos, leitura de bytes no navegador e Android, repetição após falha de rede, transação, permissões, isolamento de departamentos e bloqueio em mês fechado. O campo foi conferido na interface com dados sintéticos; a automação do seletor de arquivos travou, portanto o envio completo pela interface e a abertura em aparelho físico ainda precisam de conferência. O APK inclui o módulo nativo do seletor de documentos.
