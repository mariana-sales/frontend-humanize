// Chat do Humanize.
// POST /chat/mensagens (público) recebe { mensagem, historico: [{ role, content }] } e devolve hoje
// { resposta, triagem: { necessidade, produto_interesse, medidas_informadas, sob_medida,
//   informacoes_pendentes, encaminhar_funcionario } }.
// Erros: 429 LIMITE_CHAT (limite do back por IP), 502 IA_INDISPONIVEL/ERRO_IA, 503 IA_NAO_CONFIGURADA.
//
// A página nunca lê o formato do back direto: usa o formato "normalizado" daqui.
// Assim, quando o back mudar (itens 12, 16 e 19 do backend.md), só este arquivo muda.
//
// Modo de exemplo (DADOS_DE_EXEMPLO no config.js): lê assets/dados/exemplo-chat.json em vez da API,
// para ver as 4 etapas sem o back e sem a chave da IA.

import { requisitar, ErroApi } from './cliente.js';
import { ROTAS_API, DADOS, DADOS_DE_EXEMPLO } from '../config.js';

// A DISCUTIR COM O BACK (item 12 do backend.md): o back aceita no máximo 8 itens no histórico,
// e cada pergunta e cada resposta contam. Até combinar, vão só os 8 itens mais recentes.
export const MAXIMO_HISTORICO = 8;

/**
 * @typedef {{ role: 'user'|'assistant', content: string }} ItemHistorico
 */

/**
 * Triagem da IA, normalizada. Campo sem dado = null (ou lista vazia).
 * O "sob medida" da IA não entra aqui: quem marca é o funcionário (decisão P3).
 * @typedef {object} Triagem
 * @property {string|null} necessidade
 * @property {string|null} produto        nome do produto de interesse, como a IA escreveu (item 16)
 * @property {string|null} medidas
 * @property {string[]} pendentes          o que ainda precisa de confirmação
 * @property {object} bruta                a triagem como veio do back (vai junto na solicitação, item 2)
 */

/**
 * Manda uma mensagem do cliente ao Humanize.
 * @param {string} mensagem
 * @param {ItemHistorico[]} historico  conversa até aqui (sem a mensagem atual)
 * @returns {Promise<{ resposta: string, triagem: Triagem|null }>}
 * @throws {ErroApi}
 */
export async function enviarMensagem(mensagem, historico = []) {
  const recentes = historico.slice(-MAXIMO_HISTORICO).map(({ role, content }) => ({ role, content }));

  const dados = DADOS_DE_EXEMPLO
    ? await responderExemplo(recentes)
    : await requisitar(ROTAS_API.chat.mensagens, { metodo: 'POST', corpo: { mensagem, historico: recentes } });

  const resposta = lerTexto(dados?.resposta);
  if (!resposta) {
    throw new ErroApi({ status: 502, codigo: 'RESPOSTA_VAZIA', mensagem: 'O Humanize não respondeu. Tente de novo.' });
  }
  return { resposta, triagem: lerTriagem(dados?.triagem) };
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
  // A DISCUTIR COM O BACK (item 19): o formato da triagem ainda não foi combinado.
  // Os nomes abaixo são os do prompt atual do back (prompt_service.py).
  return {
    necessidade: lerTexto(valor.necessidade),
    produto: lerTexto(valor.produto_interesse),
    medidas: lerTexto(valor.medidas_informadas),
    pendentes: lerLista(valor.informacoes_pendentes),
    bruta: valor,
  };
}

// ---------------------------------------------------------------------------
// TEMPORÁRIO: modo de exemplo
// ---------------------------------------------------------------------------

let exemplo = null;

/**
 * Responde como o back responderia, a partir do arquivo de exemplo.
 * A resposta é escolhida pelo número de mensagens do cliente; depois da última, repete a última.
 */
async function responderExemplo(historico) {
  if (!exemplo) {
    const resposta = await fetch(DADOS.exemploChat);
    if (!resposta.ok) throw new ErroApi({ status: 0, codigo: 'SEM_EXEMPLO', mensagem: 'Arquivo de exemplo não encontrado.' });
    exemplo = await resposta.json();
  }
  const respostas = Array.isArray(exemplo.respostas) ? exemplo.respostas : [];
  if (!respostas.length) throw new ErroApi({ status: 502, codigo: 'SEM_EXEMPLO', mensagem: 'Arquivo de exemplo vazio.' });

  // Uma pausa curta, para ver o "digitando…".
  await new Promise((pronto) => setTimeout(pronto, 900));

  const vez = historico.filter((item) => item.role === 'user').length;
  return respostas[Math.min(vez, respostas.length - 1)];
}
