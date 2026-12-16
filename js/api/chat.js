// Chat do Humanize, com as sessões do back (docs/CONTRATO_API.md do back).
//   1. criarSessao            → POST /chat/sessoes
//   2. registrarConsentimento → POST /chat/sessoes/{id}/consentimento (a resposta do cliente ao aviso de privacidade)
//   3. enviarContato          → POST /chat/sessoes/{id}/contato (nome e telefone, pedidos no chat)
//   4. enviarMensagem         → POST /chat/sessoes/{id}/mensagens
//   5. encaminhar             → POST /chat/sessoes/{id}/encaminhar (encerra a conversa antes do limite)
//   6. criarSolicitacao (js/api/solicitacoes.js) grava tudo a partir da sessão.
// Nome e telefone vão na rota de contato: em /mensagens o back esconde dados pessoais e recusa senhas e dados bancários (422 DADOS_PESSOAIS).
// O back guarda o histórico enquanto a sessão existe; o front manda só a mensagem nova.
//
// Quem diz a etapa é sempre o back, no campo "etapa" de cada resposta:
//   aviso_privacidade → espera o cliente aceitar ou recusar; nada mais é aceito antes disso
//   coleta_dados → pede nome e telefone antes da conversa (CHAT_CONTACT_STAGE=before_ai, o padrão do back)
//   conversa     → aceita mensagens; se a sessão vem direto para cá (after_ai), o contato é pedido só no envio
//   analise      → conversa encerrada pelo back, com a triagem pronta
//   contato      → conversa encerrada por encaminhar; aceita o contato e o envio
//   expirado     → o cliente recusou o aviso; o back já apagou a sessão
// Depois do envio, o back apaga a sessão.
//
// Erros: 401 SESSAO_INVALIDA (venceu), 409 CHAT_OCUPADO, LIMITE_CHAT ou ETAPA_INVALIDA, 422 DADOS_PESSOAIS,
// 429 LIMITE_ATINGIDO, 503 IA_INDISPONIVEL.
//
// A página nunca lê o formato do back direto: usa o formato "normalizado" daqui.
//
// Modo de exemplo (DADOS_DE_EXEMPLO no config.js): lê assets/dados/exemplo-chat.json em vez da API,
// para ver as etapas sem o back e sem a chave da IA.

import { requisitar, ErroApi } from './cliente.js';
import { ROTAS_API, DADOS, DADOS_DE_EXEMPLO, TEMPO_LIMITE_CHAT_MS } from '../config.js';

const LIMITE_EXEMPLO = 8;

/**
 * Sessão da conversa. Fica só na memória da página (nunca na URL nem no armazenamento do navegador).
 * As funções daqui atualizam etapa, restantes e finalizada com o que o back responde.
 * @typedef {object} Sessao
 * @property {string} id
 * @property {string} token
 * @property {string} etapa            aviso_privacidade | coleta_dados | conversa | analise | contato | expirado
 * @property {string|null} aviso       pergunta do aviso de privacidade, como o back mandou
 * @property {number|null} restantes   mensagens que o cliente ainda pode mandar
 * @property {boolean} finalizada      o back não aceita mais mensagens
 */

/**
 * Triagem da IA, normalizada. Campo sem dado = null (ou lista vazia).
 * O "sob medida" da IA não entra aqui: quem marca é o funcionário.
 * @typedef {object} Triagem
 * @property {string|null} resumo
 * @property {string|null} necessidade
 * @property {string|null} aplicacao       slug da aplicação
 * @property {string[]} produtos           slugs dos produtos sugeridos, sem repetir; sem slug, o nome
 * @property {string|null} produtoNome     nome do primeiro produto
 * @property {string|null} medidas
 * @property {string|null} local
 * @property {string|null} circulacao      código do back (pedestres, veiculos…)
 * @property {string[]} pendentes          o que ainda precisa de confirmação
 */

const credencial = (sessao) => ({ 'X-Session-Token': sessao.token });
const corpoDoContato = ({ nome, telefone }) => ({ nome_cliente: nome, telefone });

