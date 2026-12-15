# 📍 CEP & Geolog Pro — Edge Postal & Geolocation API

> **Microsserviço de Alta Frequência em Cloudflare Edge (<2ms)**  
> Consulta de CEP com cache em Cloudflare KV e fallback para BrasilAPI e ViaCEP. A consulta básica **não exige chave de API**.
> Geolog complementado por dados municipais integrados e pelos provedores de consulta.
> **Hash Criptográfico de Auditoria (SHA-256)** em cada requisição para conformidade estrita com a LGPD.

[![Status](https://img.shields.io/badge/Status-Cloudflare%20Edge%20API-success.svg)](#)
[![Latency](https://img.shields.io/badge/Latency-sub--2ms-10b981.svg)](#)
[![Audit](https://img.shields.io/badge/Audit-SHA--256%20LGPD-38bdf8.svg)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## O que é

API HTTP de consulta de CEP e dados municipais/geográficos (Geolog) para formulários, cadastros, checkout e ERPs, hospedada somente na **Cloudflare** (Workers na borda).

- **Linguagem:** o serviço é um Worker em JavaScript; o consumo é por HTTP/JSON, a partir de qualquer linguagem (exemplos em cURL e JavaScript abaixo). Não é preciso instalar nada para consultar a API pública.
- **Chave de API:** não é obrigatória para a consulta básica. Uma chave (`x-api-key`), quando emitida, é opcional e serve para limites maiores (por exemplo, lote maior), conforme o plano aplicável.
- **Estado atual:** hoje a consulta usa cache em Cloudflare KV com fallback para BrasilAPI e ViaCEP. A arquitetura de shards em KV para ampliar a cobertura do cache está a caminho; até lá, não prometa cobertura de uma base própria completa a partir deste README.

### Exemplo em JavaScript (`fetch`)

```javascript
const res = await fetch('https://ceps-pro-api.vicknovais03.workers.dev/api/cep/01310100');
const dados = await res.json();
console.log(dados);
```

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
Envie somente os CEPs desejados. Sem chave, o limite é de 5 CEPs por requisição; com uma chave Pro opcional (header `x-api-key: <sua-chave>`), o limite sobe para 50:
```bash
curl -X POST "https://ceps-pro-api.vicknovais03.workers.dev/api/cep/lote" \
  -H "Content-Type: application/json" \
  -d '{"ceps":["01310-100","20031-170"]}'
```
Cada CEP enviado recebe seu próprio resultado ou erro; o endpoint não envia outros registros.

### 2. Validação Estrutural Rápida (<1ms, sem chamada externa)
```bash
curl -X GET "https://ceps-pro-api.vicknovais03.workers.dev/api/validar-cep?cep=01310-100"
```

---

## 🛡️ Rate Limiting & Proteção de Cotas

- **Plano Gratuito / Básico:** até 60 requisições por janela de 60 segundos no isolate.
- **Com chave opcional (`x-api-key`):** até 300 requisições/minuto, conforme o plano aplicável.
- O contador em memória não é uma cota diária global e não é compartilhado entre todos os isolates/locais de borda da Cloudflare. A API retorna `429 Too Many Requests` com cabeçalho `Retry-After` quando o contador daquele isolate excede o limite.

---

## 🧪 Desenvolvimento e testes

Requer Node.js. No clone do repositório:

```bash
npm test
```

## 📄 Licença

Licença declarada deste projeto: **MIT** (ver o badge no topo e o campo `license` do `package.json`).
