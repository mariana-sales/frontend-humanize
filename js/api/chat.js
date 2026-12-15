// Chat do Humanize, com as sessões do back (docs/CONTRATO_API.md do back).
//   1. criarSessao e enviarContato → POST /chat/sessoes e POST /chat/sessoes/{id}/contato (nome e telefone, pedidos no chat)
//   2. enviarMensagem      → POST /chat/sessoes/{id}/mensagens
//   3. encaminhar          → POST /chat/sessoes/{id}/encaminhar (encerra a conversa antes do limite)
//   4. criarSolicitacao (js/api/solicitacoes.js) grava tudo a partir da sessão.
// Nome e telefone vão na rota de contato: em /mensagens o back esconde dados pessoais e recusa senhas e dados bancários (422 DADOS_PESSOAIS).
// O back guarda o histórico enquanto a sessão existe; o front manda só a mensagem nova.
//
// A sessão já começa em "coleta_dados" (CHAT_CONTACT_STAGE=before_ai, o padrão do back).
//
// Erros: 401 SESSAO_INVALIDA (venceu), 409 CHAT_OCUPADO, 422 DADOS_PESSOAIS, 429 LIMITE_ATINGIDO, 503 IA_INDISPONIVEL.
//
// A página nunca lê o formato do back direto: usa o formato "normalizado" daqui.
//
// Modo de exemplo (DADOS_DE_EXEMPLO no config.js): lê assets/dados/exemplo-chat.json em vez da API,
// para ver as etapas sem o back e sem a chave da IA.

import { requisitar, ErroApi } from './cliente.js';
import { ROTAS_API, DADOS, DADOS_DE_EXEMPLO, TEMPO_LIMITE_CHAT_MS } from '../config.js';

/**
 * Sessão da conversa. Fica só na memória da página (nunca na URL nem no armazenamento do navegador).
 * @typedef {{ id: string, token: string, etapa: string }} Sessao
 */

/**
 * Triagem da IA, normalizada. Campo sem dado = null (ou lista vazia).
 * O "sob medida" da IA não entra aqui: quem marca é o funcionário.
 * @typedef {object} Triagem
 * @property {string|null} necessidade
 * @property {string|null} produto        slug do produto de interesse; sem ele, o nome
 * @property {string|null} produtoNome    nome do produto de interesse
 * @property {string|null} medidas
 * @property {string[]} pendentes          o que ainda precisa de confirmação
 */

const credencial = (sessao) => ({ 'X-Session-Token': sessao.token });
const corpoDoContato = ({ nome, telefone }) => ({ nome_cliente: nome, telefone });

/**
 * Abre a conversa. O contato vai em seguida, com enviarContato.
 * @returns {Promise<Sessao>}
 * @throws {ErroApi}
 */
export async function criarSessao() {
  if (DADOS_DE_EXEMPLO) return { id: 'exemplo', token: 'exemplo', etapa: 'coleta_dados' };

  const dados = await requisitar(ROTAS_API.chat.sessoes, { metodo: 'POST' });
  if (!dados?.sessao_id || !dados?.sessao_token) {
    throw new ErroApi({ status: 502, codigo: 'RESPOSTA_INVALIDA', mensagem: 'Não foi possível começar agora. Tente de novo em instantes.' });
  }
  return { id: String(dados.sessao_id), token: String(dados.sessao_token), etapa: String(dados.etapa ?? '') };
}

/**
 * Guarda (ou corrige) nome e telefone na sessão.
 * @param {Sessao} sessao  a etapa é atualizada aqui
 * @param {{ nome: string, telefone: string }} contato
 * @param {{ corrigir?: boolean }} [opcoes]
 * @throws {ErroApi}
 */
export async function enviarContato(sessao, contato, { corrigir = false } = {}) {
  if (DADOS_DE_EXEMPLO) {
    if (!corrigir) sessao.etapa = 'conversa';
    return;
  }
  const dados = await requisitar(ROTAS_API.chat.contato(sessao.id), {
    metodo: corrigir ? 'PUT' : 'POST',
    corpo: corpoDoContato(contato),
    cabecalhos: credencial(sessao),
  });
  sessao.etapa = String(dados?.etapa ?? sessao.etapa);
}

/**
 * Manda uma mensagem do cliente ao Humanize.
 * @param {Sessao} sessao
 * @param {string} mensagem
 * @param {object} opcoes
 * @param {string} opcoes.chave       identifica o envio: ao tentar de novo a mesma mensagem, repetir a chave
 * @param {number} opcoes.respondidas mensagens já respondidas (só para o modo de exemplo)
 * @returns {Promise<{ resposta: string, triagem: Triagem|null, restantes: number|null, finalizada: boolean }>}
 * @throws {ErroApi}
 */