/** Guarda na sessão o estado que veio na resposta do back. */
function atualizarSessao(sessao, dados) {
  if (dados?.etapa) sessao.etapa = String(dados.etapa);
  if (Number.isInteger(dados?.mensagens_restantes)) sessao.restantes = dados.mensagens_restantes;
  if (typeof dados?.conversa_finalizada === 'boolean') sessao.finalizada = dados.conversa_finalizada;
}

/**
 * Abre a conversa, sem nenhum dado do cliente. A etapa da sessão diz o que pedir primeiro.
 * @returns {Promise<Sessao>}
 * @throws {ErroApi}
 */
export async function criarSessao() {
  if (DADOS_DE_EXEMPLO) {
    return { id: 'exemplo', token: 'exemplo', etapa: 'aviso_privacidade', aviso: null, restantes: LIMITE_EXEMPLO, finalizada: false };
  }

  const dados = await requisitar(ROTAS_API.chat.sessoes, { metodo: 'POST' });
  if (!dados?.sessao_id || !dados?.sessao_token) {
    throw new ErroApi({ status: 502, codigo: 'RESPOSTA_INVALIDA', mensagem: 'Não foi possível começar agora. Tente de novo em instantes.' });
  }
  const sessao = { id: String(dados.sessao_id), token: String(dados.sessao_token), etapa: '', aviso: null, restantes: null, finalizada: false };
  atualizarSessao(sessao, dados);
  if (sessao.etapa === 'aviso_privacidade') sessao.aviso = lerTexto(dados.mensagem);
  return sessao;
}

/**
 * Registra a resposta do cliente ao aviso de privacidade. Só chamar depois de ele apertar um dos botões.
 * Se a sessão não estiver no aviso, não há o que registrar.
 * @param {Sessao} sessao  a etapa é atualizada aqui
 * @param {boolean} aceite
 * @throws {ErroApi}
 */
export async function registrarConsentimento(sessao, aceite) {
  if (sessao.etapa !== 'aviso_privacidade') return;
  if (DADOS_DE_EXEMPLO) {
    sessao.etapa = aceite ? 'coleta_dados' : 'expirado';
    return;
  }

  const dados = await requisitar(ROTAS_API.chat.consentimento(sessao.id), {
    metodo: 'POST',
    corpo: { consentimento: aceite === true },
    cabecalhos: credencial(sessao),
    etapa: sessao.etapa,
  });
  atualizarSessao(sessao, dados);
  if (aceite && sessao.etapa === 'aviso_privacidade') {
    throw new ErroApi({ status: 502, codigo: 'RESPOSTA_INVALIDA', mensagem: 'Não foi possível registrar sua resposta. Tente de novo.' });
  }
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
    if (sessao.etapa === 'coleta_dados') sessao.etapa = 'conversa';
    return;
  }
  const mandar = (metodo) =>
    requisitar(ROTAS_API.chat.contato(sessao.id), { metodo, corpo: corpoDoContato(contato), cabecalhos: credencial(sessao), etapa: sessao.etapa });

  let dados;
  try {
    dados = await mandar(corrigir ? 'PUT' : 'POST');
  } catch (erro) {
    // O cadastro já tinha sido gravado e só a resposta se perdeu: na segunda vez, o back aceita como correção.
    if (corrigir || erro?.codigo !== 'ETAPA_INVALIDA') throw erro;
    dados = await mandar('PUT');
  }
  atualizarSessao(sessao, dados);
}

/**
 * Manda uma mensagem do cliente ao Humanize.
 * @param {Sessao} sessao
 * @param {string} mensagem
 * @param {object} opcoes
 * @param {string} opcoes.chave  identifica o envio: ao tentar de novo a mesma mensagem, repetir a chave
 * @returns {Promise<{ resposta: string, triagem: Triagem|null }>}  o resto do estado fica na sessão
 * @throws {ErroApi}
 */
