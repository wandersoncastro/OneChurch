# Aplicativo Android e iOS

O aplicativo é React Native/Expo, compartilhando telas e backend com a versão web. Não é um WebView do servidor antigo. A Vercel hospeda a web; não distribui os binários Android/iOS.

## Desenvolvimento em aparelho

1. Configure a URL/chave publicável Supabase em `apps/onechurch/.env`.
2. Na raiz, execute `npm start`.
3. Instale o Expo Go compatível com o SDK do projeto e leia o QR code no aparelho.
4. Computador e aparelho devem alcançar o servidor de desenvolvimento; normalmente use a mesma rede Wi-Fi.

No Windows, o simulador iOS não está disponível. Use um iPhone físico com Expo Go ou o build em nuvem; o simulador iOS exige macOS. Para Android, é possível usar aparelho físico ou um emulador com Android SDK configurado.

## Vincular Expo/EAS

```powershell
cd apps/onechurch
npx eas-cli@latest login
npx eas-cli@latest init
```

O projeto tem `app.config.ts` dinâmico. Se a CLI não gravar o ID automaticamente, copie o ID retornado para `EXPO_PUBLIC_EAS_PROJECT_ID` no `.env`. A configuração lê essa variável em `extra.eas.projectId`. Configure também as variáveis no ambiente EAS usado pelo perfil, pois o build remoto não deve depender do `.env` ignorado.

No painel Expo, defina `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `EXPO_PUBLIC_EAS_PROJECT_ID` nos ambientes **preview** e **production**. Não coloque a chave service role nesses ambientes do aplicativo.

Antes da primeira distribuição, confirme os identificadores `br.org.onechurch.app` em `app.config.ts` e ajuste para um identificador de sua propriedade se necessário. O ícone usa a logo fornecida; providencie a versão de alta resolução para acabamento da publicação nas lojas.

## APK Android para instalar

### Compilação local no Windows

Com o Android Studio, Android SDK e JDK instalados, é possível gerar um APK que funciona sem Expo Go e sem conta Expo:

```powershell
# Na raiz do repositório, após npm ci e configuração do .env.local do aplicativo:
powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1
```

O arquivo fica em `output/android/OneChurch-teste.apk`. Ele incorpora o JavaScript e a configuração pública do Supabase. O projeto Android é gerado pelo Expo e fica ignorado no Git, assim como o APK e os arquivos de assinatura. Este pacote usa a assinatura de desenvolvimento do template para testes internos; a distribuição definitiva exige uma chave própria e persistente. Não é necessário manter o computador ligado para usar o APK instalado.

Primeiro APK de teste gerado em 02/12/2026: versão 2.0.0, pacote `br.org.onechurch.app`, Android 7.0/API 24 ou superior, com ARM 32/64 bits e x86/x86_64. A assinatura e a instalação foram verificadas, e o aplicativo iniciou no emulador sem erro fatal registrado. Login, impressão e compartilhamento em celular físico ainda precisam de validação no aparelho. A configuração Expo inclui um plugin que encurta a pasta intermediária do CMake para compilar no Windows sem exceder o limite dos caminhos.

A versão 2.0.1 usa o emblema da nova logo OneChurch no ícone Android/iOS e no favicon. O Android usa `versionCode: 2` para atualizar a instalação anterior. Os ícones estão em `apps/onechurch/assets/onechurch-icon.png` e `onechurch-adaptive-icon.png`; `node scripts/generate-brand-icons.cjs` os recria a partir da logo original, sem redesenhar o símbolo. O ícone adaptativo tem margem de segurança para as máscaras do Android.

O build local mantém o cache Gradle em `.g/` (ignorado pelo Git), com caminho curto para evitar o limite do Ninja nos headers do React Native no Windows.

A versão 2.0.2 (`versionCode: 3`) corrige o texto cortado nos seletores nativos: no Android a altura inclui os 32dp de espaçamento interno e acompanha a escala de fonte do aparelho. No iOS, o seletor usa a altura da roda nativa. A correção vale para todos os campos que usam `Choice`, incluindo filtros e formulários.

A versão 2.1.0 (`versionCode: 4`) acrescenta a área pública e a agenda/escalas. O APK gerado está em `output/android/OneChurch-2.1.0.apk`; sua assinatura foi comparada com o APK estável 2.0.2 e é compatível com atualização. A versão anterior e seus arquivos web estão preservados conforme [RESTORE-2.0.2.md](RESTORE-2.0.2.md). Build e assinatura foram verificados; a navegação pública e o formulário de gestão foram conferidos no navegador, inclusive em tamanho de celular. O uso em aparelho físico continua sujeito à validação no aparelho.

A versão 2.2.1 (`versionCode: 6`) conecta o projeto Expo da equipe `wcastro8s-team` ao Firebase FCM v1. Para compilar com notificações Android, use `powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1 -EnablePush`, mantendo `google-services.json` validado em `tmp/firebase/`. A chave privada da conta de serviço é cadastrada somente no Expo e não entra no APK. Veja [RODIZIO-NOTIFICACOES.md](RODIZIO-NOTIFICACOES.md) para ativação no aparelho e limitações.

### Compilação em nuvem com Expo

```powershell
npx eas-cli@latest build --platform android --profile preview
```

O perfil `preview` gera APK para distribuição interna. Quando o build terminar, o EAS fornece o link de instalação. Essa alternativa precisa do projeto vinculado a uma conta Expo.

## iPhone

```powershell
npx eas-cli@latest build --platform ios --profile preview
```

Um build para iPhone físico precisa da conta Apple Developer e do provisionamento exigido pela Apple, incluindo registro dos aparelhos para distribuição interna. Para simulador em Mac:

```powershell
npx eas-cli@latest build --platform ios --profile ios-simulator
```

## Produção nas lojas

```powershell
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform android --profile production
npx eas-cli@latest submit --platform ios --profile production
```

O Android de produção usa AAB. As lojas exigem contas de desenvolvedor, credenciais, metadados, política de privacidade e revisão. Esses comandos seguem os [perfis EAS oficiais](https://docs.expo.dev/build/eas-json/); publicar um pacote exige finalizar a configuração nas suas contas.

## Comprovante no WhatsApp

O dízimo é registrado no Supabase. Na emissão, o servidor valida o escopo e fixa os dados e a assinatura do autor do lançamento. O aplicativo captura a view em PNG e usa o seletor nativo de compartilhamento; o usuário escolhe o WhatsApp e a conversa. Na web, há download de PNG. O funcionamento em aparelhos reais ainda deve ser verificado após conectar o Supabase e gerar o build.

## Carteirinha

O cadastro fornece os dados, a foto e as assinaturas. As duas faces são capturadas em PNG e incorporadas ao PDF A4, com tamanho de cartão de 85,6 × 53,9 mm. No aplicativo, Salvar PDF abre o seletor de arquivos/compartilhamento e Imprimir usa Expo Print. Verificar impressoras e compartilhamento em dispositivos físicos após gerar o build assinado.
