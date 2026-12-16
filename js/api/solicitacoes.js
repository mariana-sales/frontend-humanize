// Solicitações: criação no fim do Humanize (público) e consulta no painel.
// Formato do back: docs/CONTRATO_API.md do back.
// POST  /api/solicitacoes            → cria (ver criarSolicitacao).
// GET   /api/solicitacoes (JWT)      → id, nome_cliente, status, data_criacao, aplicacao (slug), necessidade…
// GET   /api/solicitacoes/{id} (JWT) → dados da solicitação + contato, relatorio e atendimento. Não existe: 404.
// GET   /api/solicitacoes/contagem (JWT) → { total, novas, em_atendimento, concluidas, canceladas }
// PATCH /api/solicitacoes/{id} (JWT) → { status }, { sob_medida } ou { responsavel_id }; responde com o detalhe atualizado.
//
// Modo de exemplo (DADOS_DE_EXEMPLO no config.js): lê assets/dados/exemplo-solicitacoes.json
// em vez da API, para ver o painel sem o back. As mudanças são simuladas na sessão do navegador.
//
// A página nunca lê o formato do back direto: usa o formato "normalizado" daqui.
// Assim, quando o back mudar, só este arquivo muda.

import { requisitar, ErroApi } from './cliente.js';
import { obterCatalogo } from './catalogo.js';
import { descreverCirculacao } from '../utils/formatar.js';
import { ROTAS_API, DADOS, DADOS_DE_EXEMPLO } from '../config.js';

/**
 * @typedef {object} SolicitacaoResumo
 * @property {number|string} id
 * @property {string} cliente
 * @property {string} status          como vem do back (nova, em_atendimento, aguardando_cliente, concluida, cancelada…)
 * @property {Date|null} recebidaEm
 * @property {{ slug: string, nome: string }|null} aplicacao   null = o back não mandou
 * @property {boolean|null} sobMedida null = a equipe ainda não decidiu
 * @property {string|null} responsavel nome de quem assumiu (só a lista traz o nome; o detalhe traz o número)
 */

/**
 * Relatório do Humanize. Cada campo é null quando o back não mandou (a tela mostra "—").
 * @typedef {object} Relatorio
 * @property {boolean} geradoPorIa         false também quando o back não sabe a origem
 * @property {string|null} resumo
 * @property {string|null} necessidade
 * @property {string|null} medidas
 * @property {string|null} local
 * @property {string|null} circulacao
 * @property {string[]} pendentes          lista vazia = nada pendente ou o back não mandou
 * @property {{ slug: string, nome: string }[]} produtos  produtos de interesse (slug vazio = só o nome)
 */

/**
 * @typedef {SolicitacaoResumo & {
 *   telefone: string,
 *   mensagem: string,
 *   whatsapp: string|null,
 *   responsavelId: number|null,
 *   relatorio: Relatorio|null
 * }} SolicitacaoDetalhe
 *   whatsapp: link para conversar com o cliente, montado pelo back; null = o back não mandou
 *   relatorio: null = sem relatório (a tela mostra a mensagem enviada)
 */

/**
 * Lista de solicitações do painel (mais recentes primeiro, como o back devolve).
 * O telefone NÃO entra no resultado: a lista não mostra telefone.
 * @returns {Promise<SolicitacaoResumo[]>}
 */
export async function listarSolicitacoes() {
  const itens = DADOS_DE_EXEMPLO ? await lerExemplo() : await requisitar(ROTAS_API.solicitacoes.lista, { autenticado: true });
  if (!Array.isArray(itens)) return [];
  const nomes = itens.some((item) => typeof item.aplicacao === 'string') ? await nomesDasAplicacoes() : null;
  return itens.map((item) => normalizar(item, nomes));
}

/**
 * Uma solicitação, com contato e relatório (detalhe do painel).
 * @param {number|string} id
 * @returns {Promise<SolicitacaoDetalhe>}
 * @throws {ErroApi} 404 NAO_ENCONTRADA quando não existe
 */
export async function obterSolicitacao(id) {
  let item;
  if (DADOS_DE_EXEMPLO) {
    item = (await lerExemplo()).find((solicitacao) => String(solicitacao.id) === String(id));
    if (!item) throw new ErroApi({ status: 404, codigo: 'NAO_ENCONTRADA', mensagem: 'Solicitação não encontrada.' });
  } else {
    item = await requisitar(ROTAS_API.solicitacoes.detalhe(id), { autenticado: true });
  }
  return normalizarDetalhe(item || {});
}

/**
 * Quantas solicitações há por status, contadas pelo back.
 * @returns {Promise<{ total: number, novas: number }>}
 * @throws {ErroApi}
 */
export async function contarSolicitacoes() {
  if (DADOS_DE_EXEMPLO) {
    const itens = await lerExemplo();
    return { total: itens.length, novas: itens.filter(({ status }) => status === 'nova').length };
  }
  const dados = await requisitar(ROTAS_API.solicitacoes.contagem, { autenticado: true });
  return { total: Number(dados?.total) || 0, novas: Number(dados?.novas) || 0 };
}