export async function enviarMensagem(sessao, mensagem, { chave, respondidas = 0 }) {
  const dados = DADOS_DE_EXEMPLO
    ? await responderExemplo(respondidas)
    : await requisitar(ROTAS_API.chat.mensagens(sessao.id), {
        metodo: 'POST',
        corpo: { mensagem },
        cabecalhos: { ...credencial(sessao), 'Idempotency-Key': chave },
        tempoLimite: TEMPO_LIMITE_CHAT_MS,
      });

  const resposta = lerTexto(dados?.resposta);
  if (!resposta) {
    throw new ErroApi({ status: 502, codigo: 'RESPOSTA_VAZIA', mensagem: 'O Humanize não respondeu. Tente de novo.' });
  }
  if (dados.etapa) sessao.etapa = String(dados.etapa);
  return {
    resposta,
    triagem: lerTriagem(dados.triagem),
    restantes: Number.isInteger(dados.mensagens_restantes) ? dados.mensagens_restantes : null,
    finalizada: dados.conversa_finalizada === true,
  };
}

/**
 * Encerra a conversa no back antes do limite, para a solicitação poder ser criada.
 * Depois disso não dá para voltar a conversar: chamar só no envio para a equipe.
 * @param {Sessao} sessao
 * @throws {ErroApi}
 */
export async function encaminhar(sessao) {
  if (DADOS_DE_EXEMPLO || sessao.etapa === 'analise' || sessao.etapa === 'contato') return;
  try {
    await requisitar(ROTAS_API.chat.encaminhar(sessao.id), { metodo: 'POST', cabecalhos: credencial(sessao) });
  } catch (erro) {
    if (erro?.codigo !== 'ETAPA_INVALIDA') throw erro; // já estava encerrada no back (a resposta anterior se perdeu)
  }
  sessao.etapa = 'contato';
}

/**
 * A triagem tem algo para mostrar ao cliente?
 * @param {Triagem|null} triagem
 */
export function triagemTemDados(triagem) {
  return Boolean(triagem && (triagem.necessidade || triagem.produto || triagem.medidas || triagem.pendentes.length));
}

// O back promete texto, mas a IA pode mandar lista; os dois viram texto.
function lerTexto(valor) {
  if (Array.isArray(valor)) {
    const partes = valor.map(lerTexto).filter(Boolean);
    return partes.length ? partes.join('; ') : null;
  }
  if (typeof valor !== 'string' && typeof valor !== 'number') return null;
  const texto = String(valor).trim();
  return texto || null;
}

function lerLista(valor) {
  if (typeof valor === 'string') return lerTexto(valor) ? [valor.trim()] : [];
  if (!Array.isArray(valor)) return [];
  return valor.map(lerTexto).filter(Boolean);
}

function lerTriagem(valor) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null;
  return {
    necessidade: lerTexto(valor.necessidade),
    produto: lerTexto(valor.produto_slug) || lerTexto(valor.produto_interesse),
    produtoNome: lerTexto(valor.produto_interesse),
    medidas: lerTexto(valor.medidas_informadas),
    pendentes: lerLista(valor.informacoes_pendentes),
  };
}

// ---------------------------------------------------------------------------
// Modo de exemplo
// ---------------------------------------------------------------------------

let exemplo = null;

/**
 * Responde como o back responderia, a partir do arquivo de exemplo.
 * A resposta é escolhida pelo número de mensagens do cliente; depois da última, repete a última.
 */
async function responderExemplo(respondidas) {
  if (!exemplo) {
    const resposta = await fetch(DADOS.exemploChat);
    if (!resposta.ok) throw new ErroApi({ status: 0, codigo: 'SEM_EXEMPLO', mensagem: 'Arquivo de exemplo não encontrado.' });
    exemplo = await resposta.json();
  }
  const respostas = Array.isArray(exemplo.respostas) ? exemplo.respostas : [];
  if (!respostas.length) throw new ErroApi({ status: 502, codigo: 'SEM_EXEMPLO', mensagem: 'Arquivo de exemplo vazio.' });

  // Uma pausa curta, para ver o "digitando…".
  await new Promise((pronto) => setTimeout(pronto, 900));

  return respostas[Math.min(respondidas, respostas.length - 1)];
}
