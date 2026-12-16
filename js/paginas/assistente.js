// Humanize (pages/assistente.html): Conversa → Análise → Enviado, numa página só.
//   - quem diz a etapa e quantas mensagens restam é o back; a sessão abre junto com a página;
//   - primeiro vem o aviso de privacidade. O campo só abre depois do "Aceito", e só com ele algum dado é pedido
//     ou enviado. Quem recusa vê os contatos da empresa;
//   - o Humanize pede nome e telefone dentro do chat, antes da conversa. As duas respostas vão para a rota
//     de contato do back e não contam nas 8 mensagens. Se o back começar direto na conversa, o contato
//     é pedido, também no chat, quando o cliente manda enviar para a equipe;
//   - a Análise vem quando o cliente aperta "Encerrar conversa" ou quando o back encerra a conversa;
//   - o resumo é a triagem da última resposta da IA (sem nova chamada);
//   - "Continuar conversando" só aparece se o cliente encerrou antes do limite;
//   - "Enviar para a equipe" envia direto quando o contato já foi informado;
//   - falha da IA, 429 ou conversa vencida: o cliente pode enviar o contato para a equipe mesmo assim;
//   - os produtos sugeridos só aparecem se existirem no catálogo;
//   - o "sob medida" da IA não aparece para o cliente: quem decide é a equipe.
// Nesta página a conversa fica só na memória. No back, some no envio ou quando a sessão vence.

import { novaChave } from '../api/cliente.js';
import { criarSessao, registrarConsentimento, enviarContato, enviarMensagem, encaminhar, triagemTemDados } from '../api/chat.js';
import { criarSolicitacao } from '../api/solicitacoes.js';
import { obterCatalogo } from '../api/catalogo.js';
import { enderecoDoProduto } from '../componentes/cartao-produto.js';
import { criarMensagem, criarDigitando } from '../componentes/mensagem-chat.js';
import { mostrarAlerta, limparAlerta, mostrarAviso } from '../componentes/alerta.js';
import { criar, definirTexto, limpar } from '../utils/dom.js';
import { formatarTelefone, descreverCirculacao } from '../utils/formatar.js';
import { marcarErro, limparErro, lerNome, numerosDoTelefone, separarTelefone, telefoneValido } from '../utils/validar.js';

const LIMITE_MENSAGENS = 8; // mensagens por conversa, até o back dizer quantas são
const ORDEM = ['conversa', 'analise', 'enviado'];

const TITULOS = {
  conversa: ['Vamos entender o que sua obra precisa.', 'Descreva com suas palavras. Não precisa saber o nome técnico do produto.'],
  analiseComProduto: ['Encontramos uma possível opção.', 'Com base no que você descreveu, este produto pode ser um ponto de partida.'],
  analiseComProdutos: ['Encontramos algumas opções.', 'Com base no que você descreveu, estes produtos podem ser um ponto de partida.'],
  // A tela não promete correção; quem confirma os detalhes é o vendedor.
  analise: ['Veja o que entendemos.', 'Este é o resumo que vai para a equipe. O vendedor confirma os detalhes com você pelo WhatsApp.'],
  enviado: ['Tudo certo!', 'Sua solicitação já está com a nossa equipe.'],
};

const MENSAGENS = {
  mensagemVazia: 'Escreva sua mensagem.',
  comecoFalhou: 'Não foi possível começar a conversa agora. Tente de novo em instantes ou envie seu contato para a equipe.',
  aceiteFalhou: 'Não foi possível registrar sua resposta agora. Tente de novo em instantes ou envie seu contato para a equipe.',
  contatoFalhou: 'Não foi possível salvar seu contato agora. Tente de novo em instantes ou envie direto para a equipe.',
  correcaoFalhou: 'Não foi possível salvar seus dados agora. Tente de novo.',
  iaFalhou: 'Não foi possível falar com o Humanize agora. Tente de novo em instantes ou envie seu contato para a equipe.',
  conversaFalhou: 'O servidor não conseguiu responder sua mensagem. Tente de novo em instantes ou envie seu contato para a equipe.',
  dadosPessoais: 'O Humanize não aceitou esta mensagem. Escreva de outro jeito, sem dados pessoais, como documento ou endereço.',
  ocupado: 'O Humanize ainda está preparando a resposta anterior. Aguarde um pouco e tente de novo.',
  limite: 'Você chegou ao limite de mensagens. Confira o que entendemos.',
  encerradaPeloBack: 'O Humanize já reuniu as informações para a equipe. Confira o que entendemos.',
  encerradaSemResumo: 'A conversa foi encerrada. Envie seu contato e a equipe continua o atendimento pelo WhatsApp.',
  limiteSemResumo: 'Você chegou ao limite de mensagens. Envie seu contato e a equipe continua o atendimento pelo WhatsApp.',
  sessaoVencida: 'A conversa foi encerrada porque passou do tempo. Envie para a equipe continuar o atendimento pelo WhatsApp.',
  envioFalhou: 'Não foi possível enviar sua solicitação. Confira sua conexão e tente de novo.',
  // O que vai em mensagem_inicial quando não há resumo.
  semResumoLimite: 'O cliente chegou ao limite de mensagens do Humanize antes do resumo.',
  semResumoFalha: 'O Humanize não concluiu a conversa e o cliente enviou o contato para a equipe.',
  enviadoComResumo: 'Um vendedor da ECOCAIXAS vai conferir o resumo e continuar o atendimento pelo WhatsApp no número informado.',
  enviadoSemResumo: 'Um vendedor da ECOCAIXAS vai continuar o atendimento pelo WhatsApp no número informado.',
};

