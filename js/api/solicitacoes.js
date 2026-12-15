// Solicitações: criação no fim do Humanize (público) e consulta no painel.
// POST /api/solicitacoes          → cria (ver criarSolicitacao).
// GET /api/solicitacoes (JWT)      → hoje devolve, por item: id, nome_cliente, telefone, status, criado_em.
// GET /api/solicitacoes/{id} (JWT) → hoje devolve a linha da tabela solicitacoes: id, nome_cliente, telefone,
//                                    email, mensagem_inicial, status, consentimento_dados, criado_em, atualizado_em.
//                                    Não existe: 404 NAO_ENCONTRADA.
//
// Modo de exemplo (DADOS_DE_EXEMPLO no config.js): lê assets/dados/exemplo-solicitacoes.json
// em vez da API, para ver o painel sem o back.
//
// Mudar o status (lista e detalhe) e marcar "sob medida" (detalhe): precisam de rota no back (item 1 do
// backend.md). No modo de exemplo a mudança é simulada na sessão do navegador.
//
// A página nunca lê o formato do back direto: usa o formato "normalizado" daqui.
// Assim, quando o back mudar, só este arquivo muda.

import { requisitar, ErroApi } from './cliente.js';
import { ROTAS_API, DADOS, DADOS_DE_EXEMPLO } from '../config.js';

/**
 * @typedef {object} SolicitacaoResumo
 * @property {number|string} id
 * @property {string} cliente
 * @property {string} status          como vem do back (nova, em_atendimento, aguardando_cliente, concluida, cancelada…)
 * @property {Date|null} recebidaEm
 * @property {{ slug: string, nome: string }|null} aplicacao   null = o back não mandou
 * @property {boolean|null} sobMedida null = o back não mandou
 */

/**
 * Relatório do Humanize. Cada campo é null quando o back não mandou (a tela mostra "—", decisão 2B).
 * @typedef {object} Relatorio
 * @property {string|null} resumo
 * @property {string|null} medidas
 * @property {string|null} local
 * @property {string|null} circulacao
 * @property {string[]} pendentes          lista vazia = nada pendente ou o back não mandou
 * @property {string[]} produtos           nomes dos produtos de interesse (texto, item 16 do backend.md)
 */

/**
 * @typedef {SolicitacaoResumo & {
 *   telefone: string,
 *   cpf: string,
 *   mensagem: string,
 *   aceite: { dado: boolean|null, em: Date|null },
 *   whatsapp: string|null,
 *   relatorio: Relatorio|null
 * }} SolicitacaoDetalhe
 *   aceite.em: data do aceite LGPD (decisão 4A: a data da solicitação, porque o aceite é dado no envio)
 *   whatsapp: link para conversar com o cliente, montado pelo back (decisão P2); null = o back não mandou
 *   relatorio: null = sem relatório (a tela mostra a mensagem enviada, decisão 1A)
 */

/**
 * Lista de solicitações do painel (mais recentes primeiro, como o back devolve).
 * O telefone NÃO entra no resultado: a lista não mostra telefone (decisão da equipe).
 * @returns {Promise<SolicitacaoResumo[]>}
 */
