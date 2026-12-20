# Guia de atualizações

1. Faça as alterações e rode:
   ```powershell
   npm test
   ```
2. Aumente a versão em `package.json`. A build copia a versão para o `manifest.json`. Use [SemVer](https://semver.org/lang/pt-BR/):
   - `1.0.1`: correção
   - `1.1.0`: nova funcionalidade
   - `2.0.0`: mudança grande (ex.: nova permissão)
3. Registre a mudança no `CHANGELOG.md`.
4. Gere o pacote:
   ```powershell
   npm run release
   ```
5. Versione no GitHub:
   ```powershell
   git commit -am "v1.0.1"
   ```
   ```powershell
   git tag v1.0.1
   ```
   ```powershell
   git push --follow-tags
   ```
6. Chrome Web Store: Dashboard → item → **Package → Upload new package** → envie o ZIP novo → **Submit for review**.
7. Edge Add-ons: item → **Update** → envie o mesmo ZIP.

## Cuidados
- **Permissões novas** fazem o Chrome desativar a extensão até o usuário aceitar. Evite, e explique no changelog quando for inevitável.
- A versão enviada precisa ser **maior** que a publicada.
- As configurações dos usuários são preservadas. Para adicionar um campo, ponha o padrão em `DEFAULT_SETTINGS` e trate em `mergeSettings` (`src/shared/settings.ts`).
- Se a política de privacidade mudar, atualize `docs/privacy.html` (GitHub Pages) **e** a ficha da loja.
- Se o Roblox mudar ou remover um endpoint, ajuste só `src/roblox/client.ts` e `src/core/normalize.ts`, com um teste novo em `tests/normalize.test.ts`.
