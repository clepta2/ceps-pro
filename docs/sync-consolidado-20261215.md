# Sync consolidado com o Worker vivo — 2026-12-15

Caminho único de merge deste repo (PR draft consolidado). Sem deploy
neste lote, sem merge automático, nenhum segredo neste documento.

## Vivo conferido (Cloudflare, só leitura)

- Worker `ceps-pro-api` (`ceps-pro-api.vicknovais03.workers.dev`),
  deployment `7e961957` a 100% (versão `b9abf4d7`), incluindo a
  landing sem marca legada publicada em seguida à primeira conferência.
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

- `worker.js`/`site-assets.js` exatamente como no vivo atual
  (landing sem marca legada, rotas `/suite.css` e
  `/brand/ceps-mark.svg`, `Allow` nas respostas `405`).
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
- Assets soltos do repo (`index.html`, `ponte-icons.js`,
  `ponte-suite.css`, `styles.css`) não são módulos vivos; publicar
  site a partir do repo os traria de volta. Limpeza separada.
- Rate limit segue por isolate (não é cota global); binding de rate
  limiting por colo é o próximo passo se quiser teto compartilhado.

Rollback: fechar o PR e apagar a branch; a API no ar não muda.