// A lista do back manda só o slug da aplicação; o nome vem do catálogo.
async function nomesDasAplicacoes() {
  try {
    const { aplicacoes } = await obterCatalogo();
    return new Map(aplicacoes.map(({ slug, nome }) => [slug, nome]));
  } catch {
    return new Map(); // sem o catálogo, aparece o slug
  }
}

function normalizar(item, nomes = null) {
  return {
    id: item.id,
    cliente: String(item.nome_cliente ?? ''),
    status: String(item.status ?? ''),
    recebidaEm: lerData(item.data_criacao ?? item.criado_em),
    aplicacao: lerAplicacao(item.aplicacao, nomes),
    // Vem vazio enquanto a equipe não decide: a coluna mostra "—".
    sobMedida: typeof item.sob_medida === 'boolean' ? item.sob_medida : null,
    responsavel: lerTexto(item.responsavel),
  };
}

// O back separa o detalhe em contato, relatorio e atendimento. Os mesmos dados no nível de cima são
// os de antes dessa divisão: só valem quando o bloco não vem.
function normalizarDetalhe(item) {
  const { contato, atendimento, relatorio } = item;
  const resumo = normalizar({
    ...item,
    nome_cliente: contato?.nome ?? item.nome_cliente,
    sob_medida: atendimento?.sob_medida ?? item.sob_medida,
  });
  const responsavelId = atendimento?.responsavel_id ?? item.responsavel_id;
  return {
    ...resumo,
    // Aplicação que saiu do catálogo chega sem nome: aparece o slug.
    aplicacao: lerAplicacao(relatorio?.aplicacao) || resumo.aplicacao || lerAplicacao(relatorio?.aplicacao_slug),
    telefone: String(contato?.telefone ?? item.telefone ?? ''),
    mensagem: String(item.mensagem_inicial ?? ''),
    // Link montado pelo back para o telefone do cliente.
    whatsapp: lerLinkWhatsapp(contato?.link_whatsapp ?? item.link_whatsapp),
    responsavelId: Number.isInteger(responsavelId) ? responsavelId : null,
    relatorio: lerRelatorio(relatorio),
  };
}

