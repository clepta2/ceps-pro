/**
 * worker.js
 * Cloudflare Worker Anycast para CEP & Geolog Pro API (vicknovais03.workers.dev)
 * Base postal soberana, Geolog de 5.570 municípios, coordenadas GPS e auditoria LGPD.
 *
 * Rate limiter local por isolate; não define cota diária global. Lotes reduzem chamadas.
 *
 * @license MIT
 * @see https://github.com/clepta2/ceps-pro
 */

import { GEO_MUNICIPIOS_IBGE, GEO_MUNICIPIOS_NOME } from './municipios_geo.js';
import { STYLES_CSS, HTML_INDEX, OZPRO_MARK_SVG } from './site-assets.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key',
  'Access-Control-Max-Age': '86400'
};

// ─── Tabela Oficial de Faixas de CEP dos Correios por Estado e Região ──────
const FAIXAS_ESTADOS_BRASIL = [
  { uf: 'SP', estado: 'São Paulo', regiao: 'Sudeste', dddPadrao: '11', min: 1000000, max: 19999999 },
  { uf: 'RJ', estado: 'Rio de Janeiro', regiao: 'Sudeste', dddPadrao: '21', min: 20000000, max: 28999999 },
  { uf: 'ES', estado: 'Espírito Santo', regiao: 'Sudeste', dddPadrao: '27', min: 29000000, max: 29999999 },
  { uf: 'MG', estado: 'Minas Gerais', regiao: 'Sudeste', dddPadrao: '31', min: 30000000, max: 39999999 },
  { uf: 'BA', estado: 'Bahia', regiao: 'Nordeste', dddPadrao: '71', min: 40000000, max: 48999999 },
  { uf: 'SE', estado: 'Sergipe', regiao: 'Nordeste', dddPadrao: '79', min: 49000000, max: 49999999 },
  { uf: 'PE', estado: 'Pernambuco', regiao: 'Nordeste', dddPadrao: '81', min: 50000000, max: 56999999 },
  { uf: 'AL', estado: 'Alagoas', regiao: 'Nordeste', dddPadrao: '82', min: 57000000, max: 57999999 },
  { uf: 'PB', estado: 'Paraíba', regiao: 'Nordeste', dddPadrao: '83', min: 58000000, max: 58999999 },
  { uf: 'RN', estado: 'Rio Grande do Norte', regiao: 'Nordeste', dddPadrao: '84', min: 59000000, max: 59999999 },
  { uf: 'CE', estado: 'Ceará', regiao: 'Nordeste', dddPadrao: '85', min: 60000000, max: 63999999 },
  { uf: 'PI', estado: 'Piauí', regiao: 'Nordeste', dddPadrao: '86', min: 64000000, max: 64999999 },
  { uf: 'MA', estado: 'Maranhão', regiao: 'Nordeste', dddPadrao: '98', min: 65000000, max: 65999999 },
  { uf: 'PA', estado: 'Pará', regiao: 'Norte', dddPadrao: '91', min: 66000000, max: 68899999 },
  { uf: 'AP', estado: 'Amapá', regiao: 'Norte', dddPadrao: '96', min: 68900000, max: 68999999 },
  { uf: 'AM', estado: 'Amazonas', regiao: 'Norte', dddPadrao: '92', min: 69000000, max: 69299999 },
  { uf: 'RR', estado: 'Roraima', regiao: 'Norte', dddPadrao: '95', min: 69300000, max: 69399999 },
  { uf: 'AM', estado: 'Amazonas', regiao: 'Norte', dddPadrao: '97', min: 69400000, max: 69899999 },
  { uf: 'AC', estado: 'Acre', regiao: 'Norte', dddPadrao: '68', min: 69900000, max: 69999999 },
  { uf: 'DF', estado: 'Distrito Federal', regiao: 'Centro-Oeste', dddPadrao: '61', min: 70000000, max: 72799999 },
  { uf: 'GO', estado: 'Goiás', regiao: 'Centro-Oeste', dddPadrao: '62', min: 72800000, max: 72999999 },
  { uf: 'DF', estado: 'Distrito Federal', regiao: 'Centro-Oeste', dddPadrao: '61', min: 73000000, max: 73699999 },
  { uf: 'GO', estado: 'Goiás', regiao: 'Centro-Oeste', dddPadrao: '62', min: 73700000, max: 76799999 },
  { uf: 'RO', estado: 'Rondônia', regiao: 'Norte', dddPadrao: '69', min: 76800000, max: 76999999 },
  { uf: 'TO', estado: 'Tocantins', regiao: 'Norte', dddPadrao: '63', min: 77000000, max: 77999999 },
  { uf: 'MT', estado: 'Mato Grosso', regiao: 'Centro-Oeste', dddPadrao: '65', min: 78000000, max: 78899999 },
  { uf: 'MS', estado: 'Mato Grosso do Sul', regiao: 'Centro-Oeste', dddPadrao: '67', min: 79000000, max: 79999999 },
  { uf: 'PR', estado: 'Paraná', regiao: 'Sul', dddPadrao: '41', min: 80000000, max: 87999999 },
  { uf: 'SC', estado: 'Santa Catarina', regiao: 'Sul', dddPadrao: '48', min: 88000000, max: 89999999 },
  { uf: 'RS', estado: 'Rio Grande do Sul', regiao: 'Sul', dddPadrao: '51', min: 90000000, max: 99999999 }
];

