// Sessão do painel: guarda o token, lê o perfil e bloqueia as páginas do painel sem login.
//
// O token fica no sessionStorage: some quando a aba do navegador é fechada.
// O token do back expira em 60 minutos; depois disso a API responde 401
// (o js/api/cliente.js limpa a sessão e volta ao login).
//
// O front só LÊ o conteúdo do token (perfil e validade) para decidir o que mostrar.
// Quem confere a assinatura de verdade é o back, em toda chamada.

import { PAGINAS, DADOS_DE_EXEMPLO } from '../config.js';

const CHAVE_TOKEN = 'humanize.token';

// Margem para não usar um token que vai vencer em instantes.
const MARGEM_MS = 30 * 1000;

/**
 * Devolve o token salvo, ou null se não houver.
 * @returns {string|null}
 */
export function obterToken() {
  try {
    return window.sessionStorage.getItem(CHAVE_TOKEN);
  } catch {
    return null; // navegador bloqueou o armazenamento
  }
}

/**
 * Guarda o token recebido no login.
 * @param {string} token
 */
export function salvarToken(token) {
  try {
    window.sessionStorage.setItem(CHAVE_TOKEN, token);
  } catch {
    // Sem armazenamento a sessão não se mantém entre as páginas; o login avisa.
    throw new Error('ARMAZENAMENTO_BLOQUEADO');
  }
}

/** Apaga o token (sair do painel ou sessão expirada). */
export function apagarSessao() {
  try {
    window.sessionStorage.removeItem(CHAVE_TOKEN);
  } catch {
    // nada a fazer
  }
}

/**
 * Lê o conteúdo do token (a parte do meio do JWT), sem conferir a assinatura.
 * @param {string|null} token
 * @returns {{ sub?: string, perfil?: string, exp?: number }|null}
 */
function lerToken(token) {
  if (!token) return null;
  const partes = token.split('.');
  if (partes.length !== 3) return null;

  try {
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    const completo = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const bytes = Uint8Array.from(window.atob(completo), (letra) => letra.charCodeAt(0));
    const dados = JSON.parse(new TextDecoder().decode(bytes));
    return dados && typeof dados === 'object' ? dados : null;
  } catch {
    return null;
  }
}

/**
 * Dados da sessão atual, ou null se não houver login válido (sem token, token estranho ou vencido).
 * @returns {{ id: string, perfil: 'admin'|'funcionario' }|null}
 */
export function obterSessao() {
  const dados = lerToken(obterToken());
  if (!dados || typeof dados.exp !== 'number') return null;
  if (dados.exp * 1000 - MARGEM_MS <= Date.now()) return null;
  if (dados.perfil !== 'admin' && dados.perfil !== 'funcionario') return null;
  return { id: String(dados.sub ?? ''), perfil: dados.perfil };
}

/**
 * TEMPORÁRIO (modo de exemplo, etapa 10): cria uma sessão de mentira para ver o painel sem o back.
 * O "token" não tem assinatura: se chegar ao back, ele responde 401 e o painel volta ao login.
 * Só funciona com DADOS_DE_EXEMPLO = true no config.js.
 * @param {'admin'|'funcionario'} perfil
 */
export function entrarComExemplo(perfil) {
  if (!DADOS_DE_EXEMPLO) return;
  const parte = (objeto) =>
    window.btoa(JSON.stringify(objeto)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const validade = Math.floor(Date.now() / 1000) + 60 * 60; // 60 min, como o back
  salvarToken(`${parte({ alg: 'none' })}.${parte({ sub: '0', perfil, exp: validade, exemplo: true })}.exemplo`);
}

// ---------------------------------------------------------------------------
// Voltar à página certa depois de a sessão vencer (P6 da revisão, 15/12/2026)
// ---------------------------------------------------------------------------

/**
 * Endereço do login com o aviso de sessão terminada e a página atual em ?voltar=.
 * @returns {string}
 */
export function loginComVolta() {
  const voltar = window.location.pathname + window.location.search;
  return `${PAGINAS.painelLogin}?sessao=expirada&voltar=${encodeURIComponent(voltar)}`;
}

/**
 * Para onde ir depois do login: a página de ?voltar=, se for uma página do painel deste site;
 * senão, a lista de solicitações (decisão 4A). Assim um link de fora não leva a outro site.
 * @param {string|null} voltar
 * @returns {string}
 */
export function paginaDepoisDoLogin(voltar) {
  if (!voltar || !voltar.startsWith('/')) return PAGINAS.painelSolicitacoes;
  try {
    const destino = new URL(voltar, window.location.origin);
    const pastaDoPainel = new URL('.', PAGINAS.painelLogin).pathname;
    const ehDoPainel = destino.origin === window.location.origin && destino.pathname.startsWith(pastaDoPainel);
    const ehLogin = destino.pathname === new URL(PAGINAS.painelLogin).pathname;
    return ehDoPainel && !ehLogin ? destino.href : PAGINAS.painelSolicitacoes;
  } catch {
    return PAGINAS.painelSolicitacoes;
  }
}

/** true se o usuário logado é administrador. */
export function ehAdmin() {
  return obterSessao()?.perfil === 'admin';
}

/**
 * Bloqueia uma página do painel: sem login válido, volta para o login.
 * Chamar no começo do JS de cada página do painel (menos o login).
 *
 * @param {object} [opcoes]
 * @param {'admin'} [opcoes.perfil]  página só para admin (ex.: gestão de produtos);
 *        funcionário é levado para a lista de solicitações
 * @returns {{ id: string, perfil: 'admin'|'funcionario' }|null}
 *          a sessão, ou null quando a página está sendo trocada
 */
export function exigirLogin({ perfil } = {}) {
  const sessao = obterSessao();

  if (!sessao) {
    // Havia um token (vencido ou estranho): avisa no login que a sessão terminou.
    const tinhaToken = Boolean(obterToken());
    apagarSessao();
    // Sessão vencida: o login volta para esta página depois (P6 da revisão).
    window.location.replace(tinhaToken ? loginComVolta() : PAGINAS.painelLogin);
    return null;
  }

  if (perfil === 'admin' && sessao.perfil !== 'admin') {
    window.location.replace(PAGINAS.painelSolicitacoes);
    return null;
  }

  return sessao;
}
