# Sync com o Worker vivo v13 (shards KV)

Sincronização de fonte, sem deploy: este documento registra o que está no ar
e o que o repositório ainda não representa. Nada aqui publica nem altera a
conta Cloudflare.

## Estado vivo conferido (somente leitura, 2026-12-15)

- Worker `ceps-pro-api`, host `ceps-pro-api.vicknovais03.workers.dev`.
- Deployment `5f26770e-be77-475e-8762-7876755bca5b`: versão v13
  `7f3213eb-88ed-400b-82d6-959dd880609a` a 100%.
- Bindings presentes no vivo (nomes e tipos, sem valores de segredo):
  `CEPS_KV` e `CEPS_SHARDS_KV` (`kv_namespace`, namespace `ceps-shards`,
  id `7e0e0370077848648c9a2f37c4f61888`), mais as vars em texto
  `API_VERSION`, `DOCS_URL`, `ENVIRONMENT`, `GITHUB_REPO`, `SERVICE_NAME`.
  Nenhum binding de segredo listado.
- `observability.redact_query_string = true` no vivo.
- Os shards são 877 objetos `NNN.json.gz` por prefixo de 3 dígitos no
  namespace `ceps-shards`; o código lê `CEPS_SHARDS_KV` antes do cache
  `CEPS_KV` e dos fallbacks externos, com `fonte: "ceps_shards_kv"` no hit.
- Smoke de produção já registrado no deploy da v13: `/health` 200,
  CEP público `01310-100` 200 com fonte shards, lote de 6 com chave falsa
  413 (`maxItems=5`, chave falsa não eleva plano).

## O que este sync traz para o repo

- `worker.js`: hunks do código vivo reaplicados sobre a `main`
  (`8c08a67`), incluindo o antiabuso (chave falsa não eleva plano, limite
  por IP, chave só por header, cache negativo em RAM) e a leitura de
  shards KV. O comentário de cabeçalho da `main` foi mantido; o upload da
  v13 não o carregava. Bundle, shards e dados não entram no repo.
- Este arquivo, `docs/sync-vivo-v13.md`.

## Divergências que continuam (não corrigidas neste lote)

1. **Binding de shards só no vivo.** O `wrangler.toml` da `main` declara
   apenas `CEPS_KV`; não declara `CEPS_SHARDS_KV`. Publicar a partir do
   repo hoje derrubaria a leitura de shards (o código tolera a ausência
   e cai nos fallbacks, mas perde a base própria).
2. **`redact_query_string` só no vivo.** O `[observability]` do
   `wrangler.toml` só tem `enabled = true`. Publicar do repo sem declarar
   a redação voltaria a registrar query string nos logs.
3. **Manifesto e shards fora do repo.** Os 877 shards e qualquer manifesto
   de geração vivem só no KV/conta; o repo não tem como recriá-los. Sem
   backup/exportação registrada, apagar o namespace perde a base.
4. **Módulos do vivo fora do escopo.** O Worker vivo também carrega
   `municipios_geo.js` e `site-assets.js`; este lote não os comparou nem
   os alterou.

## Antes de publicar a partir do repo

- Declarar `CEPS_SHARDS_KV` e `redact_query_string = true` no
  `wrangler.toml` (lote separado, com conferência na conta).
- Confirmar se Workers Builds/CI está ligado a este repo; se estiver,
  merge na `main` pode virar deploy. Sem essa confirmação, não mergear.
- Uso continua sem chave obrigatória: chave é opcional e só eleva limite
  se for exatamente um segredo configurado no ambiente; a proteção é
  antiabuso/cota por IP.

## Ordem com os PRs abertos

- PR #1 (`antiabuso-cep-cnpj`) mexe em `worker.js` (+106/−80), `test.js`
  e `README.md`. Este sync já contém o antiabuso do vivo mais os shards,
  então os dois conflitam em `worker.js`: mergear um e fechar/rebasear o
  outro, nunca os dois crus. Os ajustes de `test.js`/`README.md` do PR #1
  não estão neste sync.
- PR #2 (`docs/readme-2026-12-15`) só mexe em `README.md`: sem conflito
  de arquivo com este sync, mas a ordem com o PR #1 (que também toca
  `README.md`) precisa ser decidida.
- PR #3 (`fix/sdk-ceps-pro`, draft) só cria `ceps-pro.js`: sem conflito
  de arquivo; o teto de lote sem chave que ele declara (5) bate com o
  vivo.

Rollback deste lote: fechar o PR e apagar a branch `sync/vivo-v13`.
Nenhum deploy foi feito; a API no ar não muda.
