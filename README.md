# 🦈 Shark Trader

Extensão para **Chrome, Microsoft Edge e Brave** (Manifest V3) que analisa as suas trades do Roblox. Ela mostra RAP, values, tags e o ganho ou a perda de cada trade, sempre do seu ponto de vista. Também avisa quando chega uma trade nova.

> Projeto independente, sem afiliação com a Roblox Corporation ou com a Rolimon's.
> A extensão **só lê dados**: não aceita, envia, recusa nem altera trades, e nunca lê cookies, senhas ou tokens.

## Funcionalidades

- **Visão Shark** em `roblox.com/trades`: botão flutuante que abre um painel com:
  - abas Recebidas, Enviadas, Completadas e Encerradas;
  - lista com avatar, nome, tempo desde a trade, totais dados/recebidos e um indicador verde (ganho), vermelho (perda) ou cinza (empate);
  - visual no estilo da página de trades do Roblox;
  - detalhe com *Itens que você dá* e *Itens que você recebe*, cards com imagem, serial, RAP, value, tags RARE/PROJ e links;
  - Total RAP, Total Value, estimativa e diferença em número e em porcentagem.
- **Página própria de trades** dentro da extensão (`trades.html`), que funciona mesmo se o Roblox mudar o site.
- **Notificações** de trades recebidas, enviadas e completadas, com avatar redondo ou quadrado, som, voz e modo minimalista. Ao clicar, abre a trade.
- **Modo demonstração** com dados fictícios, para testar sem conta Roblox.
- Interface em **português (padrão) e inglês**.

## Como os dados funcionam

| Dado | Origem | Tipo |
|---|---|---|
| Trades, itens, RAP (`recentAveragePrice`), serial | APIs web do Roblox (`trades.roblox.com`) | **Oficial** |
| Imagens de itens e avatares | `thumbnails.roblox.com` | **Oficial** |
| Value, Rare, Projected | Rolimon's (`api.rolimons.com/items/v2/itemdetails`) | **Terceiros** (estimativa da comunidade) |

- Item sem value aparece como **"Sem value"**. O RAP dele entra só na linha separada "Estimativa (value + RAP)" e é marcado com `*`.
- Item sem RAP e sem value marca os totais como **incompletos**. Nenhum valor ou tag é inventado.
- Robux recebidos contam **70%** (o Roblox cobra 30% de taxa). Robux dados contam 100%.
- Duas cópias do mesmo item contam as duas. A mesma cópia repetida na resposta conta uma vez só.

Detalhes técnicos e limitações estão em [docs/API_NOTES.md](docs/API_NOTES.md).

---

## Instalação local (passo a passo)

### 1. Pré-requisitos
- [Node.js](https://nodejs.org) 20 ou superior (testado com Node 26).
- Chrome, Edge ou Brave atualizado.

### 2. Instalar as dependências
Na pasta do projeto:
```powershell
npm install
```

### 3. Executar em modo desenvolvimento
```powershell
npm run icons
```
```powershell
npm run watch
```
O `watch` recompila a pasta `dist/` a cada alteração. Depois de cada mudança, clique em **↻ Recarregar** na extensão (passo 6).

### 4. Gerar a build
```powershell
npm run build
```
Para a build de produção (minificada e sem sourcemaps):
```powershell
npm run build:prod
```

### 5. Rodar os testes
```powershell
npm test
```
```powershell
npm run typecheck
```

### 6. Carregar no Chrome ou no Brave
1. Abra `chrome://extensions` (no Brave: `brave://extensions`).
2. Ligue o **Modo do desenvolvedor**, no canto superior direito.
3. Clique em **Carregar sem compactação** (*Load unpacked*).
4. Selecione a pasta **`dist`** do projeto. Não selecione a raiz.
5. Fixe o ícone 🦈 na barra (ícone de quebra-cabeça → alfinete).

### 7. Testar no Microsoft Edge
1. Abra `edge://extensions`.
2. Ligue **Modo de desenvolvedor**, no menu lateral esquerdo.
3. Clique em **Carregar descompactação** e escolha a pasta `dist`.
4. O resto do uso é igual ao Chrome.

### 8. Testar sem conta Roblox
- Popup → **Página de trades** → **Abrir demonstração**, ou
- Popup → **Dados** → ligue **Modo demonstração**: a Visão Shark em roblox.com também passa a usar os dados fictícios.
- Popup → **Notificações** → **Testar notificação**.

### 9. Como identificar erros
| Onde | Como abrir |
|---|---|
| Service worker (notificações, APIs) | `chrome://extensions` → Shark Trader → link **service worker** → aba *Console* |
| Popup | Clique com o botão direito no popup → **Inspecionar** |
| Visão Shark em roblox.com | F12 na página de trades → *Console* (mensagens começam com `[Shark Trader]`) |
| Erros gerais da extensão | Botão **Erros** no card da extensão em `chrome://extensions` |

Problemas comuns:
- **"Você não está conectado"**: entre em roblox.com no mesmo perfil do navegador.
- **"Muitas requisições"**: o Roblox respondeu 429. A extensão pausa sozinha e tenta de novo depois.
- **Notificação não aparece**: verifique se o sistema permite notificações do navegador (no Windows: Configurações → Sistema → Notificações).

---

## Estrutura

```
src/
  background/   service worker: alarmes, poller, notificações, caches
  content/      Visão Shark injetada em roblox.com/trades (Shadow DOM)
  core/         lógica pura e testada: cálculo, normalização, dedupe, HTTP
  providers/    provedores de values substituíveis (Rolimon's)
  roblox/       cliente somente leitura das APIs do Roblox
  ui/           componente da Visão Shark (compartilhado)
  popup/        painel de configurações
  pages/        página interna de trades
  demo/         dados fictícios
static/         manifest, HTML, CSS, ícones, _locales
tests/          testes (Vitest)
docs/           política de privacidade (GitHub Pages) e guias
store/          imagens para a Chrome Web Store
```

### Trocar ou adicionar um provedor de values
Implemente a interface `ValueProvider` (`src/providers/types.ts`), registre-a em `src/providers/registry.ts`, inclua o domínio em `host_permissions` e adicione a opção no popup.

## Publicação
- [docs/PUBLISHING.md](docs/PUBLISHING.md): Chrome Web Store, Edge Add-ons, GitHub e GitHub Pages
- [docs/STORE_LISTING.md](docs/STORE_LISTING.md): textos da loja (PT/EN), justificativas de permissão e screenshots
- [docs/UPDATING.md](docs/UPDATING.md): como lançar atualizações
- [CHANGELOG.md](CHANGELOG.md)

## Licença
MIT. Veja [LICENSE](LICENSE).
