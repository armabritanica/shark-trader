# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e [SemVer](https://semver.org/lang/pt-BR/).

## [1.0.0] – 2026-12-19
### Adicionado
- Visão Shark em `roblox.com/trades` e página interna `trades.html`: abas Recebidas, Enviadas, Completadas e Encerradas; lista com totais e indicadores de ganho, perda e empate; detalhe com cards no estilo do Roblox, RAP, value, tags Rare/Proj, totais e diferença em número e porcentagem.
- Suporte aos formatos de detalhe de trade v2 e v1 do Roblox, com perspectiva do usuário conectado.
- Robux com taxa de 30%, deduplicação de itens e sinalização de dados incompletos ou estimados.
- Provedor de values substituível (Rolimon's) com cache persistente.
- Notificações de trades recebidas, enviadas e completadas, com avatar redondo ou quadrado, som, voz e modo minimalista, sem duplicatas e sem disparar trades antigas.
- Popup de configurações em português e inglês.
- Modo demonstração com dados fictícios.
- Proteções de rede: fila por host, novas tentativas com espera progressiva, cooldown em 429, tratamento de 401 e 403.