// O que o Humanize diz no aceite e para pegar o contato (o aviso de privacidade está no HTML).
const FALAS = {
  aceite: 'Você concorda em continuar?', // só se o back não mandar a pergunta
  recusa: 'Tudo bem. Nenhum dado seu foi pedido, e a conversa termina aqui.',
  nome: 'Perfeito! Para começarmos, qual é o seu nome?',
  nomeDeNovo: 'Não consegui identificar seu nome. Pode escrever só o nome, por favor?',
  telefone: (nome) => `Obrigado, ${nome}! Qual é o seu telefone com DDD? É por ele que a equipe continua o atendimento no WhatsApp.`,
  telefoneDeNovo: 'Não consegui identificar o telefone. Escreva com DDD, como (31) 99999-0000.',
  comecarSemContato: 'Perfeito! Conte o que você precisa resolver na sua obra. Vou organizar as informações para a nossa equipe.',
  contatoParaEnviar: 'Para a equipe responder você, preciso de mais dois dados. Qual é o seu nome?',
  enviando: 'Obrigado! Vou enviar sua solicitação para a equipe.',
  comecar: 'Anotado! Agora conte o que você precisa resolver na sua obra. Vou organizar as informações para a nossa equipe.',
  corrigir: 'Vamos corrigir seus dados. Qual é o seu nome?',
  corrigido: 'Pronto, seus dados foram corrigidos.',
  mantido: 'Tudo bem, seus dados continuam como estavam.',
};

// Texto de ajuda embaixo do campo, conforme a pergunta.
const AJUDAS = {
  aceite: 'Para escrever, responda primeiro se você aceita o aviso acima.',
  nome: 'Usamos nome e telefone só para a equipe responder você. A conversa não fica guardada, só o resumo.',
  telefone: 'Com DDD, como (31) 99999-0000.',
  conversa: 'Se souber, inclua: uso, medidas aproximadas, local de instalação e se passa carro.',
};

const $ = (seletor) => document.querySelector(seletor);

const tela = {
  titulo: $('[data-titulo]'),
  subtitulo: $('[data-subtitulo]'),
  etapas: [...document.querySelectorAll('[data-etapa]')],
  paineis: Object.fromEntries(ORDEM.map((etapa) => [etapa, $(`[data-painel="${etapa}"]`)])),
  // Conversa
  mensagens: $('[data-mensagens]'),
  perguntaAceite: $('[data-pergunta-aceite]'),
  perguntaAceiteTexto: $('[data-pergunta-aceite-texto]'),
  opcoes: $('[data-opcoes]'),
  botaoAceitar: $('[data-aceitar]'),
  botaoRecusar: $('[data-recusar]'),
  recusa: $('[data-recusa]'),
  formChat: $('[data-form-chat]'),
  campoMensagem: $('#mensagem'),
  ajuda: $('#mensagem-ajuda'),
  alertaChat: $('[data-alerta-chat]'),
  contador: $('[data-contador]'),
  botaoEnviar: $('[data-enviar]'),
  botaoEncerrar: $('[data-encerrar]'),
  // Análise
  modeloProduto: $('[data-produto]'),
  blocoEntendemos: $('[data-bloco-entendemos]'),
  entendemos: $('[data-entendemos]'),
  blocoPendentes: $('[data-bloco-pendentes]'),
  pendentes: $('[data-pendentes]'),
  alertaAnalise: $('[data-alerta-analise]'),
  botaoEnviarEquipe: $('[data-enviar-equipe]'),
  botaoContinuar: $('[data-continuar]'),
  // Contato informado (Conversa e Análise)
  dados: $('[data-dados]'),
  dadosTexto: $('[data-dados-texto]'),
  botaoCorrigir: $('[data-corrigir]'),
  // Enviado
  enviadoTexto: $('[data-enviado-texto]'),
  numero: $('[data-numero]'),
  numeroTexto: $('[data-numero-texto]'),
  resumoEnviado: $('[data-resumo-enviado]'),
  resumoTexto: $('[data-resumo-texto]'),
};

const estado = {
  etapa: 'conversa',
  pergunta: 'aceite',     // o que o Humanize espera: 'aceite' | 'nome' | 'telefone' | null (null = conversa com a IA)
  consentimento: false,   // o cliente apertou "Aceito"
  nome: '',               // nome já respondido, até o telefone chegar
  sessao: null,           // sessão da conversa no back (null = não abriu ou venceu)
  contato: null,          // { nome, telefone } já informado
  corrigindo: null,       // de onde veio o "Corrigir dados": 'conversa' | 'analise' | null
  enviarDepois: false,    // o contato está sendo pedido para concluir o envio
  mensagensCliente: 0,    // respondidas pela IA
  limite: LIMITE_MENSAGENS, // o back informa ao abrir a sessão
  conversaAberta: true,   // false = o back não aceita mais mensagens
  triagem: null,          // última triagem com dados
  produtos: [],           // produtos do catálogo que batem com a triagem
  aplicacao: null,        // nome da aplicação da triagem, se existir no catálogo
  catalogoConferido: false, // produtos e aplicação da triagem atual já foram procurados
  origem: null,           // por que saiu da conversa: 'resumo' | 'limite' | 'falha-ia'
  oferta: null,           // opções do alerta com o botão de enviar o contato (ver oferecerEnvio)
  envioMensagem: null,    // { texto, chave }: tentar de novo a mesma mensagem repete a chave
  envioSolicitacao: null, // { dados, chave }: idem para a solicitação
  ocupado: false,
  recomecando: false,     // o cliente pediu uma conversa nova: sai sem a pergunta do navegador
};

iniciar();

