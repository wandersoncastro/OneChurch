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

```powershell
npx eas-cli@latest build --platform android --profile preview
```

O perfil `preview` gera APK para distribuição interna. Quando o build terminar, o EAS fornece o link de instalação. **Ainda não foi gerado um APK nesta entrega**, pois o projeto não está vinculado a uma conta Expo.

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
