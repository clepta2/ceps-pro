# 📍 CEP & Geolog Pro — Edge Postal & Geolocation API

> **API de CEP no Cloudflare Workers**  
> Consulta CEP pelo KV quando populado, com fallback para BrasilAPI e ViaCEP. A disponibilidade de uma base DNE/CNEFE própria completa não está confirmada.
> Geolog complementado por dados municipais integrados e pelos provedores de consulta.
> **Hash Criptográfico de Auditoria (SHA-256)** em cada requisição para conformidade estrita com a LGPD.

[![CI](https://github.com/clepta2/ceps-pro/actions/workflows/ci.yml/badge.svg)](https://github.com/clepta2/ceps-pro/actions/workflows/ci.yml)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-yellow.svg)](#)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-orange.svg)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/Version-1.0.0-informational.svg)](package.json)

---

## ⚡ Endpoints Oficiais em Produção

Base URL Oficial de Borda (Cloudflare Anycast):  
👉 **`https://ceps-pro-api.vicknovais03.workers.dev`**

### 1. Consulta Completa de CEP & Geolog (GET & POST)
```bash
# Consulta por CEP
curl -X GET "https://ceps-pro-api.vicknovais03.workers.dev/api/cep/01310100"

# Consulta com validação física do número da casa na rua
curl -X GET "https://ceps-pro-api.vicknovais03.workers.dev/api/cep/01310100?num=1000"

# Consulta via POST (JSON)
curl -X POST "https://ceps-pro-api.vicknovais03.workers.dev/api/cep" \
  -H "Content-Type: application/json" \
  -d '{"cep": "01310-100", "num": "1000"}'
```

### Consulta de CEPs em lote
Envie somente os CEPs desejados, sem chave obrigatória na leitura. Respeite o limite antiabuso por IP:
```bash
curl -X POST "https://ceps-pro-api.vicknovais03.workers.dev/api/cep/lote" \
  -H "Content-Type: application/json" \
    -d '{"ceps":["01310-100","20031-170"]}'
```
Cada CEP enviado recebe seu próprio resultado ou erro; o endpoint não envia outros registros.

### 2. Validação estrutural
```bash
curl -X GET "https://ceps-pro-api.vicknovais03.workers.dev/api/validar-cep?cep=01310-100"
```

---

## 🛡️ Rate Limiting & Proteção de Cotas

- **Leitura sem chave obrigatória**, com limite antiabuso por IP e cache de servidor (KV/RAM) para proteger a cota.
- Chave falsa não eleva limite. Métodos de escrita indevidos (`PUT`/`DELETE`) respondem `405`.
- O contador em memória não é uma cota diária global e não é compartilhado entre todos os isolates/locais de borda da Cloudflare. A API retorna `429 Too Many Requests` com cabeçalho `Retry-After` quando o contador daquele isolate excede o limite.

---

## 🧪 Bateria de Testes

```bash
npm test
```