function iniciar() {
  if (!tela.formChat || !tela.mensagens) return;

  // ---------- Aviso de privacidade ----------
  tela.botaoAceitar.addEventListener('click', aceitar);
  tela.botaoRecusar.addEventListener('click', recusar);

  // ---------- Conversa ----------
  tela.formChat.addEventListener('submit', (evento) => {
    evento.preventDefault();
    enviar();
  });

  // Enter envia; Shift + Enter pula linha.
  tela.campoMensagem.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter' && !evento.shiftKey && !evento.isComposing) {
      evento.preventDefault();
      tela.formChat.requestSubmit();
    }
  });
  tela.campoMensagem.addEventListener('input', () => {
    if (tela.campoMensagem.getAttribute('aria-invalid') === 'true') limparErro(tela.campoMensagem);
  });

  tela.botaoEncerrar.addEventListener('click', () => {
    if (estado.ocupado || !triagemTemDados(estado.triagem)) return;
    estado.origem = 'resumo';
    abrirAnalise();
  });

  // ---------- Análise ----------
  tela.botaoEnviarEquipe.addEventListener('click', () => enviarParaEquipe(tela.botaoEnviarEquipe, tela.alertaAnalise));

  tela.botaoContinuar.addEventListener('click', () => {
    if (estado.ocupado) return;
    estado.origem = null;
    limparAlerta(tela.alertaAnalise);
    irPara('conversa');
    tela.campoMensagem.focus();
  });

  // ---------- Corrigir nome e telefone (no próprio chat) ----------
  tela.botaoCorrigir.addEventListener('click', () => {
    if (estado.ocupado) return;
    if (estado.corrigindo) terminarCorrecao(FALAS.mantido);
    else comecarCorrecao();
  });

  // ---------- Não perder a conversa ----------
  // B: com a conversa em andamento, o navegador pergunta antes de sair (recarregar, fechar,
  //    links do cabeçalho e do rodapé). O texto do aviso é o padrão do navegador.
  window.addEventListener('beforeunload', (evento) => {
    if (!conversaEmAndamento()) return;
    evento.preventDefault();
    evento.returnValue = ''; // navegadores mais antigos
  });

  // C: "Fale com o Humanize" do cabeçalho, já nesta página, não recarrega durante a conversa:
  //    só volta ao topo da etapa atual.
  const botaoCabecalho = document.querySelector('[data-cabecalho] a[aria-current="page"]');
  botaoCabecalho?.addEventListener('click', (evento) => {
    if (!conversaEmAndamento()) return;
    evento.preventDefault();
    tela.titulo.focus();
  });

  perguntarAceite();
}

async function abrirSessao() {
  estado.sessao = await criarSessao();
  if (estado.sessao.restantes) estado.limite = estado.sessao.restantes;
}

/** Há conversa (ou resumo) que ainda não foi enviada? Depois do envio, a conversa sai da memória. */
function conversaEmAndamento() {
  return !estado.recomecando && estado.etapa !== 'enviado' && (estado.mensagensCliente > 0 || Boolean(estado.contato));
}

// ===========================================================================
// Aviso de privacidade
// ===========================================================================

/** Abre a sessão e mostra a pergunta do back com os dois botões. Se não abrir, o "Aceito" tenta de novo. */
async function perguntarAceite() {
  esperar('aceite');
  const digitando = criarDigitando();
  tela.mensagens.append(digitando);
  try {
    await abrirSessao();
  } catch {
    estado.sessao = null;
  }
  digitando.remove();

  // O Humanize já se apresentou no balão de cima: o "Olá!" do back sairia repetido.
  const pergunta = estado.sessao?.aviso?.replace(/^olá\s*[!,.]\s*/i, '');
  definirTexto(tela.perguntaAceiteTexto, pergunta || FALAS.aceite);
  tela.perguntaAceite.hidden = false;
  tela.opcoes.hidden = false;
  rolarConversa();
}

/**
 * Registra o aceite que o cliente já deu. Se a sessão venceu, não abriu ou já passou do aviso
 * (a resposta anterior se perdeu), abre outra e registra nela: até aqui não há nada a perder.
 */
async function registrarAceite() {
  if (estado.sessao) {
    try {
      await registrarConsentimento(estado.sessao, true);
      return;
    } catch (erro) {
      if (erro?.status !== 401 && erro?.codigo !== 'ETAPA_INVALIDA') throw erro;
      estado.sessao = null;
    }
  }
  await abrirSessao();
  await registrarConsentimento(estado.sessao, true);
}

async function aceitar() {
  if (estado.ocupado || estado.pergunta !== 'aceite') return;
  limparAlerta(tela.alertaChat);
  tela.opcoes.hidden = true;
  const resposta = criarMensagem('cliente', tela.botaoAceitar.textContent);
  const digitando = criarDigitando();
  tela.mensagens.append(resposta, digitando);
  rolarConversa();
  mudarOcupado(true);

  let falha = null;
  try {
    await registrarAceite();
  } catch (erro) {
    falha = erro || {};
  }
  digitando.remove();
  mudarOcupado(false);

  if (falha) {
    resposta.remove();
    tela.opcoes.hidden = false;
    estado.origem = 'falha-ia';
    const usarDoErro = [0, 429].includes(falha.status) && falha.mensagem;
    oferecerEnvio({
      mensagem: usarDoErro || (estado.sessao ? MENSAGENS.aceiteFalhou : MENSAGENS.comecoFalhou),
      semConversa: true,
    });
    tela.botaoAceitar.focus();
    return;
  }

  estado.consentimento = true;
  estado.origem = null;
  if (estado.sessao.etapa === 'conversa') {
    falar(FALAS.comecarSemContato);
    esperar(null);
  } else {
    falar(FALAS.nome);
    esperar('nome');
  }
  tela.campoMensagem.focus();
}

