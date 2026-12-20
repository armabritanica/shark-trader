# Integrações: viabilidade e limitações

Pesquisa feita em dezembro de 2026.

## Roblox (oficial)

| Uso | Endpoint | Status |
|---|---|---|
| Usuário conectado | `GET https://users.roblox.com/v1/users/authenticated` | ativo |
| Listar trades | `GET https://trades.roblox.com/v1/trades/{Inbound\|Outbound\|Completed\|Inactive}?limit=&cursor=&sortOrder=Desc` | **legado**, ainda documentado |
| Detalhes da trade | `GET https://trades.roblox.com/v2/trades/{tradeId}` (recomendado; marcado como experimental) | ativo |
| Detalhes (alternativa) | `GET https://trades.roblox.com/v1/trades/{tradeId}` | legado, usado se o v2 falhar |
| Imagens de itens | `GET https://thumbnails.roblox.com/v1/assets?assetIds=…` | ativo |
| Avatares | `GET https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=…` | ativo |

- **RAP**: vem no próprio detalhe da trade (`recentAveragePrice`, em v1 e v2). Por isso não é preciso chamar `economy.roblox.com`.
- **Formato v2**: `participantAOffer` / `participantBOffer`, cada um com `user`, `robux` e `items[]` (`collectibleItemInstanceId`, `itemTarget.targetId`, `itemName`, `serialNumber`, `recentAveragePrice`…). O formato v1 usa `offers[]` com `userAssets[]`. A extensão entende os dois e identifica o seu lado pelo ID do usuário conectado.
- **Autenticação**: essas APIs web usam a sessão de quem está logado no navegador. A extensão faz `fetch` com `credentials: 'include'` a partir do service worker, e o navegador anexa a sessão sozinho. **A extensão nunca lê o cookie.** Open Cloud (API key/OAuth) é voltado a criadores e não dá acesso às trades pessoais do usuário.
- **Somente GET**: as rotas de enviar, aceitar, recusar e contra-propor **não são usadas** nem implementadas.

### Riscos conhecidos
- Em abril de 2026 a Roblox publicou *"Data Stewardship Principles & Cookie-based API Update"*. O texto diz que as APIs de cookie servem ao uso humano do site, que os limites de requisição vão cair e que alguns endpoints podem ser desativados. A listagem de trades é **legada**. Se ela for removida:
  - a Visão Shark e as notificações mostram o erro claramente;
  - o modo demonstração continua funcionando;
  - a arquitetura isola o acesso em `src/roblox/client.ts`, então basta trocar esse arquivo.
- Mitigação já implementada: fila com intervalo mínimo de 400 ms por host, no máximo 2 novas tentativas com espera exponencial (só em rede/429/5xx), respeito ao `Retry-After` e **cooldown de 2 min** após 429 persistente. Respostas 401 e 403 nunca são repetidas.

## Rolimon's (terceiros)
- Endpoint público: `GET https://api.rolimons.com/items/v2/itemdetails`, a base inteira em uma requisição, sem autenticação.
- Formato: `items[assetId] = [name, acronym, rap, value, default_value, demand, trend, projected, hyped, rare]`. `-1` significa "não definido".
- Limite citado pela comunidade: cerca de 10 req/min, com cache de 60 s no servidor. A extensão baixa no máximo a cada 10 min (alarme de 30 min) e envia **sem cookies**.
- A Rolimon's **não publica termos de API**. Um representante já pediu que desenvolvedores entrem em contato antes de usar os dados em projetos. **Recomendação: escreva para a Rolimon's antes de publicar** e cite a fonte (a extensão já mostra "Value: Rolimon's (terceiros)").
- Você pode desligar o provedor (popup → Dados → Fonte de values → Nenhuma). Nesse caso só o RAP oficial é exibido.

## Por que um painel próprio em vez de editar a página do Roblox
O HTML de `roblox.com/trades` não tem contrato público e muda sem aviso. Por isso a extensão injeta **um único** host com Shadow DOM fechado. Ele não lê nem altera o DOM do Roblox, então não duplica elementos durante a navegação dinâmica e não quebra quando o site muda. A mesma interface existe em `trades.html` dentro da extensão.

## Notificações: limitações
- Só funcionam com o **navegador aberto**. O service worker roda enquanto o navegador está aberto, mesmo sem nenhuma aba do Roblox.
- Exigem estar **logado no Roblox** no mesmo perfil. Se a sessão expirar, o popup mostra "Desconectado" e nada é notificado.
- Intervalo de 1, 2 (padrão), 5 ou 10 min. O Chrome não permite alarmes abaixo de 30 s.
- Ao instalar, trocar de conta ou reativar um tipo de aviso, a primeira leitura **só memoriza** as trades existentes, para não notificar trades antigas.
- No máximo 3 notificações individuais por rodada, mais um resumo "+N trades novas".
- Não há backend nem push: funcionar com o navegador fechado exigiria um servidor com acesso à sua sessão, o que **não é seguro nem permitido**.