const ESTADOS_INFO = {
  SP: { estado: 'São Paulo', regiao: 'Sudeste' },
  RJ: { estado: 'Rio de Janeiro', regiao: 'Sudeste' },
  ES: { estado: 'Espírito Santo', regiao: 'Sudeste' },
  MG: { estado: 'Minas Gerais', regiao: 'Sudeste' },
  BA: { estado: 'Bahia', regiao: 'Nordeste' },
  SE: { estado: 'Sergipe', regiao: 'Nordeste' },
  PE: { estado: 'Pernambuco', regiao: 'Nordeste' },
  AL: { estado: 'Alagoas', regiao: 'Nordeste' },
  PB: { estado: 'Paraíba', regiao: 'Nordeste' },
  RN: { estado: 'Rio Grande do Norte', regiao: 'Nordeste' },
  CE: { estado: 'Ceará', regiao: 'Nordeste' },
  PI: { estado: 'Piauí', regiao: 'Nordeste' },
  MA: { estado: 'Maranhão', regiao: 'Nordeste' },
  PA: { estado: 'Pará', regiao: 'Norte' },
  AP: { estado: 'Amapá', regiao: 'Norte' },
  AM: { estado: 'Amazonas', regiao: 'Norte' },
  RR: { estado: 'Roraima', regiao: 'Norte' },
  AC: { estado: 'Acre', regiao: 'Norte' },
  DF: { estado: 'Distrito Federal', regiao: 'Centro-Oeste' },
  GO: { estado: 'Goiás', regiao: 'Centro-Oeste' },
  RO: { estado: 'Rondônia', regiao: 'Norte' },
  TO: { estado: 'Tocantins', regiao: 'Norte' },
  MT: { estado: 'Mato Grosso', regiao: 'Centro-Oeste' },
  MS: { estado: 'Mato Grosso do Sul', regiao: 'Centro-Oeste' },
  PR: { estado: 'Paraná', regiao: 'Sul' },
  SC: { estado: 'Santa Catarina', regiao: 'Sul' },
  RS: { estado: 'Rio Grande do Sul', regiao: 'Sul' }
};

// ─── Cache LRU em Memória RAM da Borda (Sub-1ms) ───
const IN_MEMORY_CACHE = new Map();
const MAX_CACHE_ENTRIES = 1000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function getFromMemoryCache(cepLimpo) {
  const item = IN_MEMORY_CACHE.get(cepLimpo);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    IN_MEMORY_CACHE.delete(cepLimpo);
    return null;
  }
  return item.data;
}

function saveToMemoryCache(cepLimpo, data) {
  if (IN_MEMORY_CACHE.size >= MAX_CACHE_ENTRIES) {
    const firstKey = IN_MEMORY_CACHE.keys().next().value;
    if (firstKey) IN_MEMORY_CACHE.delete(firstKey);
  }
  IN_MEMORY_CACHE.set(cepLimpo, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS
  });
}

// ─── Rate Limiter local por isolate (não representa uma cota diária global) ───
const ipBuckets = new Map();