function lerData(valor) {
  if (!valor) return null;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

function lerAplicacao(valor, nomes = null) {
  if (typeof valor === 'string' && valor) return { slug: valor, nome: nomes?.get(valor) || valor };
  if (!valor || typeof valor !== 'object' || !valor.nome) return null;
  return { slug: String(valor.slug ?? ''), nome: String(valor.nome) };
}

function lerTexto(valor) {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim();
  return texto || null;
}

function lerLista(valor) {
  if (!Array.isArray(valor)) return [];
  return valor.map(lerTexto).filter(Boolean);
}

function lerProdutos(valor) {
  if (!Array.isArray(valor)) return [];
  return valor
    .map((item) => (item && typeof item === 'object' ? { slug: lerTexto(item.slug) || '', nome: lerTexto(item.nome) } : { slug: '', nome: lerTexto(item) }))
    .filter((produto) => produto.nome);
}

function lerRelatorio(valor) {
  if (!valor || typeof valor !== 'object') return null;
  return {
    geradoPorIa: valor.gerado_por_ia === true,
    resumo: lerTexto(valor.resumo),
    necessidade: lerTexto(valor.necessidade),
    medidas: lerTexto(valor.medidas_informadas),
    local: lerTexto(valor.local),
    circulacao: descreverCirculacao(lerTexto(valor.circulacao)),
    pendentes: lerLista(valor.informacoes_pendentes),
    produtos: lerProdutos(valor.produtos_interesse),
  };
}

// Só aceita link do WhatsApp (https://wa.me/… ou api.whatsapp.com), nunca outro endereço.
function lerLinkWhatsapp(valor) {
  if (typeof valor !== 'string') return null;
  try {
    const url = new URL(valor);
    return url.protocol === 'https:' && ['wa.me', 'api.whatsapp.com'].includes(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Cria a solicitação no fim do Humanize (público, sem login).
 *
 * Com sessão, o back usa o contato e o relatório que já estão nela. Sem sessão (venceu ou nem abriu),
 * vai só o contato com o texto do resumo, para o cliente não perder o atendimento.
 *
 * @param {object} dados
 * @param {{ id: string, token: string }|null} dados.sessao
 * @param {{ nome: string, telefone: string }} dados.contato  telefone só com os números, com DDD
 * @param {string|null} dados.mensagem  texto para quando não há relatório da IA na sessão; null = não manda
 * @param {boolean} dados.consentimento  o cliente aceitou o aviso de privacidade; sem isso, o back recusa
 * @param {string} dados.chave     identifica o envio: ao tentar de novo os mesmos dados, repetir a chave
 * @returns {Promise<{ id: number|null }>} o número da solicitação; null no modo de exemplo
 * @throws {ErroApi}
 */
export async function criarSolicitacao({ sessao, contato, mensagem, consentimento, chave }) {
  if (DADOS_DE_EXEMPLO) {
    // Modo de exemplo: não grava nada, só simula o tempo de envio.
    await new Promise((pronto) => setTimeout(pronto, 700));
    return { id: null };
  }
  const corpo = sessao
    ? { sessao_id: sessao.id, sessao_token: sessao.token }
    : { nome_cliente: contato.nome, telefone: contato.telefone };
  corpo.consentimento_dados = consentimento === true;
  if (mensagem) corpo.mensagem_inicial = mensagem;
  const dados = await requisitar(ROTAS_API.solicitacoes.criar, { metodo: 'POST', corpo, cabecalhos: { 'Idempotency-Key': chave } });
  // Sem o número não há como afirmar que a solicitação foi gravada.
  if (!Number.isInteger(dados?.id)) {
    throw new ErroApi({ status: 502, codigo: 'RESPOSTA_INVALIDA', mensagem: 'Não foi possível confirmar o envio. Tente de novo.' });
  }
  return { id: dados.id };
}

/**
 * Grava só o que mudou e devolve a solicitação como o back confirmou.
 * @param {number|string} id
 * @param {{ status?: string, sob_medida?: boolean, responsavel_id?: number|null }} mudanca
 * @returns {Promise<SolicitacaoDetalhe>}
 * @throws {ErroApi}
 */
async function atualizar(id, mudanca) {
  if (DADOS_DE_EXEMPLO) {
    for (const [campo, valor] of Object.entries(mudanca)) gravarMudancaExemplo(CHAVES_EXEMPLO[campo], id, valor);
    return obterSolicitacao(id);
  }
  const item = await requisitar(ROTAS_API.solicitacoes.detalhe(id), { metodo: 'PATCH', corpo: mudanca, autenticado: true });
  return normalizarDetalhe(item || {});
}

/**
 * Muda o status de uma solicitação.
 * @param {number|string} id
 * @param {string} status  nova | em_atendimento | concluida | cancelada
 * @returns {Promise<SolicitacaoDetalhe>}
 * @throws {ErroApi}
 */
export function mudarStatus(id, status) {
  return atualizar(id, { status });
}

/**
 * Marca ou desmarca "sob medida" (quem decide é o funcionário).
 * @param {number|string} id
 * @param {boolean} sobMedida
 * @returns {Promise<SolicitacaoDetalhe>}
 * @throws {ErroApi}
 */
export function mudarSobMedida(id, sobMedida) {
  return atualizar(id, { sob_medida: Boolean(sobMedida) });
}

/**
 * Define quem cuida da solicitação. O back não lista os funcionários: a tela só usa o próprio usuário.
 * @param {number|string} id
 * @param {number|null} usuarioId  null = sem responsável
 * @returns {Promise<SolicitacaoDetalhe>}
 * @throws {ErroApi}
 */
export function mudarResponsavel(id, usuarioId) {
  return atualizar(id, { responsavel_id: usuarioId });
}

// ---------------------------------------------------------------------------
// Modo de exemplo
// ---------------------------------------------------------------------------

const CHAVES_EXEMPLO = {
  status: 'humanize.exemplo.status',
  sob_medida: 'humanize.exemplo.sob-medida',
  responsavel_id: 'humanize.exemplo.responsavel',
};

function lerMudancasExemplo(chave) {
  try {
    const dados = JSON.parse(window.sessionStorage.getItem(chave) || '{}');
    return dados && typeof dados === 'object' ? dados : {};
  } catch {
    return {};
  }
}

function gravarMudancaExemplo(chave, id, valor) {
  const mudancas = lerMudancasExemplo(chave);
  mudancas[String(id)] = valor;
  try {
    window.sessionStorage.setItem(chave, JSON.stringify(mudancas));
  } catch {
    // sem armazenamento: a mudança vale só até recarregar a página
  }
}

/**
 * Lê o arquivo de exemplo, transforma "criado_ha_minutos" em data (assim "Hoje" sempre funciona)
 * e aplica o status, o "sob medida" e o responsável mudados nesta sessão.
 */
async function lerExemplo() {
  const resposta = await fetch(DADOS.exemploSolicitacoes);
  if (!resposta.ok) throw new Error('Arquivo de exemplo não encontrado.');
  const dados = await resposta.json();
  const agora = Date.now();
  const status = lerMudancasExemplo(CHAVES_EXEMPLO.status);
  const sobMedida = lerMudancasExemplo(CHAVES_EXEMPLO.sob_medida);
  const responsavel = lerMudancasExemplo(CHAVES_EXEMPLO.responsavel_id);
  return (dados.solicitacoes || []).map(({ criado_ha_minutos: minutos, ...item }) => ({
    ...item,
    status: status[String(item.id)] || item.status,
    sob_medida: typeof sobMedida[String(item.id)] === 'boolean' ? sobMedida[String(item.id)] : item.sob_medida,
    responsavel_id: responsavel[String(item.id)] ?? null,
    criado_em: new Date(agora - (Number(minutos) || 0) * 60 * 1000).toISOString(),
  }));
}
