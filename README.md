# 📍 CEP & Geolog Pro

> **API de CEP no Cloudflare Workers, sem chave obrigatória.**
> Consulta na base própria em shards KV (IBGE CNEFE 2022, divulgação 2024,
> mesclada com DNE/OpenCEP; base gerada em 2026-11-11, 877 shards),
> sem fallback externo. Geolog de municípios integrado ao Worker.

[![CI](https://github.com/clepta2/ceps-pro/actions/workflows/ci.yml/badge.svg)](https://github.com/clepta2/ceps-pro/actions/workflows/ci.yml)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-yellow.svg)](#)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-orange.svg)](#)
[![License: Proprietary](https://img.shields.io/badge/License-Propriet%C3%A1ria-red.svg)](LICENSE)
[![Version](https://img.shields.io/badge/Version-1.0.0-informational.svg)](package.json)

---

## Endpoints em produção

Base URL: **`https://ceps-pro-api.vicknovais03.workers.dev`**

```bash
# Consulta por CEP
curl "https://ceps-pro-api.vicknovais03.workers.dev/api/cep/01310100"

# Consulta com validação do número na rua
curl "https://ceps-pro-api.vicknovais03.workers.dev/api/cep/01310100?num=1000"

# Consulta via POST (JSON, sem mutação)
curl -X POST "https://ceps-pro-api.vicknovais03.workers.dev/api/cep" \
  -H "Content-Type: application/json" \
  -d '{"cep": "01310-100", "num": "1000"}'

# Lote: até 5 CEPs por requisição sem chave
curl -X POST "https://ceps-pro-api.vicknovais03.workers.dev/api/cep/lote" \
  -H "Content-Type: application/json" \
  -d '{"ceps":["01310-100","20031-170"]}'

# Validação estrutural
curl "https://ceps-pro-api.vicknovais03.workers.dev/api/validar-cep?cep=01310-100"

# Saúde e fonte/data da base
curl "https://ceps-pro-api.vicknovais03.workers.dev/health"
```

CEP genérico de localidade pode voltar parcial (cidade/UF da base
própria, sem logradouro), sinalizado na resposta. CEP não localizado
responde `404`.

## SDK cliente

`ceps-pro.js` neste repositório é o cliente JavaScript (ESM), sem chave:

```javascript
import { CepsPro } from './ceps-pro.js';

const ceps = new CepsPro();
const endereco = await ceps.consultarCep('01310-100');
```

## Rate limiting e antiabuso

- **Leitura sem chave obrigatória**: 60 requisições/minuto por IP
  (`/health` tem balde próprio de 120/minuto); lote e busca custam mais
  tokens. Toda resposta traz `X-RateLimit-Limit/Remaining/Reset`.
- Chave falsa (inclusive com prefixo conhecido) **não eleva** limite nem
  tamanho de lote; só eleva uma chave exatamente igual a um segredo
  configurado no Worker, se houver.
- Métodos indevidos (`PUT`/`DELETE`/`PATCH`) respondem `405` com
  `Allow: GET, POST, OPTIONS` e `Cache-Control: no-store`.
- O contador é local por isolate da Cloudflare, não uma cota global.
  Ao exceder, a API responde `429` com `Retry-After`.
- A resposta de consulta é `private` (traz auditoria do solicitante);
  o cache compartilhado guarda só o payload público do CEP.

## Testes

```bash
npm test
```

## Licença

Proprietária — todos os direitos reservados. Veja [LICENSE](LICENSE). Copyright (c) 2026 clepta2.