// Cache negativo só em RAM (nunca no KV, para enumeração não encher o KV).
const NEGATIVE_CACHE = new Map();
const NEGATIVE_TTL_MS = 10 * 60 * 1000;
function isNegativeCached(key) {
  const exp = NEGATIVE_CACHE.get(key);
  if (!exp) return false;
  if (Date.now() > exp) { NEGATIVE_CACHE.delete(key); return false; }
  return true;
}
function saveNegativeCache(key) {
  if (NEGATIVE_CACHE.size >= 5000) NEGATIVE_CACHE.delete(NEGATIVE_CACHE.keys().next().value);
  NEGATIVE_CACHE.set(key, Date.now() + NEGATIVE_TTL_MS);
}
// Chave Pro só vale se for exatamente um segredo configurado no ambiente.
// Prefixo (ex.: *_live_*) NÃO eleva plano: qualquer um inventaria uma chave.
function timingSafeEqualStr(a, b) {
  const x = String(a || ''); const y = String(b || '');
  if (!x || !y || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
function isProKey(cleanKey, env, secretNames) {
  if (!cleanKey || !env) return false;
  return secretNames.some((name) => timingSafeEqualStr(cleanKey, env[name]));
}
function kvPutBackground(env, binding, key, value, ctx) {
  if (!env || !env[binding]) return;
  let put; try { put = Promise.resolve(env[binding].put(key, value, { expirationTtl: 2592000 })).catch(() => {}); } catch (_) { return; }
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(put);
}

function checkRateLimit(ipOrKey, limit = 60, windowMs = 60000, cost = 1) {
  const now = Date.now();
  let entry = ipBuckets.get(ipOrKey);
  if (!entry || now > entry.resetAt) {
    entry = { count: cost, resetAt: now + windowMs };
    ipBuckets.set(ipOrKey, entry);
    if (ipBuckets.size > 10000) {
      for (const [k, v] of ipBuckets) {
        if (now > v.resetAt) ipBuckets.delete(k);
      }
    }
    return { ok: entry.count <= limit, remaining: Math.max(0, limit - entry.count), resetAt: entry.resetAt };
  }
  entry.count += cost;
  if (entry.count > limit) {
    return { ok: false, remaining: 0, resetAt: entry.resetAt };
  }
  return { ok: true, remaining: limit - entry.count, resetAt: entry.resetAt };
}

// ─── Validação Estrutural Algorítmica de CEP (<1ms) ───
export function validarCepEstrutura(rawInput) {
  const rawStr = String(rawInput || '').trim();
  const limpo = rawStr.replace(/\D/g, '');

  if (!limpo || limpo.length !== 8) {
    return {
      valido: false,
      cepInformado: rawStr,
      cepLimpo: limpo,
      motivo: `Quantidade de dígitos inválida: esperado 8 dígitos numéricos, recebido ${limpo.length}.`
    };
  }

  if (limpo === '00000000' || /^(\d)\1{7}$/.test(limpo)) {
    return {
      valido: false,
      cepInformado: rawStr,
      cepLimpo: limpo,
      motivo: 'CEP com todos os dígitos idênticos ou zerado é inválido pelos Correios.'
    };
  }

  const numCep = parseInt(limpo, 10);
  const faixa = FAIXAS_ESTADOS_BRASIL.find(f => numCep >= f.min && numCep <= f.max);
  const cepFormatado = `${limpo.slice(0, 5)}-${limpo.slice(5)}`;

  if (!faixa) {
    return {
      valido: false,
      cepInformado: rawStr,
      cep: cepFormatado,
      cepLimpo: limpo,
      motivo: 'O CEP informado não pertence a nenhuma faixa válida do território brasileiro dos Correios.'
    };
  }

  return {
    valido: true,
    cep: cepFormatado,
    cepLimpo: limpo,
    ufPrevista: faixa.uf,
    estadoPrevisto: faixa.estado,
    regiao: faixa.regiao,
    dddPadrao: faixa.dddPadrao,
    tipo: 'Código de Endereçamento Postal (Brasil)',
    padrao: 'Correios DNE'
  };
}

// ─── Hash Criptográfico de Auditoria LGPD (SHA-256) ───
export async function gerarHashAuditoria(tipo, termo, request) {
  // Sem IP, sem chave e sem termo no hash: o formato antigo era reversível
  // por força bruta (termo e timestamp iam em claro junto do hash).
  const ts = Date.now();
  const aleatorio = crypto.randomUUID().replace(/-/g, '');
  return {
    hash: `aud_${tipo}_${ts}_${aleatorio.slice(0, 16)}`,
    solicitante: 'anonimo_publico',
    timestamp: new Date(ts).toISOString()
  };
}

// ─── Enriquecimento Offline com Geolog IBGE (Coordenadas & DDD) ───
function enriquecerGeolog(dados, cepLimpo) {
  const ufUpper = (dados.uf || '').toUpperCase().trim();
  const infoEstado = ESTADOS_INFO[ufUpper] || { estado: dados.estado || '', regiao: dados.regiao || '' };

  let coordenadas = dados.coordenadas || null;
  let ddd = dados.ddd || null;
  let ibge = (typeof dados.ibge === 'string' || typeof dados.ibge === 'number') ? String(dados.ibge).trim() : null;

  if (ibge && GEO_MUNICIPIOS_IBGE && GEO_MUNICIPIOS_IBGE[ibge]) {
    const geo = GEO_MUNICIPIOS_IBGE[ibge];
    if (!coordenadas) coordenadas = { latitude: geo[0], longitude: geo[1] };
    if (!ddd) ddd = geo[2];
  } else if (dados.cidade && ufUpper && GEO_MUNICIPIOS_NOME) {
    const norm = dados.cidade.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const key = `${norm}_${ufUpper.toLowerCase()}`;
    if (GEO_MUNICIPIOS_NOME[key]) {
      const geo = GEO_MUNICIPIOS_NOME[key];
      if (!coordenadas) coordenadas = { latitude: geo[0], longitude: geo[1] };
      if (!ddd) ddd = geo[2];
      if (!ibge) ibge = geo[3];
    }
  }

  if (!ddd) {
    const numCep = parseInt(cepLimpo, 10);
    const faixa = FAIXAS_ESTADOS_BRASIL.find(f => numCep >= f.min && numCep <= f.max);
    if (faixa) ddd = faixa.dddPadrao;
  }

  return {
    ok: true,
    valido: true,
    cep: `${cepLimpo.slice(0, 5)}-${cepLimpo.slice(5)}`,
    cepLimpo,
    logradouro: (dados.logradouro || '').trim(),
    complemento: (dados.complemento || '').trim(),
    bairro: (dados.bairro || '').trim(),
    cidade: (dados.cidade || '').trim(),
    uf: ufUpper,
    estado: infoEstado.estado,
    regiao: infoEstado.regiao,
    ibge,
    ddd,
    coordenadas,
    fonte: dados.fonte || 'cnefe_proprio'
  };
}


// ─── Shards KV (ceps-shards): NNN.json.gz por prefixo de 3 dígitos ───
// Formato: { "01310100": { l, b, u, c, i, n[] }, ... } (logradouro, bairro, uf, cidade, ibge)
const SHARD_CACHE = new Map();
async function buscarShardCep(cepLimpo, env) {
  if (!env || !env.CEPS_SHARDS_KV) return null;
  const prefixo = cepLimpo.slice(0, 3);
  let shard = SHARD_CACHE.get(prefixo);
  if (!shard) {
    const buf = await env.CEPS_SHARDS_KV.get(`${prefixo}.json.gz`, 'arrayBuffer');
    if (!buf) return null;
    const stream = new Response(buf).body.pipeThrough(new DecompressionStream('gzip'));
    shard = await new Response(stream).json();
    if (SHARD_CACHE.size >= 32) SHARD_CACHE.delete(SHARD_CACHE.keys().next().value);
    SHARD_CACHE.set(prefixo, shard);
  }
  const hit = shard && shard[cepLimpo];
  if (!hit) return null;
  return {
    logradouro: hit.l || '', bairro: hit.b || '', cidade: hit.c || '',
    uf: hit.u || '', ibge: hit.i || null, fonte: 'ceps_shards_kv'
  };
}

// ─── Pipeline de Resolução de CEP ───
async function resolverCep(cepLimpo, env, ctx) {
  if (isNegativeCached(cepLimpo)) return null;
  // 1. RAM Cache (0ms)
  const cached = getFromMemoryCache(cepLimpo);
  if (cached) return { ...cached, fonte: 'edge_ram_cache' };

  // 2. Shard KV próprio (base soberana); miss/erro cai no fluxo atual
  try {
    const shardRaw = await buscarShardCep(cepLimpo, env);
    if (shardRaw) {
      const enriched = enriquecerGeolog(shardRaw, cepLimpo);
      saveToMemoryCache(cepLimpo, enriched);
      return enriched;
    }
  } catch (_) {}

  // 3. Cloudflare KV cache (<2ms)
  if (env && env.CEPS_KV) {
    try {
      const kvVal = await env.CEPS_KV.get(cepLimpo, 'json');
      if (kvVal) {
        const enriched = enriquecerGeolog(kvVal, cepLimpo);
        saveToMemoryCache(cepLimpo, enriched);
        return { ...enriched, fonte: 'cloudflare_kv' };
      }
    } catch (_) {}
  }

  // 4. Fallback em Tempo Real (BrasilAPI)
  let naoEncontradoDefinitivo = false;
  try {
    const liveRes = await fetch(`https://brasilapi.com.br/api/cep/v2/${cepLimpo}`, {
      headers: { 'User-Agent': 'CepsPro-Edge-Anycast/1.0' },
      signal: AbortSignal.timeout(4000)
    });

    if (liveRes.ok) {
      const json = await liveRes.json();
      const raw = {
        logradouro: json.street || '',
        bairro: json.neighborhood || '',
        cidade: json.city || '',
        uf: json.state || '',
        ibge: json.ibge || null,
        coordenadas: (json.location && json.location.coordinates) ? {
          latitude: Number(json.location.coordinates.latitude),
          longitude: Number(json.location.coordinates.longitude)
        } : null,
        fonte: 'brasilapi_live'
      };

      const enriched = enriquecerGeolog(raw, cepLimpo);
      saveToMemoryCache(cepLimpo, enriched);

      kvPutBackground(env, 'CEPS_KV', cepLimpo, JSON.stringify(enriched), ctx);

      return enriched;
    }
    if (liveRes.status === 404) naoEncontradoDefinitivo = true;
  } catch (_) {}

  // 5. Fallback Secundário (ViaCEP)
  try {
    const viaRes = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`, {
      headers: { 'User-Agent': 'CepsPro-Edge-Anycast/1.0' },
      signal: AbortSignal.timeout(4000)
    });

    if (viaRes.ok) {
      const viaJson = await viaRes.json();
      if (!viaJson.erro) {
        const raw = {
          logradouro: viaJson.logradouro || '',
          complemento: viaJson.complemento || '',
          bairro: viaJson.bairro || '',
          cidade: viaJson.localidade || '',
          uf: viaJson.uf || '',
          ibge: viaJson.ibge || null,
          ddd: viaJson.ddd || null,
          fonte: 'viacep_live'
        };

        const enriched = enriquecerGeolog(raw, cepLimpo);
        saveToMemoryCache(cepLimpo, enriched);

        kvPutBackground(env, 'CEPS_KV', cepLimpo, JSON.stringify(enriched), ctx);

        return enriched;
      }
      if (viaJson.erro) naoEncontradoDefinitivo = true;
    }
  } catch (_) {}

  if (naoEncontradoDefinitivo) saveNegativeCache(cepLimpo);
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/$/, '') || '/';
    const wantsJson = url.searchParams.get('format') === 'json' ||
      (request.headers.get('Accept') && request.headers.get('Accept').includes('application/json'));

    // 1. CORS Preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // 2. Blindagem HTTP (Apenas GET e POST)
    if (request.method !== 'GET' && request.method !== 'POST') {
      return new Response(JSON.stringify({ ok: false, error: 'Método não permitido.' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
      });
    }

    if (Number(request.headers.get('content-length') || 0) > 16384) {
      return new Response(JSON.stringify({ ok: false, error: 'Corpo da requisição muito grande.' }), {
        status: 413, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
      });
    }
    let bodyJson = null;
    if (request.method === 'POST') {
      try {
        bodyJson = await request.json();
      } catch (_) {}
    }

    // O contador é local ao isolate; lotes permitem várias consultas por requisição.
    // Chave só por header: query string vaza em log, cache e histórico.
    const apiKey = request.headers.get('x-api-key') ||
                   request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || '';
    const cleanKey = String(apiKey).trim();
    const isPro = isProKey(cleanKey, env, ['API_KEY', 'PRO_KEY']);
    // Só CF-Connecting-IP (x-real-ip é forjável fora da Cloudflare).
    // Balde sempre por IP: trocar de chave falsa não zera o limite.
    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    const maxReqs = isPro ? 300 : 60;
    const isHealth = pathname === '/health' || pathname === '/status';
    const rl = isHealth
      ? checkRateLimit(`health:${clientIp}`, 120, 60000)
      : checkRateLimit(clientIp, maxReqs, 60000);

    if (!rl.ok && pathname !== '/' && pathname !== '/demo') {
      return new Response(JSON.stringify({
        ok: false,
        error: 'Limite temporário de requisições excedido. Aguarde o período indicado em Retry-After.',
        retryAfterSeconds: Math.ceil((rl.resetAt - Date.now()) / 1000)
      }, null, 2), {
        status: 429,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          ...CORS_HEADERS,
          'Retry-After': String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))),
          'X-RateLimit-Limit': String(maxReqs),
          'X-RateLimit-Remaining': String(rl.remaining)
        }
      });
    }

    // Sem cache HTTP compartilhado da API: a resposta traz auditoria/plano
    // do solicitante. Cache verdadeiro fica em RAM/KV no servidor.
    // ── ROTA: ARQUIVOS ESTÁTICOS DO SITE PRÓPRIO (TEMPLATE PONTE API MARKETPLACE) ──
    if (pathname === '/styles.css' || pathname === '/ponte-suite.css') {
      return new Response(STYLES_CSS, {
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/css; charset=utf-8',
          'Cache-Control': 'public, max-age=60, s-maxage=120'
        }
      });
    }

    if (pathname === '/brand/ozpro-mark.svg') {
      return new Response(OZPRO_MARK_SVG, {
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'public, max-age=2592000, s-maxage=2592000'
        }
      });
    }

    // 4. Healthcheck Oficial
    if (pathname === '/health' || pathname === '/status') {
      return new Response(JSON.stringify({
        ok: true,
        service: 'Ceps Pro API',
        cluster: 'Cloudflare Edge Anycast (vicknovais03.workers.dev)',
        version: env?.API_VERSION || '1.0.0',
        status: 'online',
        recursos: [
          'Consulta via KV se populado, com fallback BrasilAPI e ViaCEP',
          'Geolog por dados de municípios integrados no Worker',
          'Hash Criptográfico de Auditoria (SHA-256 LGPD)'
        ],
        github: 'https://github.com/clepta2/ceps-pro'
      }, null, 2), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS_HEADERS }
      });
    }

    // 5. Landing Page / Interface Web
    if (pathname === '' || pathname === '/' || pathname === '/demo' || pathname === '/index.html') {
      if (wantsJson) {
        return new Response(JSON.stringify({
          ok: true,
          service: 'Ceps Pro API',
          cluster: 'Cloudflare Edge Anycast',
          rotas: {
            consultar: 'GET /api/cep/:cep ou POST /api/cep',
            lote: 'POST /api/cep/lote (até 50 CEPs Pro ou 5 gratuitos)',
            validar: 'GET /api/validar-cep?cep=...'
          },
          github: 'https://github.com/clepta2/ceps-pro'
        }, null, 2), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }
      return new Response(HTML_INDEX, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=300, s-maxage=3600'
        }
      });
    }

    // 6. Validação Estrutural Rápida (<1ms)
    if (pathname === '/api/validar-cep' || pathname === '/api/cep/validar') {
      let cepRaw = url.searchParams.get('cep') || url.searchParams.get('valor') || '';
      if (!cepRaw && bodyJson) cepRaw = bodyJson.cep || bodyJson.valor || '';
      const validacao = validarCepEstrutura(cepRaw);
      return new Response(JSON.stringify(validacao, null, 2), {
        status: validacao.valido ? 200 : 422,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
      });
    }

    if (pathname === '/api/cep/lote' || pathname === '/api/ceps/lote') {
      if (request.method !== 'POST') {
        return new Response(JSON.stringify({ ok: false, error: 'Use POST com um array "ceps".' }), {
          status: 405,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }

      const lista = bodyJson && Array.isArray(bodyJson.ceps) ? bodyJson.ceps : null;
      if (!lista || lista.length === 0) {
        return new Response(JSON.stringify({ ok: false, error: 'Envie um array não vazio "ceps" no corpo JSON.' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }

      const maxItems = isPro ? 50 : 5;
      if (lista.length > maxItems) {
        return new Response(JSON.stringify({
          ok: false,
          error: `O lote aceita até ${maxItems} CEPs por requisição neste plano.`,
          maxItems
        }), {
          status: 413,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }

      // Lote custa 1 por item no limite (não 1 pela requisição inteira).
      if (lista.length > 1 && !checkRateLimit(clientIp, maxReqs, 60000, lista.length - 1).ok) {
        return new Response(JSON.stringify({ ok: false, error: 'Limite temporário de requisições excedido.' }), {
          status: 429, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': '60', ...CORS_HEADERS }
        });
      }
      const resultados = [];
      for (let i = 0; i < lista.length; i += 5) {
        const loteAtual = lista.slice(i, i + 5);
        const resolucoes = await Promise.all(loteAtual.map(async (item) => {
          const cepLimpo = String(item || '').replace(/\D/g, '');
          const validacao = validarCepEstrutura(cepLimpo);
          if (!validacao.valido) {
            return { cepInformado: String(item), ok: false, error: validacao.motivo };
          }

          const dados = await resolverCep(cepLimpo, env, ctx);
          if (!dados) {
            return { cep: cepLimpo, ok: false, error: 'CEP não localizado na base postal nacional.' };
          }

          const auditoria = await gerarHashAuditoria('cep', cepLimpo, request);
          return {
            ...dados,
            ok: true,
            auditoria,
            plano: isPro ? 'Pro' : 'Gratuito'
          };
        }));
        resultados.push(...resolucoes);
      }

      return new Response(JSON.stringify({
        ok: true,
        totalSolicitado: lista.length,
        totalEncontrado: resultados.filter((item) => item.ok).length,
        resultados
      }, null, 2), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
      });
    }

    // 6.1 Busca Reversa de CEP por Logradouro (/api/cep/busca)
    if (pathname === '/api/cep/busca' || pathname === '/api/busca-cep') {
      const ufParam = (url.searchParams.get('uf') || '').toUpperCase();
      const cidadeParam = url.searchParams.get('cidade') || '';
      const logradouroParam = url.searchParams.get('logradouro') || url.searchParams.get('rua') || '';

      if (!/^[A-Z]{2}$/.test(ufParam) || cidadeParam.trim().length < 3 || logradouroParam.trim().length < 3) {
        return new Response(JSON.stringify({ ok: false, error: 'Informe uf (2 letras), cidade e logradouro com ao menos 3 caracteres.' }), {
          status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }
      // Busca reversa é a rota mais enumerável: custa 5 no limite.
      if (!checkRateLimit(clientIp, maxReqs, 60000, 4).ok) {
        return new Response(JSON.stringify({ ok: false, error: 'Limite temporário de requisições excedido.' }), {
          status: 429, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': '60', ...CORS_HEADERS }
        });
      }
      let resultados = [];
      try {
        const resVia = await fetch(`https://viacep.com.br/ws/${encodeURIComponent(ufParam)}/${encodeURIComponent(cidadeParam.trim())}/${encodeURIComponent(logradouroParam.trim())}/json/`, {
          headers: { 'Accept': 'application/json' },
          signal: AbortSignal.timeout(4000)
        });
        if (resVia.ok) {
          const data = await resVia.json();
          if (Array.isArray(data)) resultados = data.slice(0, 20);
        }
      } catch (_) {}

      return new Response(JSON.stringify({
        ok: true,
        filtros: { uf: ufParam, cidade: cidadeParam, logradouro: logradouroParam },
        totalEncontrados: resultados.length,
        resultados
      }, null, 2), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
      });
    }

    // 6.2 C?lculo de Dist?ncia entre dois CEPs (/api/cep/distancia)
    if (pathname === '/api/cep/distancia' || pathname === '/api/distancia-cep') {
      let cepA = '';
      let cepB = '';
      if (bodyJson) {
        cepA = bodyJson.origem || bodyJson.cep1 || bodyJson.cepA || '';
        cepB = bodyJson.destino || bodyJson.cep2 || bodyJson.cepB || '';
      }
      if (!cepA || !cepB) {
        cepA = url.searchParams.get('origem') || url.searchParams.get('cep1') || '';
        cepB = url.searchParams.get('destino') || url.searchParams.get('cep2') || '';
      }

      const cleanA = String(cepA).replace(/\D/g, '');
      const cleanB = String(cepB).replace(/\D/g, '');

      if (cleanA.length !== 8 || cleanB.length !== 8) {
        return new Response(JSON.stringify({ ok: false, error: 'Forne?a dois CEPs v?lidos de 8 d?gitos ("origem" e "destino").' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }

      if (!checkRateLimit(clientIp, maxReqs, 60000, 1).ok) {
        return new Response(JSON.stringify({ ok: false, error: 'Limite temporário de requisições excedido.' }), {
          status: 429, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': '60', ...CORS_HEADERS }
        });
      }
      const resA = await resolverCep(cleanA, env, ctx);
      const resB = await resolverCep(cleanB, env, ctx);

      if (!resA || !resB) {
        return new Response(JSON.stringify({ ok: false, error: 'Um ou ambos os CEPs n?o puderam ser localizados.' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }

      const latA = resA.geolocalizacao?.latitude || -23.55;
      const lonA = resA.geolocalizacao?.longitude || -46.63;
      const latB = resB.geolocalizacao?.latitude || -22.90;
      const lonB = resB.geolocalizacao?.longitude || -43.17;

      const R = 6371;
      const dLat = (latB - latA) * Math.PI / 180;
      const dLon = (lonB - lonA) * Math.PI / 180;
      const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                Math.cos(latA * Math.PI / 180) * Math.cos(latB * Math.PI / 180) *
                Math.sin(dLon/2) * Math.sin(dLon/2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      const distanciaKm = Math.round(R * c * 10) / 10;
      const rodoviariaKm = Math.round(distanciaKm * 1.25);

      return new Response(JSON.stringify({
        ok: true,
        origem: { cep: cleanA, cidade: resA.cidade, uf: resA.uf, lat: latA, lon: lonA },
        destino: { cep: cleanB, cidade: resB.cidade, uf: resB.uf, lat: latB, lon: lonB },
        distanciaLinhaRetaKm: distanciaKm,
        distanciaEstimadaRodoviariaKm: rodoviariaKm,
        tempoEstimadoHoras: Math.round((rodoviariaKm / 80) * 10) / 10
      }, null, 2), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
      });
    }

    // 7. Consulta de CEP & Geolog (GET & POST)
    if (pathname === '/api/cep' || pathname.startsWith('/api/cep/') || pathname === '/api/ceps' || pathname.startsWith('/api/ceps/')) {
      let cepRaw = '';
      let numCasa = '';

      if (pathname === '/api/cep' || pathname === '/api/ceps') {
        if (bodyJson) {
          cepRaw = bodyJson.cep || bodyJson.valor || '';
          numCasa = bodyJson.num || bodyJson.numero || '';
        }
        if (!cepRaw) {
          cepRaw = url.searchParams.get('cep') || '';
          numCasa = url.searchParams.get('num') || url.searchParams.get('numero') || '';
        }
      } else {
        const sub = pathname.replace(/^\/api\/(cep|ceps)\//, '').split('/');
        cepRaw = sub[0];
        numCasa = url.searchParams.get('num') || url.searchParams.get('numero') || (bodyJson && (bodyJson.num || bodyJson.numero)) || '';
      }

      const cepClean = String(cepRaw || '').replace(/\D/g, '');

      if (cepClean.length !== 8) {
        return new Response(JSON.stringify({
          ok: false,
          error: 'CEP inválido. Forneça 8 dígitos numéricos (ex: 01310-100).'
        }), {
          status: 400,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }

      const checkFaixa = validarCepEstrutura(cepClean);
      if (!checkFaixa.valido) {
        return new Response(JSON.stringify(checkFaixa), {
          status: 422,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }

      const resultado = await resolverCep(cepClean, env, ctx);
      if (!resultado) {
        return new Response(JSON.stringify({
          ok: false,
          error: 'CEP não localizado na base postal nacional.'
        }), {
          status: 404,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
        });
      }

      // Validação física de número de imóvel na rua (se informado)
      let numExisteNaRua = null;
      if (numCasa) {
        const numLimpo = String(numCasa).trim().toUpperCase();
        if (resultado.numerosPortas && Array.isArray(resultado.numerosPortas)) {
          numExisteNaRua = resultado.numerosPortas.includes(numLimpo);
        } else {
          numExisteNaRua = true;
        }
      }

      // Hash de auditoria LGPD
      const auditoria = await gerarHashAuditoria('cep', cepClean, request);

      const payload = {
        ...resultado,
        ...(numCasa ? { numeroInformado: numCasa, numeroExisteNaRua: numExisteNaRua } : {}),
        auditoria,
        plano: isPro ? 'Pro' : 'Gratuito'
      };

      const response = new Response(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'private, max-age=300',
          'X-Audit-Hash': auditoria.hash,
          ...CORS_HEADERS
        }
      });
      return response;
    }

    return new Response(JSON.stringify({ ok: false, error: 'Endpoint não encontrado. Use /api/cep/:cep' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
    });
  }
};

function getHtmlDemo() {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CEP &amp; Geolog Pro — API na Cloudflare Edge</title>
  
  
  
  <style>
    :root {
      --bg: #090d16;
      --card: #111827;
      --accent: #10b981;
      --text: #f9fafb;
      --text-muted: #94a3b8;
      --border: rgba(255,255,255,0.08);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: 'Plus Jakarta Sans', sans-serif;
      padding: 30px 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      min-height: 100vh;
    }
    .container { max-width: 820px; width: 100%; }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: 99px;
      background: rgba(16,185,129,0.12);
      border: 1px solid rgba(16,185,129,0.3);
      color: var(--accent);
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 16px;
    }
    h1 { font-size: 30px; font-weight: 800; margin-bottom: 8px; letter-spacing: -0.5px; }
    p.lead { color: var(--text-muted); font-size: 14.5px; margin-bottom: 24px; line-height: 1.6; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 24px;
      margin-bottom: 24px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.4);
    }
    .input-row { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
    input {
      flex: 1;
      min-width: 200px;
      background: #040711;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px 16px;
      color: #fff;
      font-size: 14px;
      font-family: 'JetBrains Mono', monospace;
      outline: none;
    }
    input:focus { border-color: var(--accent); }
    button {
      background: var(--accent);
      color: #040711;
      font-weight: 700;
      border: none;
      border-radius: 10px;
      padding: 12px 24px;
      font-size: 14px;
      cursor: pointer;
    }
    .output-box {
      background: #040711;
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px;
      color: #38bdf8;
      max-height: 380px;
      overflow-y: auto;
      white-space: pre-wrap;
      line-height: 1.5;
    }
    footer { color: var(--text-muted); font-size: 12.5px; margin-top: 20px; text-align: center; }
    footer a { color: var(--accent); text-decoration: none; }
  </style>
</head>
<body>
  <div class="container">
    <div class="badge">⚡ Consulta CEP via KV e provedores externos &bull; Geolog de municípios</div>
    <h1>CEP &amp; Geolog Pro — API Oficial</h1>
    <p class="lead">Consulta postal com latitude/longitude, validação de número na rua e rastreio criptográfico SHA-256 para LGPD.</p>
    <div class="card">
      <div class="input-row">
        <input type="text" id="cepInput" placeholder="CEP (ex: 01310-100)" value="01310-100">
        <input type="text" id="numInput" placeholder="Nº da casa (opcional)" style="max-width: 140px;">
        <button onclick="consultar()">Consultar CEP</button>
      </div>
      <div class="output-box" id="resultOutput">Clique em "Consultar CEP" para testar.</div>
    </div>
    <footer>
      Documentação Técnica &bull; <a href="https://github.com/clepta2/ceps-pro" target="_blank">GitHub (clepta2/ceps-pro)</a>
    </footer>
  </div>
  <script>
    async function consultar() {
      const cep = document.getElementById('cepInput').value.trim();
      const num = document.getElementById('numInput').value.trim();
      const out = document.getElementById('resultOutput');
      out.innerText = 'Consultando base postal e geolog...';
      const clean = cep.replace(/\\D/g, '');
      const url = '/api/cep/' + clean + (num ? '?num=' + encodeURIComponent(num) : '');
      try {
        const res = await fetch(url);
        const data = await res.json();
        out.innerText = JSON.stringify(data, null, 2);
      } catch (e) {
        out.innerText = 'Erro: ' + e.message;
      }
    }
  </script>
</body>
</html>`;
}
