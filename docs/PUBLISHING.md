# Guia de publicação

O Shark Trader **não precisa de backend**: toda a lógica roda no navegador, consultando direto as fontes permitidas. Assim não há servidor para manter, não há custo de hospedagem e nenhum dado do usuário sai do navegador.

## 0. Antes de publicar (checklist)
- [ ] Trocar `SEU-USUARIO` pelo seu usuário do GitHub neste guia e em `docs/STORE_LISTING.md`.
- [ ] (Recomendado) Escrever para a Rolimon's pedindo autorização para usar a API de values. Se não houver resposta ou eles recusarem, deixe o padrão em `valueProvider: 'none'` (`src/shared/settings.ts`).
- [ ] Testar com a sua conta: abrir `roblox.com/trades`, abrir a Visão Shark, testar notificação.
- [ ] Rodar `npm run release`, que faz typecheck, testes, build de produção e ZIP.

## 1. Gerar o pacote
```powershell
npm run release
```
Resultado: `release/shark-trader-v1.0.0.zip`, com o `manifest.json` na raiz do ZIP, como a loja exige.
Ícones: `static/icons/` (16, 32, 48 e 128). Imagens promocionais: `store/`.

## 2. Publicar o código no GitHub
1. Instale o Git:
   ```powershell
   winget install --id Git.Git -e
   ```
2. Crie um repositório **público** em https://github.com/new chamado `shark-trader`, sem README (o projeto já tem um).
3. Na pasta do projeto:
   ```powershell
   git init
   ```
   ```powershell
   git add .
   ```
   ```powershell
   git commit -m "Shark Trader v1.0.0"
   ```
   ```powershell
   git branch -M main
   ```
   ```powershell
   git remote add origin https://github.com/SEU-USUARIO/shark-trader.git
   ```
   ```powershell
   git push -u origin main
   ```
   O `.gitignore` já exclui `node_modules/`, `dist/` e `release/`.

## 3. Hospedar a política de privacidade no GitHub Pages
1. No repositório: **Settings → Pages**.
2. *Source*: **Deploy from a branch** → Branch `main`, pasta **`/docs`** → **Save**.
3. Depois de 1 a 2 minutos, a política fica em:
   `https://SEU-USUARIO.github.io/shark-trader/privacy.html`
4. Abra o link para conferir. Esse é o endereço que vai na loja.

## 4. Conta de desenvolvedor da Chrome Web Store
1. Acesse https://chrome.google.com/webstore/devconsole com uma conta Google. Uma conta separada para publicar é uma boa ideia.
2. Aceite o contrato de desenvolvedor.
3. Pague a **taxa única de registro** (historicamente US$ 5) com cartão. O pagamento é feito **por você**, na página do Google.
4. Em **Account**, preencha o e-mail de contato e **verifique-o**. Sem isso não é possível publicar.
5. Opcional: informe se você é *trader* (vendedor comercial) conforme a regra da UE. Para um projeto gratuito e pessoal, normalmente é "não *trader*".

## 5. Enviar o item
1. No Developer Dashboard: **New item** → envie `release/shark-trader-v1.0.0.zip`.
2. **Store listing** (textos em `docs/STORE_LISTING.md`):
   - Descrição em português e inglês (adicione o idioma em *Add language*).
   - Categoria: **Ferramentas / Tools**.
   - Ícone 128×128: `store/icon-store-128.png`.
   - Screenshots 1280×800: veja "Screenshots" em `STORE_LISTING.md`.
   - Imagem promocional pequena 440×280: `store/promo-small-440x280.png`. Marquee opcional: `store/promo-marquee-1400x560.png`.
3. **Privacy practices**:
   - *Single purpose*: copie de `STORE_LISTING.md`.
   - Justificativa de **cada permissão** e de cada host: copie de `STORE_LISTING.md`.
   - *Remote code*: **No, I am not using remote code**.
   - *Data usage*: marque **Authentication information** e **Website content**. Os dados são processados só localmente para a funcionalidade principal. Depois marque as três certificações (não vende, não usa para outros fins, não usa para crédito).
   - *Privacy policy URL*: o link do GitHub Pages.
4. **Distribution**: Public, todos os países (ou os que preferir), grátis.
5. **Submit for review**. A revisão costuma levar de alguns dias a algumas semanas. Itens com permissão de host passam por revisão mais detalhada.

### Se a revisão recusar
- Leia o e-mail: ele cita a política violada.
- Motivos comuns: justificativa de permissão vaga, descrição que promete o que a extensão não faz, uso de marca. O nome "Roblox" aparece só de forma descritiva, nunca como se fosse a marca da extensão. Não use logos do Roblox nas imagens.
- Corrija, aumente a versão (`docs/UPDATING.md`) e envie de novo.

## 6. Microsoft Edge Add-ons (gratuito)
1. Acesse https://partner.microsoft.com/dashboard/microsoftedge e crie a conta de desenvolvedor, que é gratuita.
2. **Create new extension** → envie **o mesmo ZIP**.
3. Preencha a ficha com os mesmos textos, imagens e link da política.
4. Envie para certificação.

## 7. Brave
O Brave instala extensões direto da Chrome Web Store. Não é preciso publicar separado.

## Responsabilidades e cuidados
- Os Termos de Uso do Roblox valem para os usuários. A extensão não automatiza ações de trade.
- Não colete dados, não adicione analytics e não mude a política de privacidade sem atualizar a ficha da loja.
- Values de terceiros são **estimativas**. Deixe isso claro na descrição e no suporte.