export async function enviarMensagem(sessao, mensagem, { chave }) {
  const dados = DADOS_DE_EXEMPLO
    ? await responderExemplo(sessao)
    : await requisitar(ROTAS_API.chat.mensagens(sessao.id), {
        metodo: 'POST',
        corpo: { mensagem },
        cabecalhos: { ...credencial(sessao), 'Idempotency-Key': chave },
        tempoLimite: TEMPO_LIMITE_CHAT_MS,
        etapa: sessao.etapa,
      });

  atualizarSessao(sessao, dados);
  const resposta = lerTexto(dados?.resposta);
  if (!resposta) {
    throw new ErroApi({ status: 502, codigo: 'RESPOSTA_VAZIA', mensagem: 'O Humanize não respondeu. Tente de novo.' });
  }
  return { resposta, triagem: lerTriagem(dados.triagem) };
}

/**
 * Encerra a conversa no back antes do limite, para a solicitação poder ser criada.
 * Depois disso não dá para voltar a conversar: chamar só no envio para a equipe.
 * @param {Sessao} sessao
 * @throws {ErroApi}
 */
export async function encaminhar(sessao) {
  if (sessao.etapa === 'contato') return;
  if (DADOS_DE_EXEMPLO) {
    sessao.etapa = 'contato';
    return;
  }

  const eraRepeticao = sessoesEncaminhadas.has(sessao);
  sessoesEncaminhadas.add(sessao);
  try {
    const dados = await requisitar(ROTAS_API.chat.encaminhar(sessao.id), { metodo: 'POST', cabecalhos: credencial(sessao), etapa: sessao.etapa });
    atualizarSessao(sessao, dados);
  } catch (erro) {
    // Só numa segunda tentativa isto quer dizer "já encaminhada" (a primeira resposta se perdeu).
    if (erro?.codigo !== 'ETAPA_INVALIDA' || !eraRepeticao) throw erro;
    sessao.etapa = 'contato';
  }
}

const sessoesEncaminhadas = new WeakSet();

/**
 * A triagem tem algo para mostrar ao cliente?
 * @param {Triagem|null} triagem
 */
export function triagemTemDados(triagem) {
  if (!triagem) return false;
  const { resumo, necessidade, aplicacao, medidas, local, produtos, pendentes } = triagem;
  return Boolean(resumo || necessidade || aplicacao || medidas || local || produtos.length || pendentes.length);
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

// A lista nova (produto_slugs) vale mais; sem ela, o produto único de antes.
function lerProdutos(valor) {
  const slugs = lerLista(valor.produto_slugs);
  if (slugs.length) return [...new Set(slugs)];
  const unico = lerTexto(valor.produto_slug) || lerTexto(valor.produto_interesse);
  return unico ? [unico] : [];
}

function lerTriagem(valor) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null;
  return {
    resumo: lerTexto(valor.resumo),
    necessidade: lerTexto(valor.necessidade),
    aplicacao: lerTexto(valor.aplicacao),
    produtos: lerProdutos(valor),
    produtoNome: lerTexto(valor.produto_interesse),
    medidas: lerTexto(valor.medidas_informadas),
    local: lerTexto(valor.local),
    circulacao: lerTexto(valor.circulacao),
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
async function responderExemplo(sessao) {
  if (!exemplo) {
    const resposta = await fetch(DADOS.exemploChat);
    if (!resposta.ok) throw new ErroApi({ status: 0, codigo: 'SEM_EXEMPLO', mensagem: 'Arquivo de exemplo não encontrado.' });
    exemplo = await resposta.json();
  }
  const respostas = Array.isArray(exemplo.respostas) ? exemplo.respostas : [];
  if (!respostas.length) throw new ErroApi({ status: 502, codigo: 'SEM_EXEMPLO', mensagem: 'Arquivo de exemplo vazio.' });

  // Uma pausa curta, para ver o "digitando…".
  await new Promise((pronto) => setTimeout(pronto, 900));

  const respondidas = LIMITE_EXEMPLO - sessao.restantes;
  const restantes = sessao.restantes - 1;
  return {
    ...respostas[Math.min(respondidas, respostas.length - 1)],
    etapa: restantes > 0 ? 'conversa' : 'analise',
    mensagens_restantes: restantes,
    conversa_finalizada: restantes <= 0,
  };
}
