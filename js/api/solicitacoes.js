// Solicitações (painel).
// GET /api/solicitacoes (JWT) → hoje devolve, por item: id, nome_cliente, telefone, status, criado_em.
//
// Modo de exemplo (DADOS_DE_EXEMPLO no config.js): lê assets/dados/exemplo-solicitacoes.json
// em vez da API, para ver o painel sem o back.
//
// Mudar o status (decisão de 14/12/2026: também direto na lista): precisa de rota no back (item 1 do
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
 * Lista de solicitações do painel (mais recentes primeiro, como o back devolve).
 * O telefone NÃO entra no resultado: a lista não mostra telefone (decisão da equipe).
 * @returns {Promise<SolicitacaoResumo[]>}
 */
export async function listarSolicitacoes() {
  const itens = DADOS_DE_EXEMPLO ? await lerExemplo() : await requisitar(ROTAS_API.solicitacoes.lista, { autenticado: true });
  return Array.isArray(itens) ? itens.map(normalizar) : [];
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

function lerData(valor) {
  if (!valor) return null;
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

function lerAplicacao(valor) {
  if (!valor || typeof valor !== 'object' || !valor.nome) return null;
  return { slug: String(valor.slug ?? ''), nome: String(valor.nome) };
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
    const mudancas = lerMudancasExemplo();
    mudancas[String(id)] = status;
    gravarMudancasExemplo(mudancas);
    return;
  }

  // A DISCUTIR COM O BACK (item 1 do backend.md): não há rota para mudar o status.
  // Sugestão levada ao back: PATCH /solicitacoes/{id} com { "status": "em_atendimento" } (JWT, admin e funcionário).
  // Quando existir, trocar o throw abaixo por:
  //   await requisitar(ROTAS_API.solicitacoes.detalhe(id), { metodo: 'PATCH', corpo: { status }, autenticado: true });
  throw new ErroApi({
    status: 0,
    codigo: 'NAO_DISPONIVEL',
    mensagem: 'A mudança de status ainda não está disponível: falta a rota no back.',
  });
}

// ---------------------------------------------------------------------------
// TEMPORÁRIO: modo de exemplo
// ---------------------------------------------------------------------------

const CHAVE_MUDANCAS = 'humanize.exemplo.status';

function lerMudancasExemplo() {
  try {
    const dados = JSON.parse(window.sessionStorage.getItem(CHAVE_MUDANCAS) || '{}');
    return dados && typeof dados === 'object' ? dados : {};
  } catch {
    return {};
  }
}

function gravarMudancasExemplo(mudancas) {
  try {
    window.sessionStorage.setItem(CHAVE_MUDANCAS, JSON.stringify(mudancas));
  } catch {
    // sem armazenamento: a mudança vale só até recarregar a página
  }
}

/**
 * Lê o arquivo de exemplo, transforma "criado_ha_minutos" em data (assim "Hoje" sempre funciona)
 * e aplica os status mudados nesta sessão.
 */
async function lerExemplo() {
  const resposta = await fetch(DADOS.exemploSolicitacoes);
  if (!resposta.ok) throw new Error('Arquivo de exemplo não encontrado.');
  const dados = await resposta.json();
  const agora = Date.now();
  const mudancas = lerMudancasExemplo();
  return (dados.solicitacoes || []).map(({ criado_ha_minutos: minutos, ...item }) => ({
    ...item,
    status: mudancas[String(item.id)] || item.status,
    criado_em: new Date(agora - (Number(minutos) || 0) * 60 * 1000).toISOString(),
  }));
}