export async function listarSolicitacoes() {
  const itens = DADOS_DE_EXEMPLO ? await lerExemplo() : await requisitar(ROTAS_API.solicitacoes.lista, { autenticado: true });
  return Array.isArray(itens) ? itens.map(normalizar) : [];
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

function normalizar(item) {
  return {
    id: item.id,
    cliente: String(item.nome_cliente ?? ''),
    status: String(item.status ?? ''),
    recebidaEm: lerData(item.criado_em),
    // A DISCUTIR COM O BACK (item 7 do backend.md): a lista não devolve a aplicação.
    // Formato provisório usado pelo front: { slug, nome }. Sem o dado, a coluna mostra "—" (decisão 1B).
    aplicacao: lerAplicacao(item.aplicacao),
    // A DISCUTIR COM O BACK (item 1 do backend.md): não há coluna "sob medida".
    // Formato provisório: booleano sob_medida. Sem o dado, a coluna mostra "—" (decisão 1B).
    sobMedida: typeof item.sob_medida === 'boolean' ? item.sob_medida : null,
  };
}

function normalizarDetalhe(item) {
  const resumo = normalizar(item);
  return {
    ...resumo,
    telefone: String(item.telefone ?? ''),
    // A DISCUTIR COM O BACK (item 38): CPF do cliente. Sem o campo, o painel mostra "—".
    cpf: String(item.cpf ?? ''),
    mensagem: String(item.mensagem_inicial ?? ''),
    aceite: {
      dado: typeof item.consentimento_dados === 'boolean' ? item.consentimento_dados : null,
      // Decisão 4A (14/12/2026): o back guarda só sim/não; a data mostrada é a da solicitação
      // (o aceite é dado no envio). Se o back passar a mandar a data do aceite (consentimento_em), ela vale.
      em: lerData(item.consentimento_em) || resumo.recebidaEm,
    },
    // A DISCUTIR COM O BACK (item 15 do backend.md): o link do WhatsApp é do back (decisão P2),
    // mas hoje ele só monta o link para o número da empresa. Nome provisório do campo: whatsapp_link.
    whatsapp: lerLinkWhatsapp(item.whatsapp_link),
    // A DISCUTIR COM O BACK (item 2 do backend.md): nada grava o relatório e a rota não o devolve.
    // Formato provisório: relatorio: { resumo, medidas, local, circulacao, pendentes: [], produtos_interesse: [] }.
    relatorio: lerRelatorio(item.relatorio),
  };
}

function lerData(valor) {
  if (!valor) return null;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

function lerAplicacao(valor) {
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

function lerRelatorio(valor) {
  if (!valor || typeof valor !== 'object') return null;
  return {
    resumo: lerTexto(valor.resumo),
    medidas: lerTexto(valor.medidas),
    local: lerTexto(valor.local),
    circulacao: lerTexto(valor.circulacao),
    pendentes: lerLista(valor.pendentes),
    // A DISCUTIR COM O BACK (item 16 do backend.md): a triagem devolve o produto como texto, sem id/slug.
    produtos: lerLista(valor.produtos_interesse),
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
 * Cria a solicitação no fim do Humanize (público, sem login: decisão P1-A).
 * POST /solicitacoes recebe hoje: nome_cliente (2–120), telefone (10–20), email (opcional),
 * mensagem_inicial (5–3000) e consentimento_dados.
 *
 * @param {object} dados
 * @param {string} dados.nome
 * @param {string} dados.telefone        só os números, com DDD
 * @param {string} dados.mensagem        resumo da triagem montado pela página (item 18 do backend.md)
 * @param {boolean} dados.aceite
 * @param {object|null} [dados.triagem]  triagem como veio do chat
 * @returns {Promise<void>}
 * @throws {ErroApi} 422 VALIDACAO com os campos nome_cliente, telefone, mensagem_inicial ou consentimento_dados
 */
export async function criarSolicitacao({ nome, telefone, cpf, mensagem, aceite, triagem = null }) {
  const corpo = {
    nome_cliente: nome,
    telefone,
    mensagem_inicial: mensagem,
    consentimento_dados: aceite,
  };
  // A DISCUTIR COM O BACK (item 2 do backend.md): nada grava o relatório da IA. Até combinar,
  // a triagem vai junto como campo extra; hoje o back ignora campos que não conhece.
  if (triagem) corpo.triagem = triagem;
  // A DISCUTIR COM O BACK (item 38 do backend.md): CPF no Contato (P12 da revisão, 15/12/2026).
  // O back ainda não tem o campo; hoje ignora campos que não conhece. Vai só com os 11 números.
  if (cpf) corpo.cpf = cpf;

  if (DADOS_DE_EXEMPLO) {
    // Modo de exemplo: não grava nada, só simula o tempo de envio.
    await new Promise((pronto) => setTimeout(pronto, 700));
    return;
  }
  await requisitar(ROTAS_API.solicitacoes.criar, { metodo: 'POST', corpo });
}

const NAO_DISPONIVEL = (oque) =>
  new ErroApi({
    status: 0,
    codigo: 'NAO_DISPONIVEL',
    mensagem: `${oque} ainda não está disponível: falta a rota no back.`,
  });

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

  // A DISCUTIR COM O BACK (item 1 do backend.md): não há rota para mudar o status.
  // Sugestão levada ao back: PATCH /solicitacoes/{id} com { "status": "em_atendimento" } (JWT, admin e funcionário).
  // Quando existir, trocar o throw abaixo por:
  //   await requisitar(ROTAS_API.solicitacoes.detalhe(id), { metodo: 'PATCH', corpo: { status }, autenticado: true });
  throw NAO_DISPONIVEL('A mudança de status');
}

/**
 * Marca ou desmarca "sob medida" (decisão do funcionário, P3).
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

  // A DISCUTIR COM O BACK (item 1 do backend.md): não há coluna nem rota para "sob medida".
  // Sugestão: a mesma rota do status, PATCH /solicitacoes/{id} com { "sob_medida": true }.
  // Quando existir, trocar o throw abaixo por:
  //   await requisitar(ROTAS_API.solicitacoes.detalhe(id), { metodo: 'PATCH', corpo: { sob_medida: sobMedida }, autenticado: true });
  throw NAO_DISPONIVEL('Marcar como sob medida');
}

// ---------------------------------------------------------------------------
// TEMPORÁRIO: modo de exemplo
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
