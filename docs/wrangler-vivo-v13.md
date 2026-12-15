# wrangler.toml × Worker vivo v13 — divergência e ordem

Data da conferência: 2026-12-15, Cloudflare só leitura.

## O problema

O Worker vivo (`ceps-pro-api`, deployment
`5f26770e-be77-475e-8762-7876755bca5b`, versão v13
`7f3213eb-88ed-400b-82d6-959dd880609a` a 100%) tinha configuração
que o `wrangler.toml` da `main` não declarava. Publicar do repo
nesse estado derrubaria parte do que está no ar:

| Item | Vivo v13 | `wrangler.toml` da `main` (antes) |
| --- | --- | --- |
| Binding `CEPS_KV` | sim | sim |
| Binding `CEPS_SHARDS_KV` (namespace `ceps-shards`) | sim | **não** — publicar derruba a leitura de shards |
| `observability.enabled` | `true` | `true` |
| `observability.redact_query_string` | `true` | **ausente** — publicar voltaria a gravar query string nos logs |
| `observability.head_sampling_rate` | `1` | ausente |
| `observability.logs` | `enabled=true`, `head_sampling_rate=1`, `persist=true`, `invocation_logs=true` | ausente |
| `observability.traces` | `enabled=false`, `persist=true`, `head_sampling_rate=1` | ausente |
| `compatibility_date` | `2026-10-01` | `2026-10-01` (igual) |
| Vars texto (`SERVICE_NAME`, `ENVIRONMENT`, `GITHUB_REPO`, `DOCS_URL`, `API_VERSION`) | iguais às do repo | iguais às do vivo |

Este lote declara no `wrangler.toml` exatamente o que o vivo já
tem: binding `CEPS_SHARDS_KV`, `redact_query_string = true` e os
blocos `logs`/`traces` como conferidos. Nada novo é inventado;
nome, `main`, `workers_dev`, compatibilidade e vars existentes
foram preservados. Não há rotas declaradas no repo (o vivo usa o
host `workers.dev`), então nenhuma rota foi criada aqui.

## Ordem com os PRs abertos

Este lote mexe só em `wrangler.toml` + este doc, arquivos
disjuntos dos outros PRs abertos, então não conflita com nenhum:

- PR #4 (`sync/vivo-v13`, draft): `worker.js` +
  `docs/sync-vivo-v13.md`. É o sync do código vivo. Ordem
  declarada: este lote pode entrar **junto ou logo depois do #4**;
  os dois juntos deixam repo = vivo (código + configuração).
  Mergear só o #4 e publicar do repo ainda derruba shards/redact
  até este lote entrar.
- PR #1 (antiabuso): conflita com o #4 em `worker.js`; não
  conflita com este lote. Decisão de ordem #1 × #4 continua aberta.
- PR #2 (README) e PR #3 (SDK, draft): sem conflito de arquivo
  com este lote.

## Antes de qualquer merge/publicação

1. **Confirmar Workers Builds/CI**: se o build automático estiver
   ligado neste repo, merge na `main` pode virar deploy. Conferir
   no painel da Cloudflare antes de mergear qualquer um dos PRs.
2. **R2 banido nesta conta**: não tentar criar bucket R2 nem mover
   shards para R2. A base de shards continua em KV
   (`CEPS_SHARDS_KV`).
3. **Backup dos shards**: manifesto + 877 shards `NNN.json.gz`
   vivem só no KV, fora do repo. Antes de publicar do repo,
   exportar/backup fora do KV — o repo sozinho não recria a base.
4. Publicar só depois de #4 + este lote na `main`, e validar na
   tela/rota real: health, CEP com `fonte=ceps_shards_kv`, lote
   acima do teto sem chave recusado.

## Rollback deste lote

Fechar o PR e apagar a branch `fix/wrangler-vivo-v13`. Nenhum
deploy é feito por este lote; o Worker no ar não muda.
