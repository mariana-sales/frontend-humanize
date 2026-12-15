// Cliente da API: TODA chamada ao back passa por aqui.
// Ele cuida de: endereço base, JSON, token do painel, tempo limite e erros num formato único.
//
// Uso:
//   import { requisitar, ErroApi } from './cliente.js';
//   const produtos = await requisitar('/catalogo/produtos', { parametros: { busca: 'caixa' } });
//
// Em caso de erro, lança um ErroApi com: status, codigo, mensagem (em português) e campos.

import { API_URL, PAGINAS, TEMPO_LIMITE_MS } from '../config.js';
import { obterToken, apagarSessao, loginComVolta } from '../utils/sessao.js';

/** Erro padronizado de qualquer chamada à API. */
export class ErroApi extends Error {
  /**
   * @param {object} dados
   * @param {number} dados.status   status HTTP (0 = não chegou ao servidor)
   * @param {string} dados.codigo   código do erro (ex.: LIMITE_CHAT, VALIDACAO, SEM_CONEXAO)
   * @param {string} dados.mensagem texto para mostrar ao usuário (sempre com textContent)
   * @param {Array<{campo: string, tipo: string, detalhe: string}>} [dados.campos]
   *        só em erro de validação (422): quais campos o back recusou
   */
  constructor({ status, codigo, mensagem, campos = [] }) {
    super(mensagem);
    this.name = 'ErroApi';
    this.status = status;
    this.codigo = codigo;
    this.mensagem = mensagem;
    this.campos = campos;
  }
}

// Mensagens usadas quando o back não manda uma mensagem própria.
const MENSAGENS_PADRAO = {
  0: 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.',
  400: 'Não foi possível concluir. Confira os dados e tente de novo.',
  401: 'Sua sessão terminou. Entre de novo.',
  403: 'Você não tem permissão para fazer isso.',
  404: 'Não encontramos o que você procurou.',
  422: 'Confira os dados informados.',
  429: 'Muitas tentativas seguidas. Aguarde um pouco e tente de novo.',
  500: 'Algo deu errado no servidor. Tente de novo em instantes.',
  502: 'O serviço está com instabilidade. Tente de novo em instantes.',
  503: 'Serviço indisponível no momento. Tente de novo mais tarde.',
};

function mensagemPadrao(status) {
  if (MENSAGENS_PADRAO[status]) return MENSAGENS_PADRAO[status];
  if (status >= 500) return MENSAGENS_PADRAO[500];
  return MENSAGENS_PADRAO[400];
}

/**
 * Monta o endereço completo com os parâmetros de busca (?a=1&b=2).
 * Listas viram o mesmo parâmetro repetido: { ids: [1, 2] } → ?ids=1&ids=2
 */
function montarUrl(caminho, parametros) {
  const url = new URL(API_URL + caminho);
  if (parametros) {
    for (const [nome, valor] of Object.entries(parametros)) {
      if (valor === null || valor === undefined || valor === '') continue;
      const valores = Array.isArray(valor) ? valor : [valor];
      for (const item of valores) url.searchParams.append(nome, String(item));
    }
  }
  return url;
}

/** Lê o corpo da resposta como JSON. Corpo vazio ou que não é JSON → null. */
async function lerCorpo(resposta) {
  if (resposta.status === 204) return null;
  const texto = await resposta.text();
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/**
 * Converte a resposta de erro do back num ErroApi.
 * O back usa dois formatos:
 *   - padrão do projeto: { "erro": { "codigo": "...", "mensagem": "..." } }
 *   - validação (422) do FastAPI: { "detail": [ { "loc": [...], "msg": "...", "type": "..." } ] }
 */
function converterErro(status, corpo) {
  if (corpo && corpo.erro) {
    return new ErroApi({
      status,
      codigo: corpo.erro.codigo || 'ERRO',
      mensagem: corpo.erro.mensagem || mensagemPadrao(status),
    });
  }

  if (corpo && Array.isArray(corpo.detail)) {
    // As mensagens do FastAPI vêm em inglês: guardamos em "detalhe" só para conferência.
    // A tela mostra a sua própria mensagem em português para cada campo.
    const campos = corpo.detail.map((item) => ({
      campo: Array.isArray(item.loc)
        ? item.loc.filter((parte) => !['body', 'query', 'path'].includes(parte)).join('.')
        : '',
      tipo: item.type || '',
      detalhe: item.msg || '',
    }));
    return new ErroApi({ status, codigo: 'VALIDACAO', mensagem: mensagemPadrao(422), campos });
  }

  return new ErroApi({ status, codigo: 'ERRO_HTTP', mensagem: mensagemPadrao(status) });
}

/** Leva para o login do painel (sem repetir se já estiver lá). */
function irParaLogin() {
  const atual = window.location.href.split(/[?#]/)[0];
  if (atual !== PAGINAS.painelLogin) {
    // O login volta para esta página depois (P6 da revisão, 15/12/2026).
    window.location.assign(loginComVolta());
  }
}

/**
 * Faz uma chamada à API.
 *
 * @param {string} caminho   rota da API, ex.: '/catalogo/produtos' (use ROTAS_API do config.js)
 * @param {object} [opcoes]
 * @param {'GET'|'POST'|'PUT'|'PATCH'|'DELETE'} [opcoes.metodo='GET']
 * @param {unknown} [opcoes.corpo]        dados enviados como JSON
 * @param {Record<string, unknown>} [opcoes.parametros] parâmetros de busca na URL
 * @param {boolean} [opcoes.autenticado=false] envia o token do painel (rotas com JWT)
 * @param {number} [opcoes.tempoLimite]   em milissegundos
 * @returns {Promise<any>} os dados da resposta (já convertidos de JSON)
 * @throws {ErroApi}
 */
export async function requisitar(caminho, opcoes = {}) {
  const {
    metodo = 'GET',
    corpo,
    parametros,
    autenticado = false,
    tempoLimite = TEMPO_LIMITE_MS,
  } = opcoes;

  const cabecalhos = { Accept: 'application/json' };
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';

  if (autenticado) {
    const token = obterToken();
    if (!token) {
      irParaLogin();
      throw new ErroApi({ status: 401, codigo: 'TOKEN_AUSENTE', mensagem: mensagemPadrao(401) });
    }
    cabecalhos.Authorization = `Bearer ${token}`;
  }

  // Se o servidor demorar demais, cancela a chamada.
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), tempoLimite);

  let resposta;
  let dados;
  try {
    resposta = await fetch(montarUrl(caminho, parametros), {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: controle.signal,
    });
    dados = await lerCorpo(resposta);
  } catch (erro) {
    const esgotou = erro && erro.name === 'AbortError';
    throw new ErroApi({
      status: 0,
      codigo: esgotou ? 'TEMPO_ESGOTADO' : 'SEM_CONEXAO',
      mensagem: esgotou
        ? 'O servidor demorou para responder. Tente de novo.'
        : mensagemPadrao(0),
    });
  } finally {
    clearTimeout(relogio);
  }

  if (resposta.ok) return dados;

  // 401 numa rota do painel = token vencido ou inválido: limpa a sessão e volta ao login.
  // (O login em si não é "autenticado", então o erro de senha errada não cai aqui.)
  if (resposta.status === 401 && autenticado) {
    apagarSessao();
    irParaLogin();
  }

  throw converterErro(resposta.status, dados);
}
