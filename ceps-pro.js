/**
 * ceps-pro.js — SDK cliente da API Ceps Pro (consulta de CEP).
 *
 * Sem chave obrigatória: o uso público é limitado por IP no servidor
 * (60 req/min; lote de até 5 CEPs por requisição sem chave).
 * O endpoint pode ser trocado via `options.endpoint` (ex.: Worker próprio).
 *
 * Uso:
 *   import { CepsPro } from './ceps-pro.js';
 *   const ceps = new CepsPro();
 *   const endereco = await ceps.consultarCep('01310-100');
 *   // { cep, cepLimpo, logradouro, bairro, cidade, uf, ibge, fonte, ... }
 *
 * Erros HTTP viram `CepsProError` com `.status` (400 CEP malformado,
 * 404 não localizado, 413 lote acima do teto, 422 faixa inválida,
 * 429 limite por IP — veja `.retryAfterSeconds` quando presente).
 */

export const DEFAULT_ENDPOINT = 'https://ceps-pro-api.vicknovais03.workers.dev';

/** Teto do lote sem chave, declarado pelo servidor (acima disso: HTTP 413). */
export const MAX_LOTE_SEM_CHAVE = 5;

export class CepsProError extends Error {
  constructor(message, { status = 0, body = null, retryAfterSeconds = null } = {}) {
    super(message);
    this.name = 'CepsProError';
    this.status = status;
    this.body = body;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Remove máscara e exige 8 dígitos; lança CepsProError 400 sem chamar a rede. */
export function normalizarCep(cep) {
  const digitos = String(cep ?? '').replace(/\D/g, '');
  if (digitos.length !== 8) {
    throw new CepsProError('CEP inválido. Forneça 8 dígitos numéricos (ex: 01310-100).', {
      status: 400,
    });
  }
  return digitos;
}

export class CepsPro {
  /**
   * @param {object} [options]
   * @param {string} [options.endpoint] Base da API (default: host público).
   * @param {number} [options.timeoutMs] Timeout por requisição (default 10000; 0 desliga).
   * @param {Function} [options.fetch] fetch alternativo (testes/ambientes sem fetch global).
   */
  constructor(options = {}) {
    const endpoint = String(options.endpoint || DEFAULT_ENDPOINT).replace(/\/+$/, '');
    let url;
    try {
      url = new URL(endpoint);
    } catch {
      throw new TypeError(`options.endpoint inválido: ${endpoint}`);
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      throw new TypeError(`options.endpoint deve ser http(s): ${endpoint}`);
    }
    this.endpoint = endpoint;
    this.timeoutMs = options.timeoutMs ?? 10000;
    this._fetch = options.fetch || globalThis.fetch;
    if (typeof this._fetch !== 'function') {
      throw new TypeError('fetch não disponível neste ambiente; passe options.fetch.');
    }
  }

  async _request(path, { method = 'GET', body, allowStatus = [] } = {}) {
    const controller = this.timeoutMs > 0 && typeof AbortController !== 'undefined'
      ? new AbortController()
      : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), this.timeoutMs)
      : null;
    let response;
    try {
      response = await this._fetch(`${this.endpoint}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        ...(controller ? { signal: controller.signal } : {}),
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new CepsProError(`Tempo esgotado após ${this.timeoutMs} ms.`, { status: 0 });
      }
      throw new CepsProError(`Falha de rede ao chamar a API: ${err?.message || err}`, {
        status: 0,
      });
    } finally {
      if (timer) clearTimeout(timer);
    }

    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    if (!response.ok && !allowStatus.includes(response.status)) {
      const retryAfter = Number(response.headers?.get?.('Retry-After'));
      throw new CepsProError(data?.error || `HTTP ${response.status}`, {
        status: response.status,
        body: data ?? text,
        retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter
          : (data?.retryAfterSeconds ?? null),
      });
    }
    return data;
  }

  /** GET /health — estado do serviço. */
  health() {
    return this._request('/health');
  }

  /**
   * GET /api/cep/:cep — endereço completo do CEP.
   * @param {string} cep Com ou sem máscara ('01310-100' ou '01310100').
   * @param {object} [options]
   * @param {string|number} [options.numero] Número do imóvel (validação na rua).
   */
  consultarCep(cep, options = {}) {
    const digitos = normalizarCep(cep);
    const query = options.numero != null && options.numero !== ''
      ? `?num=${encodeURIComponent(options.numero)}`
      : '';
    return this._request(`/api/cep/${digitos}${query}`);
  }

  /**
   * POST /api/cep/lote — até 5 CEPs por requisição sem chave (teto do servidor).
   * Cada item volta com seu próprio `ok`/erro em `resultados`.
   * @param {string[]} ceps
   */
  consultarLote(ceps) {
    if (!Array.isArray(ceps) || ceps.length === 0) {
      throw new CepsProError('Envie um array não vazio de CEPs.', { status: 400 });
    }
    if (ceps.length > MAX_LOTE_SEM_CHAVE) {
      throw new CepsProError(
        `O lote sem chave aceita até ${MAX_LOTE_SEM_CHAVE} CEPs por requisição.`,
        { status: 413 },
      );
    }
    // Normaliza a máscara, mas deixa item malformado para o servidor
    // reportar por item em `resultados`, como o contrato da rota faz.
    const lista = ceps.map((cep) => String(cep ?? '').replace(/\D/g, ''));
    return this._request('/api/cep/lote', { method: 'POST', body: { ceps: lista } });
  }

  /**
   * GET /api/validar-cep?cep= — validação estrutural (faixa/UF/DDD previstos).
   * CEP fora de faixa retorna o corpo com `valido: false` (HTTP 422 do
   * servidor), sem lançar; malformado (≠8 dígitos) lança 400 local.
   */
  validarCep(cep) {
    const digitos = normalizarCep(cep);
    return this._request(`/api/validar-cep?cep=${digitos}`, { allowStatus: [422] });
  }

  /** GET /api/cep/busca — busca reversa por UF + cidade + logradouro. */
  buscarCep({ uf, cidade, logradouro } = {}) {
    if (!uf || !cidade || !logradouro) {
      throw new CepsProError('Informe uf, cidade e logradouro.', { status: 400 });
    }
    const query = new URLSearchParams({
      uf: String(uf).toUpperCase(),
      cidade: String(cidade),
      logradouro: String(logradouro),
    });
    return this._request(`/api/cep/busca?${query}`);
  }

  /** GET /api/cep/distancia — distância estimada entre dois CEPs. */
  calcularDistancia(origem, destino) {
    const a = normalizarCep(origem);
    const b = normalizarCep(destino);
    return this._request(`/api/cep/distancia?origem=${a}&destino=${b}`);
  }
}

export default CepsPro;