async function recusar() {
  if (estado.ocupado || estado.pergunta !== 'aceite') return;
  const { sessao } = estado;
  estado.consentimento = false;
  estado.conversaAberta = false;
  estado.sessao = null;
  estado.oferta = null;
  limparAlerta(tela.alertaChat);
  tela.opcoes.hidden = true;
  tela.mensagens.append(criarMensagem('cliente', tela.botaoRecusar.textContent));
  falar(FALAS.recusa);
  tela.formChat.hidden = true;
  tela.recusa.hidden = false;
  tela.titulo.focus();

  // Se o registro falhar, o efeito é o mesmo: a sessão não tem dado nenhum e vence sozinha no back.
  if (sessao) await registrarConsentimento(sessao, false).catch(() => {});
}

// ===========================================================================
// Etapas
// ===========================================================================

/**
 * Mostra uma etapa: troca o painel, o título, o subtítulo e o indicador.
 * @param {'conversa'|'analise'|'enviado'} etapa
 * @param {{ focar?: boolean }} [opcoes]  leva o foco ao título (padrão: sim)
 */
function irPara(etapa, { focar = true } = {}) {
  estado.etapa = etapa;

  for (const [nome, painel] of Object.entries(tela.paineis)) painel.hidden = nome !== etapa;

  let nomeDoTitulo = etapa;
  if (etapa === 'analise' && estado.produtos.length) nomeDoTitulo = estado.produtos.length > 1 ? 'analiseComProdutos' : 'analiseComProduto';
  const [titulo, subtitulo] = TITULOS[nomeDoTitulo];
  definirTexto(tela.titulo, titulo);
  definirTexto(tela.subtitulo, subtitulo);

  atualizarIndicador();

  tela.dados.hidden = etapa === 'enviado' || !estado.contato;

  // O foco vai ao título novo: quem usa leitor de tela ouve a etapa; a página sobe até ele.
  if (focar) tela.titulo.focus();
}

function atualizarIndicador() {
  const atual = ORDEM.indexOf(estado.etapa);
  for (const item of tela.etapas) {
    const etapa = item.dataset.etapa;
    const posicao = ORDEM.indexOf(etapa);
    const feita = posicao < atual && (etapa !== 'analise' || triagemTemDados(estado.triagem));
    const situacao = item.querySelector('[data-situacao]');

    item.classList.toggle('etapa-feita', feita);
    if (posicao === atual) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
    if (situacao) definirTexto(situacao, posicao === atual ? ', etapa atual' : feita ? ', concluída' : '');
  }
}

// ===========================================================================
// Conversa
// ===========================================================================

function atualizarContador() {
  definirTexto(tela.contador, `${estado.mensagensCliente} de ${estado.limite} mensagens usadas`);
  // "Encerrar conversa" só depois de a IA ter montado algum resumo.
  tela.botaoEncerrar.hidden = Boolean(estado.pergunta) || !triagemTemDados(estado.triagem);
  tela.contador.hidden = Boolean(estado.pergunta);
}

/** Aceita texto: a conversa está aberta ou o Humanize espera o nome ou o telefone. Antes do aceite, nunca. */
function podeEscrever() {
  if (estado.pergunta === 'aceite') return false;
  return estado.conversaAberta || Boolean(estado.pergunta);
}

function mudarOcupado(ocupado) {
  estado.ocupado = ocupado;
  tela.botaoEnviar.disabled = ocupado || !podeEscrever();
  tela.botaoEncerrar.disabled = ocupado;
  tela.mensagens.setAttribute('aria-busy', String(ocupado));
}

function rolarConversa() {
  tela.mensagens.scrollTop = tela.mensagens.scrollHeight;
}

async function enviar() {
  if (estado.ocupado || !podeEscrever()) return;

  const texto = tela.campoMensagem.value.trim();
  limparAlerta(tela.alertaChat);
  if (!estado.pergunta) estado.oferta = null;
  if (!texto) {
    marcarErro(tela.campoMensagem, MENSAGENS.mensagemVazia);
    tela.campoMensagem.focus();
    return;
  }
  limparErro(tela.campoMensagem);

  // Nome e telefone são tratados aqui; só a conversa vai para a IA.
  if (estado.pergunta) {
    await responderContato(texto);
    return;
  }

  const balaoCliente = criarMensagem('cliente', texto);
  const digitando = criarDigitando();
  tela.mensagens.append(balaoCliente, digitando);
  tela.campoMensagem.value = '';
  rolarConversa();
  mudarOcupado(true);

  // A mesma mensagem, ao tentar de novo, leva a mesma chave: o back não conta duas vezes.
  if (estado.envioMensagem?.texto !== texto) estado.envioMensagem = { texto, chave: novaChave() };

  const { sessao } = estado;
  let resultado = null;
  try {
    resultado = await enviarMensagem(sessao, texto, { chave: estado.envioMensagem.chave });
  } catch (erro) {
    digitando.remove();
    balaoCliente.remove();
    tela.campoMensagem.value = texto; // a mensagem volta para o campo, para tentar de novo
    mudarOcupado(false);
    tratarErroDaConversa(erro);
    return;
  }

  digitando.remove();
  estado.envioMensagem = null;
  // Conversa encerrada volta com 0 restantes, mesmo antes do limite: aí só esta mensagem entra na conta.
  const contaDoBack = !sessao.finalizada && sessao.restantes !== null;
  const antesDoLimite = estado.mensagensCliente + 1 < estado.limite;
  estado.mensagensCliente = contaDoBack ? estado.limite - sessao.restantes : estado.mensagensCliente + 1;
  if (triagemTemDados(resultado.triagem)) {
    estado.triagem = resultado.triagem;
    estado.catalogoConferido = false;
  }
  tela.mensagens.append(criarMensagem('ia', resultado.resposta));
  rolarConversa();

  const acabou = sessao.finalizada;
  if (acabou) fecharConversa();
  mudarOcupado(false);
  atualizarContador();

  if (acabou) {
    await mostrarFimDaConversa(antesDoLimite);
    return;
  }

  tela.campoMensagem.focus();
}

