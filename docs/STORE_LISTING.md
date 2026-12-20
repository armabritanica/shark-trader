# Ficha da loja (Chrome Web Store / Edge Add-ons)

## Nome
- PT: **Shark Trader – Trades do Roblox**
- EN: **Shark Trader – Roblox Trades**

## Resumo curto (até 132 caracteres)
- PT: Veja RAP, values, ganho e perda das suas trades do Roblox e receba notificações de trades novas.
- EN: See RAP, values, wins and losses for your Roblox trades and get notified about new trades.

## Descrição (PT)
Shark Trader é uma ferramenta independente para quem negocia itens limitados no Roblox.

O QUE FAZ
• Visão Shark em roblox.com/trades: trades recebidas, enviadas, completadas e encerradas, com totais e indicador de ganho (verde), perda (vermelho) ou empate.
• Detalhe de cada trade: itens que você dá e recebe, RAP, value, tags Rare e Proj, Total RAP, Total Value e diferença em número e porcentagem, sempre do seu ponto de vista.
• Robux incluídos na conta (com a taxa de 30% do Roblox) e aviso quando há dados incompletos.
• Notificações de trades novas, enviadas e completadas, com avatar, som e voz opcionais e modo minimalista.
• Modo demonstração com dados fictícios.
• Português e inglês.

DADOS
• RAP e itens vêm do próprio Roblox (oficial).
• Values e tags vêm da Rolimon's (estimativas de terceiros, não oficiais). Você pode desligar essa fonte.

PRIVACIDADE E SEGURANÇA
• Somente leitura: nunca aceita, envia ou recusa trades.
• Não lê cookies, senhas ou tokens. Não tem servidores, analytics nem anúncios.
• Política de privacidade: https://armabritanica.github.io/shark-trader/privacy.html

LIMITAÇÕES
• Notificações exigem o navegador aberto e você logado no Roblox.

Shark Trader não tem afiliação com a Roblox Corporation nem com a Rolimon's.

## Description (EN)
Shark Trader is an independent tool for people who trade limited items on Roblox.

FEATURES
• Shark View on roblox.com/trades: received, sent, completed and closed trades, with totals and a win (green), loss (red) or even indicator.
• Trade details: items you give and receive, RAP, value, Rare and Proj tags, total RAP, total value and the difference in numbers and percent, always from your point of view.
• Robux are included (with Roblox's 30% fee), and incomplete data is flagged.
• Notifications for new, sent and completed trades, with avatar, optional sound and voice, and a minimal mode.
• Demo mode with fictional data.
• Portuguese and English.

DATA
• RAP and items come from Roblox itself (official).
• Values and tags come from Rolimon's (third-party estimates, unofficial). This source can be turned off.

PRIVACY & SAFETY
• Read-only: it never accepts, sends or declines trades.
• Never reads cookies, passwords or tokens. No servers, analytics or ads.
• Privacy policy: https://armabritanica.github.io/shark-trader/privacy.html

LIMITATIONS
• Notifications require the browser to be open and you to be signed in to Roblox.

Shark Trader is not affiliated with Roblox Corporation or Rolimon's.

## Single purpose
PT: Mostrar a análise (RAP, values, ganho/perda) das trades do Roblox do próprio usuário e notificá-lo sobre trades novas.
EN: Show an analysis (RAP, values, gain/loss) of the user's own Roblox trades and notify them about new trades.

## Justificativas de permissão (EN, para colar no painel)
- **storage**: Saves the user's settings, the IDs of trades already notified (to avoid duplicates) and a local cache of item values.
- **alarms**: Periodically checks (every 1–10 minutes, user-configurable) for new trades to notify the user.
- **notifications**: Shows a desktop notification when a new trade arrives, is sent or is completed.
- **offscreen**: Plays the optional notification sound (audio cannot be played from a service worker).
- **tts**: Optional voice narration of new trade notifications, enabled by the user.
- **Host trades.roblox.com**: Read-only access to the user's own trade lists and trade details to compute totals and detect new trades.
- **Host users.roblox.com**: Identifies the signed-in user so totals are computed from their side of the trade.
- **Host thumbnails.roblox.com / *.rbxcdn.com**: Loads item and avatar images shown in the interface and notifications.
- **Host api.rolimons.com**: Downloads the public item value database (no user data is sent).
- **Content script on www.roblox.com/trades**: Adds the "Shark View" button and panel to the trades page only.

## Screenshots (1280×800, de 1 a 5)
Use o **modo demonstração**, para não expor dados reais de outros usuários:
1. Carregue a extensão, abra o popup → **Página de trades** → **Abrir demonstração**.
2. Ajuste a janela para 1280×800. No Chrome: F12 → *Toggle device toolbar* → *Responsive* 1280×800, e use **Capture screenshot** no menu ⋮ do DevTools.
3. Capturas sugeridas:
   1. Lista + detalhe de uma trade com ganho (TubarãoAzul).
   2. Trade com Robux e item "Sem value" (OrcaRápida), rolando até os totais.
   3. Aba Completadas mostrando o aviso de dados incompletos.
   4. Popup de configurações. Abra `popup.html?welcome=1` em uma aba para capturar em tamanho maior.
   5. Uma notificação (botão **Testar notificação**).
4. Não use logotipos do Roblox e não mostre nomes de usuários reais.
