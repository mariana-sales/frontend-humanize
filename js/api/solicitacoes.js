// Solicitações: criação no fim do Humanize (público) e consulta no painel.
// Formato do back: docs/CONTRATO_API.md do back.
// POST  /api/solicitacoes            → cria (ver criarSolicitacao).
// GET   /api/solicitacoes (JWT)      → id, nome_cliente, status, data_criacao, aplicacao (slug), necessidade…
// GET   /api/solicitacoes/{id} (JWT) → dados da solicitação + contato, relatorio e atendimento. Não existe: 404.
// PATCH /api/solicitacoes/{id} (JWT) → { status } ou { sob_medida }.
//
// Modo de exemplo (DADOS_DE_EXEMPLO no config.js): lê assets/dados/exemplo-solicitacoes.json
// em vez da API, para ver o painel sem o back. As mudanças são simuladas na sessão do navegador.
//
// A página nunca lê o formato do back direto: usa o formato "normalizado" daqui.
// Assim, quando o back mudar, só este arquivo muda.

import { requisitar, ErroApi } from './cliente.js';
import { obterCatalogo } from './catalogo.js';
import { ROTAS_API, DADOS, DADOS_DE_EXEMPLO } from '../config.js';

/**
 * @typedef {object} SolicitacaoResumo
 * @property {number|string} id
 * @property {string} cliente
 * @property {string} status          como vem do back (nova, em_atendimento, aguardando_cliente, concluida, cancelada…)
 * @property {Date|null} recebidaEm
 * @property {{ slug: string, nome: string }|null} aplicacao   null = o back não mandou
 * @property {boolean|null} sobMedida null = a equipe ainda não decidiu
 */

/**
 * Relatório do Humanize. Cada campo é null quando o back não mandou (a tela mostra "—").
 * @typedef {object} Relatorio
 * @property {string|null} resumo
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
  };
}

function normalizarDetalhe(item) {
  const resumo = normalizar(item);
  return {
    ...resumo,
    aplicacao: resumo.aplicacao || lerAplicacao(item.relatorio?.aplicacao),
    telefone: String(item.telefone ?? ''),
    mensagem: String(item.mensagem_inicial ?? ''),
    // Link montado pelo back para o telefone do cliente.
    whatsapp: lerLinkWhatsapp(item.link_whatsapp),
    relatorio: lerRelatorio(item.relatorio),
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

// Códigos de circulação do back → texto da tela.
const CIRCULACAO = { pedestres: 'Pedestres', veiculos: 'Veículos', outras: 'Outras', desconhecida: 'Não informada' };

function lerCirculacao(valor) {
  const texto = lerTexto(valor);
  return texto ? CIRCULACAO[texto] || texto : null;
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
    resumo: lerTexto(valor.resumo),
    medidas: lerTexto(valor.medidas_informadas),
    local: lerTexto(valor.local),
    circulacao: lerCirculacao(valor.circulacao),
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
 * @param {string} dados.mensagem  resumo em texto; o back só usa quando não há relatório da IA
 * @param {string} dados.chave     identifica o envio: ao tentar de novo os mesmos dados, repetir a chave
 * @returns {Promise<void>}
 * @throws {ErroApi}
 */
export async function criarSolicitacao({ sessao, contato, mensagem, chave }) {
  if (DADOS_DE_EXEMPLO) {
    // Modo de exemplo: não grava nada, só simula o tempo de envio.
    await new Promise((pronto) => setTimeout(pronto, 700));
    return;
  }
  const corpo = sessao
    ? { sessao_id: sessao.id, sessao_token: sessao.token, mensagem_inicial: mensagem }
    : { nome_cliente: contato.nome, telefone: contato.telefone, mensagem_inicial: mensagem };
  await requisitar(ROTAS_API.solicitacoes.criar, { metodo: 'POST', corpo, cabecalhos: { 'Idempotency-Key': chave } });
}

/**
 * Muda o status de uma solicitação.
 * @param {number|string} id
 * @param {string} status  nova | em_atendimento | concluida | cancelada
 * @returns {Promise<void>}
 * @throws {ErroApi}
 */
export async function mudarStatus(id, status) {
  if (DADOS_DE_EXEMPLO) {
    gravarMudancaExemplo(CHAVE_STATUS, id, status);
    return;
  }

  await requisitar(ROTAS_API.solicitacoes.detalhe(id), { metodo: 'PATCH', corpo: { status }, autenticado: true });
}

/**
 * Marca ou desmarca "sob medida" (quem decide é o funcionário).
 * @param {number|string} id
 * @param {boolean} sobMedida
 * @returns {Promise<void>}
 * @throws {ErroApi}
 */
export async function mudarSobMedida(id, sobMedida) {
  if (DADOS_DE_EXEMPLO) {
    gravarMudancaExemplo(CHAVE_SOB_MEDIDA, id, Boolean(sobMedida));
    return;
  }

  await requisitar(ROTAS_API.solicitacoes.detalhe(id), {
    metodo: 'PATCH',
    corpo: { sob_medida: Boolean(sobMedida) },
    autenticado: true,
  });
}

// ---------------------------------------------------------------------------
// Modo de exemplo
// ---------------------------------------------------------------------------

const CHAVE_STATUS = 'humanize.exemplo.status';
const CHAVE_SOB_MEDIDA = 'humanize.exemplo.sob-medida';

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
 * e aplica o status e o "sob medida" mudados nesta sessão.
 */
async function lerExemplo() {
  const resposta = await fetch(DADOS.exemploSolicitacoes);
  if (!resposta.ok) throw new Error('Arquivo de exemplo não encontrado.');
  const dados = await resposta.json();
  const agora = Date.now();
  const status = lerMudancasExemplo(CHAVE_STATUS);
  const sobMedida = lerMudancasExemplo(CHAVE_SOB_MEDIDA);
  return (dados.solicitacoes || []).map(({ criado_ha_minutos: minutos, ...item }) => ({
    ...item,
    status: status[String(item.id)] || item.status,
    sob_medida: typeof sobMedida[String(item.id)] === 'boolean' ? sobMedida[String(item.id)] : item.sob_medida,
    criado_em: new Date(agora - (Number(minutos) || 0) * 60 * 1000).toISOString(),
  }));
}