/** O back encerrou: o resumo vem sozinho. Sem resumo, o cliente envia o contato daqui mesmo. */
async function mostrarFimDaConversa(antesDoLimite) {
  estado.origem = 'limite';
  if (triagemTemDados(estado.triagem)) {
    await abrirAnalise();
    mostrarAviso(antesDoLimite ? MENSAGENS.encerradaPeloBack : MENSAGENS.limite);
  } else {
    oferecerEnvio({ mensagem: antesDoLimite ? MENSAGENS.encerradaSemResumo : MENSAGENS.limiteSemResumo, tipo: 'info' });
  }
}

/** O back não aceita mais mensagens: o campo e o botão ficam desativados. */
function fecharConversa() {
  estado.conversaAberta = false;
  tela.campoMensagem.disabled = true;
  tela.botaoEnviar.disabled = true;
}

function tratarErroDaConversa(erro) {
  if (erro?.codigo === 'DADOS_PESSOAIS') {
    mostrarAlerta(tela.alertaChat, { mensagem: MENSAGENS.dadosPessoais });
  } else if (erro?.codigo === 'CHAT_OCUPADO') {
    mostrarAlerta(tela.alertaChat, { tipo: 'info', mensagem: MENSAGENS.ocupado });
  } else if (['IDEMPOTENCIA_INVALIDA', 'IDEMPOTENCIA_CONFLITO', 'PROCESSAMENTO_EXPIRADO'].includes(erro?.codigo)) {
    if (erro.codigo !== 'PROCESSAMENTO_EXPIRADO') estado.envioMensagem = null; // a próxima tentativa leva outra chave
    mostrarAlerta(tela.alertaChat, { mensagem: erro.mensagem });
  } else if (erro?.codigo === 'LIMITE_CHAT' || erro?.codigo === 'ETAPA_INVALIDA') {
    // O back já tinha encerrado a conversa (a resposta que avisava se perdeu).
    tela.campoMensagem.value = '';
    fecharConversa();
    mostrarFimDaConversa(erro.codigo === 'ETAPA_INVALIDA');
    return;
  } else if (erro?.status === 401) {
    // A sessão venceu no back: o resumo que já veio vai em texto, junto com o contato.
    estado.sessao = null;
    estado.origem = 'falha-ia';
    tela.campoMensagem.value = '';
    fecharConversa();
    oferecerEnvio({ mensagem: MENSAGENS.sessaoVencida, tipo: 'info', recomecar: true });
    return;
  } else {
    estado.origem = 'falha-ia';
    const noLimite = erro?.status === 429;
    let mensagem = MENSAGENS.iaFalhou;
    if (noLimite) mensagem = MENSAGENS.limiteSemResumo;
    else if (erro?.status === 0) mensagem = erro.mensagem;
    else if (erro?.status === 500) mensagem = MENSAGENS.conversaFalhou;
    oferecerEnvio({ mensagem, tipo: noLimite ? 'info' : 'erro' });
  }
  tela.campoMensagem.focus();
}

/**
 * Alerta na conversa com o botão "Enviar meu contato para a equipe".
 * @param {object} oferta
 * @param {string} oferta.mensagem
 * @param {'erro'|'info'} [oferta.tipo]
 * @param {boolean} [oferta.recomecar]  inclui o botão "Começar nova conversa" (a sessão não serve mais)
 * @param {{ nome: string, telefone: string }} [oferta.contato]  contato que o back não gravou: vai direto, sem sessão
 * @param {boolean} [oferta.semConversa]  o aceite não pôde ser registrado na sessão: pede o contato e envia sem ela
 */
function oferecerEnvio(oferta) {
  const { mensagem, tipo = 'erro', recomecar = false, contato = null, semConversa = false } = oferta;
  estado.oferta = oferta;
  const alerta = mostrarAlerta(tela.alertaChat, { tipo, mensagem });
  const botao = criar('button', {
    classe: 'botao botao-secundario botao-pequeno alerta-acao',
    texto: 'Enviar meu contato para a equipe',
    atributos: { type: 'button' },
  });
  botao.addEventListener('click', () => {
    if (contato && !estado.ocupado) {
      estado.contato = contato;
      estado.sessao = null;
    }
    if (semConversa && !estado.ocupado) {
      // Só aparece depois de o cliente apertar "Aceito": o aceite vai junto com a solicitação.
      estado.consentimento = true;
      estado.sessao = null;
      tela.mensagens.append(criarMensagem('cliente', tela.botaoAceitar.textContent));
    }
    enviarParaEquipe(botao, null);
  });

  let botaoRecomecar = null;
  if (recomecar) {
    botaoRecomecar = criar('button', {
      classe: 'botao botao-secundario botao-pequeno alerta-acao',
      texto: 'Começar nova conversa',
      atributos: { type: 'button' },
    });
    botaoRecomecar.addEventListener('click', () => {
      if (estado.ocupado) return;
      estado.recomecando = true;
      window.location.reload();
    });
  }
  alerta.querySelector('.alerta-texto').append(criar('div', { classe: 'alerta-acoes' }, [botao, botaoRecomecar]));
}

// ===========================================================================
// Análise
// ===========================================================================

