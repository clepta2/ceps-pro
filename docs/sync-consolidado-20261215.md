# Sync consolidado com o Worker vivo — 2026-12-15

Caminho único de merge deste repo (PR draft consolidado). Sem deploy
neste lote, sem merge automático, nenhum segredo neste documento.

## Vivo conferido (Cloudflare, só leitura)

- Worker `ceps-pro-api` (`ceps-pro-api.vicknovais03.workers.dev`),
  versão v19 `98a20c22-71ac-4695-bbea-f5faedaa9c1a`, deployment
  `6ed0dc73-1dc0-45b9-bde0-73070eaea162` a 100%.
- Módulos vivos baixados e comparados: `worker.js` e `site-assets.js`
  divergiam do branch `sync/vivo-v13` (v13) e foram sincronizados do
  vivo; `municipios_geo.js` já era idêntico ao da `main`.
- O vivo já não tem fallback externo (BrasilAPI/ViaCEP removidos):
  base própria em shards KV (CNEFE 2022 + DNE/OpenCEP, gerada em
  2026-11-11, 877 shards), `X-RateLimit-*` em toda resposta, cache
  compartilhado só do payload público e busca por rua nos shards.
- Bindings vivos: `CEPS_KV` e `CEPS_SHARDS_KV` (KV) + 5 vars de texto.
  Nenhum binding de segredo listado; as settings consultadas não
  listavam observability após os uploads recentes.
- Prova viva: `GET /health` 200 (limite 120), `GET /api/cep/01310100`
  200 `fonte=ceps_shards_kv` `Cache-Control: private` limite 60,
  chave falsa mantém 60, `PUT` 405.

## O que este PR consolida

- `worker.js`/`site-assets.js` do vivo v19. Único delta repo > vivo:
  `Allow: GET, POST, OPTIONS` nas respostas `405` (o vivo ainda não
  manda esse header; entra no próximo deploy aprovado, sem regressão).
- `wrangler.toml` com `CEPS_SHARDS_KV` e observability com
  `redact_query_string=true` (publicar do repo restaura o redact).
- README/LICENSE/package verdadeiros: sem chave obrigatória, sem
  badge de chave, MIT com copyright só `clepta2`, base e limites reais.
- SDK `ceps-pro.js` (endpoint Cloudflare, sem chave) e `test.js`
  cobrindo `405`/`Allow`/`no-store` e chave falsa sem elevação.

## Pendências / decisão do dono

- Merge deste PR e fechar os PRs substituídos (não fechados aqui).
- Antes de merge/deploy: confirmar Workers Builds (merge publica?),
  backup dos 877 shards fora do KV (repo não recria a base) e validar
  na rota real após publicar (`/health`, CEP shards, lote 6 = 413).
- Resíduo no vivo/repo: rotas e assets legados de marca
  (`/ponte-suite.css`, `/brand/ozpro-mark.svg`, título da landing).
  Limpar exige deploy próprio aprovado; não foi mexido para o repo
  não divergir do vivo além do `Allow` declarado acima.
- Rate limit segue por isolate (não é cota global); binding de rate
  limiting por colo é o próximo passo se quiser teto compartilhado.

Rollback: fechar o PR e apagar a branch; a API no ar não muda.
