// Cliente da API: TODA chamada ao back passa por aqui.
// Ele cuida de: endereço base, JSON, token do painel, tempo limite e erros num formato único.
//
// Uso:
//   import { requisitar, ErroApi } from './cliente.js';
//   const produtos = await requisitar('/catalogo/produtos', { parametros: { busca: 'caixa' } });
//
// Em caso de erro, lança um ErroApi com: status, codigo, mensagem (em português) e campos.

import { API_URL, EM_DESENVOLVIMENTO, PAGINAS, TEMPO_LIMITE_MS } from '../config.js';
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
  409: 'Os dados mudaram enquanto você usava a página. Atualize e tente de novo.',
  410: 'Esta função não está mais disponível. Atualize a página e tente de novo.',
  413: 'O conteúdo enviado é grande demais. Reduza o texto e tente de novo.',
  422: 'Confira os dados informados.',
  429: 'Muitas tentativas seguidas. Aguarde um pouco e tente de novo.',
  500: 'Algo deu errado no servidor. Tente de novo em instantes.',
  502: 'O serviço está com instabilidade. Tente de novo em instantes.',
  503: 'Serviço indisponível no momento. Tente de novo mais tarde.',
};

// Códigos cuja mensagem do back é técnica demais para quem usa o site.
const MENSAGENS_POR_CODIGO = {
  SESSAO_INVALIDA: 'A conversa foi encerrada porque passou do tempo.',
  ETAPA_INVALIDA: 'A conversa já passou desta etapa. Tente enviar para a equipe.',
  CHAT_OCUPADO: 'A resposta anterior ainda está sendo preparada. Aguarde um pouco e tente de novo.',
  PROCESSAMENTO_EXPIRADO: 'A resposta demorou demais. Envie a mensagem de novo.',
  IA_INDISPONIVEL: 'O Humanize está indisponível no momento. Tente de novo em instantes.',
  CONSENTIMENTO_OBRIGATORIO: 'Para enviar, é preciso aceitar o uso do seu nome e telefone no atendimento.',
  CONTATO_NECESSARIO: 'Informe nome e telefone antes de enviar.',
  CONTATO_DIVERGENTE: 'O contato mudou durante o envio. Confira seus dados e tente de novo.',
  IDEMPOTENCIA_INVALIDA: 'Não foi possível confirmar o envio. Tente de novo.',
  IDEMPOTENCIA_CONFLITO: 'Não foi possível confirmar o envio. Tente de novo.',
  RESPONSAVEL_INVALIDO: 'Este usuário não pode assumir o atendimento.',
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
 * Formatos aceitos:
 *   - padrão do projeto: { "erro": { "codigo": "...", "mensagem": "..." } }
 *   - validação (422) do projeto: o mesmo, com codigo VALIDACAO_INVALIDA. A lista "campos": ["telefone"]
 *     diz quais foram recusados; vazia, a tela mostra só a mensagem geral;
 *   - validação (422) do FastAPI: { "detail": [ { "loc": [...], "msg": "...", "type": "..." } ] }
 * Erro interno (5xx) e códigos técnicos: vale a mensagem do front, não a do back ("Erro interno.").
 */
function converterErro(status, corpo) {
  if (corpo && corpo.erro) {
    const codigo = corpo.erro.codigo || 'ERRO';
    if (codigo === 'VALIDACAO_INVALIDA') {
      const nomes = Array.isArray(corpo.erro.campos) ? corpo.erro.campos : [];
      const campos = nomes.map((nome) => ({ campo: String(nome), tipo: '', detalhe: '' }));
      return new ErroApi({ status, codigo: 'VALIDACAO', mensagem: mensagemPadrao(422), campos });
    }
    const mensagem =
      MENSAGENS_POR_CODIGO[codigo] || (status >= 500 ? mensagemPadrao(status) : corpo.erro.mensagem || mensagemPadrao(status));
    return new ErroApi({ status, codigo, mensagem });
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
    // O login volta para esta página depois.
    window.location.assign(loginComVolta());
  }
}

/**
 * Registra a falha no console, só no computador de quem desenvolve.
 * Entram método, rota (sem o número da sessão), status, código e etapa. Nunca corpo, cabeçalhos ou tokens.
 */
function registrarFalha(erro, { metodo, caminho, etapa }) {
  if (!EM_DESENVOLVIMENTO) return;
  const operacao = caminho.replace(/(\/chat\/sessoes\/)[^/]+/, '$1{id}');
  console.warn('[API]', { metodo, operacao, status: erro.status, codigo: erro.codigo, etapa: etapa || null });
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
 * @param {Record<string, string>} [opcoes.cabecalhos] cabeçalhos a mais (ex.: Idempotency-Key)
 * @param {number} [opcoes.tempoLimite]   em milissegundos
 * @param {string} [opcoes.etapa]         etapa da conversa, só para o registro de falhas
 * @returns {Promise<any>} os dados da resposta (já convertidos de JSON)
 * @throws {ErroApi}
 */
export async function requisitar(caminho, opcoes = {}) {
  const {
    metodo = 'GET',
    corpo,
    parametros,
    autenticado = false,
    cabecalhos: extras = {},
    tempoLimite = TEMPO_LIMITE_MS,
    etapa,
  } = opcoes;

  const cabecalhos = { ...extras, Accept: 'application/json' };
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
    const falha = new ErroApi({
      status: 0,
      codigo: esgotou ? 'TEMPO_ESGOTADO' : 'SEM_CONEXAO',
      mensagem: esgotou
        ? 'O servidor demorou para responder. Tente de novo.'
        : mensagemPadrao(0),
    });
    registrarFalha(falha, { metodo, caminho, etapa });
    throw falha;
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

  const falha = converterErro(resposta.status, dados);
  registrarFalha(falha, { metodo, caminho, etapa });
  throw falha;
}

/**
 * Chave que identifica um envio. Repetir o mesmo envio com a mesma chave não duplica nada no back.
 * @returns {string}
 */
export function novaChave() {
  if (typeof window.crypto?.randomUUID === 'function') return window.crypto.randomUUID();
  const bytes = window.crypto.getRandomValues(new Uint8Array(16)); // fora de https/localhost não há randomUUID
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