// Compara nomes sem acento, maiúsculas e espaços a mais (mesma regra do painel).
function chave(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Procura no catálogo os produtos sugeridos e a aplicação da triagem. O que não existe lá fica de fora.
 * Uma vez por triagem: o texto do envio precisa ser igual ao tentar de novo.
 */
async function conferirNoCatalogo() {
  if (estado.catalogoConferido) return;
  Object.assign(estado, await acharNoCatalogo(estado.triagem), { catalogoConferido: true });
}

async function acharNoCatalogo(triagem) {
  if (!triagem?.produtos.length && !triagem?.aplicacao) return { produtos: [], aplicacao: null };
  try {
    const { produtos, aplicacoes } = await obterCatalogo();
    const achados = triagem.produtos.map((sugerido) => {
      const procurado = chave(sugerido);
      return produtos.find((produto) => chave(produto.slug) === procurado || chave(produto.nome) === procurado);
    });
    return {
      produtos: [...new Set(achados.filter(Boolean))],
      aplicacao: aplicacoes.find(({ slug }) => slug === triagem.aplicacao)?.nome || null,
    };
  } catch {
    return { produtos: [], aplicacao: null }; // sem catálogo, a Análise mostra só o resumo
  }
}

async function abrirAnalise() {
  const triagem = estado.triagem;
  await conferirNoCatalogo();

  montarProdutos(estado.produtos);

  const circulacao = triagem.circulacao === 'desconhecida' ? null : descreverCirculacao(triagem.circulacao);
  const entendemos = [
    triagem.resumo,
    triagem.necessidade !== triagem.resumo ? triagem.necessidade : null,
    estado.aplicacao ? `Aplicação: ${estado.aplicacao}` : null,
    triagem.medidas ? `Medidas informadas: ${triagem.medidas}` : null,
    triagem.local ? `Local: ${triagem.local}` : null,
    circulacao ? `Circulação: ${circulacao}` : null,
  ].filter(Boolean);
  preencherLista(tela.entendemos, entendemos);
  tela.blocoEntendemos.hidden = !entendemos.length;

  preencherLista(tela.pendentes, triagem.pendentes);
  tela.blocoPendentes.hidden = !triagem.pendentes.length;

  // Só quem encerrou antes do limite pode voltar a conversar.
  tela.botaoContinuar.hidden = !(estado.origem === 'resumo' && estado.conversaAberta);

  irPara('analise');
}

function montarProdutos(produtos) {
  for (const anterior of tela.paineis.analise.querySelectorAll('[data-produto-sugerido]')) anterior.remove();
  tela.modeloProduto.before(...produtos.map((produto) => cartaoDoProduto(produto, produtos.length > 1)));
}

function cartaoDoProduto(produto, menor) {
  const cartao = tela.modeloProduto.cloneNode(true);
  const parte = (nome) => cartao.querySelector(`[data-produto-${nome}]`);
  cartao.removeAttribute('data-produto');
  cartao.setAttribute('data-produto-sugerido', '');
  cartao.classList.toggle('analise-produto-menor', menor);
  cartao.hidden = false;

  const foto = produto.fotos?.[0];
  parte('foto').replaceChildren(
    foto
      ? criar('img', { atributos: { src: foto, alt: '', decoding: 'async' } })
      : criar('div', { classe: 'foto-vazia', texto: `Foto: ${produto.nome}` }),
  );
  definirTexto(parte('nome'), produto.nome);
  definirTexto(parte('descricao'), produto.descricao || '');
  parte('descricao').hidden = !produto.descricao;
  parte('link').setAttribute('href', enderecoDoProduto(produto.slug));
  return cartao;
}

function preencherLista(lista, itens) {
  limpar(lista);
  for (const item of itens) lista.append(criar('li', { texto: item }));
}

// ===========================================================================
// Contato (nome e telefone, dentro do chat)
// ===========================================================================

function falar(texto) {
  tela.mensagens.append(criarMensagem('ia', texto));
  rolarConversa();
}

/** Muda o que o Humanize espera receber: ajuda, teclado do celular, contador e botões. */
function esperar(pergunta) {
  estado.pergunta = pergunta;
  if (pergunta !== 'aceite') tela.opcoes.hidden = true;
  definirTexto(tela.ajuda, AJUDAS[pergunta || 'conversa']);
  tela.campoMensagem.setAttribute('inputmode', pergunta === 'telefone' ? 'tel' : 'text');
  tela.campoMensagem.disabled = !podeEscrever();
  tela.botaoEnviar.disabled = !podeEscrever();
  definirTexto(tela.botaoCorrigir, estado.corrigindo ? 'Manter como estava' : 'Corrigir dados');
  atualizarContador();
}

/** O cliente respondeu o nome ou o telefone (ou os dois juntos). */
async function responderContato(texto) {
  tela.mensagens.append(criarMensagem('cliente', texto));
  tela.campoMensagem.value = '';
  rolarConversa();

  const { telefone, resto } = separarTelefone(texto);

  if (estado.pergunta === 'nome') {
    const nome = lerNome(resto);
    if (!nome) {
      falar(FALAS.nomeDeNovo);
      return;
    }
    estado.nome = nome;
    if (!telefone) {
      falar(FALAS.telefone(nome));
      esperar('telefone');
      return;
    }
    esperar('telefone');
  }

  if (!telefoneValido(telefone)) {
    falar(FALAS.telefoneDeNovo);
    return;
  }
  await salvarContato({ nome: estado.nome, telefone: numerosDoTelefone(telefone) });
}

/** Manda o contato para a sessão. Se ela venceu antes de a conversa começar, abre outra, com o aceite já dado. */
async function gravarContato(contato, corrigir) {
  const antesDaConversa = !corrigir && !estado.enviarDepois;
  if (!estado.sessao && antesDaConversa) await registrarAceite();
  // Sem sessão (venceu), o contato fica só aqui: o envio final manda direto.
  if (!estado.sessao) return;
  try {
    await enviarContato(estado.sessao, contato, { corrigir });
  } catch (erro) {
    if (erro?.status !== 401 || !antesDaConversa) throw erro;
    estado.sessao = null;
    await registrarAceite();
    await enviarContato(estado.sessao, contato);
  }
}

/** Grava o contato no back: abre a conversa, corrige os dados ou conclui o envio. */
async function salvarContato(contato) {
  const corrigir = Boolean(estado.corrigindo);
  const digitando = criarDigitando();
  tela.mensagens.append(digitando);
  rolarConversa();
  mudarOcupado(true);
  tela.botaoCorrigir.disabled = true;

  let falha = null;
  try {
    await gravarContato(contato, corrigir);
  } catch (erro) {
    falha = erro || {};
  }

  digitando.remove();
  mudarOcupado(false);
  tela.botaoCorrigir.disabled = false;

  if (falha?.status === 401 && (corrigir || estado.enviarDepois)) {
    // A conversa venceu: o contato novo segue direto com a solicitação.
    estado.sessao = null;
    estado.origem = 'falha-ia';
    estado.conversaAberta = false;
    estado.oferta = { mensagem: MENSAGENS.sessaoVencida, tipo: 'info', recomecar: true };
    falha = null;
  }

  if (falha) {
    if (falha.codigo === 'CONTATO_INVALIDO' || falha.campos?.some(({ campo }) => campo === 'telefone')) {
      falar(FALAS.telefoneDeNovo);
    } else {
      // O telefone volta para o campo: é só enviar de novo.
      tela.mensagens.lastElementChild.remove();
      tela.campoMensagem.value = formatarTelefone(contato.telefone);
      const usarDoErro = [0, 429].includes(falha.status) && falha.mensagem;
      if (corrigir) {
        mostrarAlerta(tela.alertaChat, { mensagem: usarDoErro || MENSAGENS.correcaoFalhou });
      } else {
        // O atendimento não para: dá para tentar de novo ou mandar o contato direto, sem a conversa.
        if (!estado.enviarDepois) estado.origem = 'falha-ia';
        oferecerEnvio({ mensagem: usarDoErro || MENSAGENS.contatoFalhou, contato });
      }
    }
    tela.campoMensagem.focus();
    return;
  }

  estado.contato = contato;
  definirTexto(tela.dadosTexto, `${contato.nome} · ${formatarTelefone(contato.telefone)}`);
  tela.dados.hidden = false;

  if (corrigir) {
    terminarCorrecao(FALAS.corrigido);
    return;
  }

  estado.oferta = null;
  if (estado.enviarDepois) {
    estado.enviarDepois = false;
    falar(FALAS.enviando);
    esperar(null);
    await enviarParaEquipe(tela.botaoEnviar, null);
    return;
  }
  if (estado.sessao?.restantes) estado.limite = estado.mensagensCliente + estado.sessao.restantes;
  falar(FALAS.comecar);
  esperar(null);
  tela.campoMensagem.focus();
}

/**
 * O cliente quer enviar, mas ainda não deu o contato (o back começou direto na conversa):
 * encerra a conversa no back e pede nome e telefone aqui. O envio segue sozinho depois das respostas.
 */
async function pedirContatoParaEnviar(botao, alvoDoErro) {
  mudarOcupado(true);
  botao.disabled = true;
  let falha = null;
  try {
    if (estado.sessao) await encaminhar(estado.sessao);
  } catch (erro) {
    if (erro?.status === 401) estado.sessao = null;
    else falha = erro || {};
  }
  mudarOcupado(false);
  botao.disabled = false;

  if (falha) {
    if (alvoDoErro) mostrarAlerta(alvoDoErro, { mensagem: MENSAGENS.envioFalhou });
    else oferecerEnvio({ mensagem: MENSAGENS.envioFalhou });
    return;
  }

  fecharConversa();
  estado.enviarDepois = true;
  estado.oferta = null;
  limparAlerta(tela.alertaChat);
  if (estado.etapa !== 'conversa') irPara('conversa', { focar: false });
  falar(FALAS.contatoParaEnviar);
  esperar('nome');
  tela.campoMensagem.value = '';
  tela.campoMensagem.focus();
}

function comecarCorrecao() {
  estado.corrigindo = estado.etapa;
  limparAlerta(tela.alertaChat);
  if (estado.etapa !== 'conversa') irPara('conversa', { focar: false });
  falar(FALAS.corrigir);
  esperar('nome');
  tela.campoMensagem.value = '';
  tela.campoMensagem.focus();
}

/** Volta para onde o cliente estava antes de "Corrigir dados". */
function terminarCorrecao(fala) {
  const volta = estado.corrigindo;
  estado.corrigindo = null;
  tela.campoMensagem.value = '';
  limparErro(tela.campoMensagem);
  limparAlerta(tela.alertaChat);
  falar(fala);
  esperar(null);

  if (volta === 'analise') {
    if (!estado.conversaAberta) tela.botaoContinuar.hidden = true;
    irPara('analise');
    mostrarAviso(fala);
    return;
  }
  if (estado.oferta) oferecerEnvio(estado.oferta);
  if (estado.conversaAberta) tela.campoMensagem.focus();
  else tela.titulo.focus();
}

// ===========================================================================
// Envio para a equipe
// ===========================================================================

/** Nomes dos produtos sugeridos: os do catálogo; sem ele, o que a triagem trouxe. */
function nomesDosProdutos() {
  if (estado.produtos.length) return estado.produtos.map(({ nome }) => nome);
  const { produtos, produtoNome } = estado.triagem;
  return produtos.length === 1 && produtoNome ? [produtoNome] : produtos;
}

/**
 * Texto da mensagem_inicial, para quando não há sessão (o resumo, em linhas) ou a conversa não gerou resumo.
 * Com sessão e triagem, o back usa a que ele guardou: nada montado aqui é enviado.
 */
function montarMensagemInicial() {
  const triagem = estado.triagem;
  if (estado.sessao && triagem) return null;
  if (!triagemTemDados(triagem)) {
    return estado.origem === 'falha-ia' ? MENSAGENS.semResumoFalha : MENSAGENS.semResumoLimite;
  }
  const linhas = ['Resumo do Humanize (gerado por IA, conferir):'];
  if (triagem.resumo) linhas.push(triagem.resumo);
  if (triagem.necessidade) linhas.push(`Necessidade: ${triagem.necessidade}`);
  if (triagem.produtos.length) linhas.push(`Produtos de interesse: ${nomesDosProdutos().join('; ')}`);
  if (triagem.medidas) linhas.push(`Medidas informadas: ${triagem.medidas}`);
  if (triagem.local) linhas.push(`Local: ${triagem.local}`);
  if (triagem.pendentes.length) linhas.push(`Precisa de confirmação: ${triagem.pendentes.join('; ')}`);
  return linhas.join('\n').slice(0, 3000);
}

/** Resumo de uma linha mostrado no "Enviado". */
function resumoCurto() {
  const triagem = estado.triagem;
  if (!triagemTemDados(triagem)) return null;
  const partes = [triagem.necessidade || triagem.resumo, triagem.medidas];
  const nomes = nomesDosProdutos();
  if (nomes.length) partes.push(`${nomes.length > 1 ? 'produtos' : 'produto'} de interesse: ${nomes.join(', ')}`);
  return partes.filter(Boolean).join(' · ') || null;
}

/**
 * Envia a solicitação. Sem o contato, pede nome e telefone antes.
 * @param {HTMLButtonElement} botao   o botão apertado (fica desativado durante o envio)
 * @param {Element|null} alvoDoErro   onde mostrar o erro; null = na conversa, com o botão para tentar de novo
 */
async function enviarParaEquipe(botao, alvoDoErro) {
  if (estado.ocupado) return;
  if (alvoDoErro) limparAlerta(alvoDoErro);
  if (!estado.contato) {
    await pedirContatoParaEnviar(botao, alvoDoErro);
    return;
  }

  const partes = [...botao.childNodes];

  mudarOcupado(true);
  botao.disabled = true;
  tela.botaoContinuar.disabled = true;
  tela.botaoCorrigir.disabled = true;
  definirTexto(botao, 'Enviando…');

  let falha = null;
  let solicitacao = null;
  try {
    await conferirNoCatalogo();
    solicitacao = await gravarSolicitacao();
  } catch (erro) {
    falha = erro || {};
  }

  botao.disabled = false;
  mudarOcupado(false); // depois: o "Enviar" do chat continua desativado se a conversa acabou
  botao.replaceChildren(...partes);
  tela.botaoContinuar.disabled = false;
  tela.botaoCorrigir.disabled = false;

  if (!falha) {
    mostrarEnviado(solicitacao);
    return;
  }

  // Depois de encerrada no back, a conversa não volta.
  if (!estado.conversaAberta) tela.botaoContinuar.hidden = true;
  const texto = falha.status === 429 && falha.mensagem ? falha.mensagem : MENSAGENS.envioFalhou;
  if (alvoDoErro) {
    mostrarAlerta(alvoDoErro, { mensagem: texto });
    botao.focus();
  } else {
    oferecerEnvio({ mensagem: texto });
    tela.alertaChat.querySelector('button').focus();
  }
}

async function gravarSolicitacao() {
  if (estado.sessao) {
    try {
      await encaminhar(estado.sessao);
      fecharConversa();
      return await criarComChave();
    } catch (erro) {
      if (erro?.status !== 401) throw erro;
      estado.sessao = null; // venceu: segue sem a sessão, com o contato e o resumo em texto
      fecharConversa();
    }
  }
  return criarComChave();
}

/** Tentar de novo com os mesmos dados repete a chave: o back não cria a solicitação duas vezes. */
function criarComChave() {
  const { sessao, contato, consentimento } = estado;
  const mensagem = montarMensagemInicial();
  const dados = JSON.stringify([sessao?.id || null, contato, mensagem]);
  if (estado.envioSolicitacao?.dados !== dados) estado.envioSolicitacao = { dados, chave: novaChave() };
  return criarSolicitacao({ sessao, contato, mensagem, consentimento, chave: estado.envioSolicitacao.chave });
}

// ===========================================================================
// Enviado
// ===========================================================================

function mostrarEnviado({ id }) {
  const resumo = resumoCurto();
  definirTexto(tela.enviadoTexto, resumo ? MENSAGENS.enviadoComResumo : MENSAGENS.enviadoSemResumo);
  tela.resumoEnviado.hidden = !resumo;
  definirTexto(tela.resumoTexto, resumo || '');
  tela.numero.hidden = !id;
  definirTexto(tela.numeroTexto, id ? `#${id}` : '');

  irPara('enviado');

  // A conversa não é guardada: depois do envio, sai da memória da página.
  Object.assign(estado, {
    sessao: null, contato: null, consentimento: false, nome: '', triagem: null, produtos: [], aplicacao: null,
    oferta: null, envioMensagem: null, envioSolicitacao: null,
  });
  tela.campoMensagem.value = '';
  definirTexto(tela.dadosTexto, '');
  limpar(tela.mensagens);
}
