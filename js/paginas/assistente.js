// Humanize (pages/assistente.html): Conversa → Análise → Enviado, numa página só.
//   - o Humanize pede nome e telefone dentro do chat, antes da conversa. As duas respostas vão para a rota
//     de contato do back e não contam nas 8 mensagens;
//   - a Análise vem quando o cliente aperta "Encerrar conversa" ou quando o back encerra (8 mensagens);
//   - o resumo é a triagem da última resposta da IA (sem nova chamada);
//   - "Continuar conversando" só aparece se o cliente encerrou antes do limite;
//   - "Enviar para a equipe" envia direto: o contato já foi informado;
//   - falha da IA, 429 ou conversa vencida: o cliente pode enviar o contato para a equipe mesmo assim;
//   - o produto só aparece se existir no catálogo;
//   - o "sob medida" da IA não aparece para o cliente: quem decide é a equipe.
// Nesta página a conversa fica só na memória. No back, some no envio ou quando a sessão vence.

import { novaChave } from '../api/cliente.js';
import { criarSessao, enviarContato, enviarMensagem, encaminhar, triagemTemDados } from '../api/chat.js';
import { criarSolicitacao } from '../api/solicitacoes.js';
import { obterCatalogo } from '../api/catalogo.js';
import { enderecoDoProduto } from '../componentes/cartao-produto.js';
import { criarMensagem, criarDigitando } from '../componentes/mensagem-chat.js';
import { mostrarAlerta, limparAlerta, mostrarAviso } from '../componentes/alerta.js';
import { criar, definirTexto, limpar } from '../utils/dom.js';
import { formatarTelefone } from '../utils/formatar.js';
import { marcarErro, limparErro, lerNome, numerosDoTelefone, separarTelefone, telefoneValido } from '../utils/validar.js';

const LIMITE_MENSAGENS = 8; // mensagens do cliente por conversa
const ORDEM = ['conversa', 'analise', 'enviado'];

const TITULOS = {
  conversa: ['Vamos entender o que sua obra precisa.', 'Descreva com suas palavras. Não precisa saber o nome técnico do produto.'],
  analiseComProduto: ['Encontramos uma possível opção.', 'Com base no que você descreveu, este produto pode ser um ponto de partida.'],
  // A tela não promete correção; quem confirma os detalhes é o vendedor.
  analise: ['Veja o que entendemos.', 'Este é o resumo que vai para a equipe. O vendedor confirma os detalhes com você pelo WhatsApp.'],
  enviado: ['Tudo certo!', 'Sua solicitação já está com a nossa equipe.'],
};

const MENSAGENS = {
  mensagemVazia: 'Escreva sua mensagem.',
  comecoFalhou: 'Não foi possível começar a conversa agora. Tente de novo em instantes.',
  correcaoFalhou: 'Não foi possível salvar seus dados agora. Tente de novo.',
  iaFalhou: 'Não foi possível falar com o Humanize agora. Tente de novo em instantes ou envie seu contato para a equipe.',
  dadosPessoais: 'O Humanize não aceitou esta mensagem. Escreva de outro jeito, sem dados pessoais, como documento ou endereço.',
  ocupado: 'O Humanize ainda está preparando a resposta anterior. Aguarde um pouco e tente de novo.',
  limite: 'Você chegou ao limite de mensagens. Confira o que entendemos.',
  limiteSemResumo: 'Você chegou ao limite de mensagens. Envie seu contato e a equipe continua o atendimento pelo WhatsApp.',
  sessaoVencida: 'A conversa foi encerrada porque passou do tempo. Envie para a equipe continuar o atendimento pelo WhatsApp.',
  envioFalhou: 'Não foi possível enviar sua solicitação. Confira sua conexão e tente de novo.',
  // O que vai em mensagem_inicial quando não há resumo.
  semResumoLimite: 'O cliente chegou ao limite de mensagens do Humanize antes do resumo.',
  semResumoFalha: 'O Humanize não concluiu a conversa e o cliente enviou o contato para a equipe.',
  enviadoComResumo: 'Um vendedor da ECOCAIXAS vai conferir o resumo e continuar o atendimento pelo WhatsApp no número informado.',
  enviadoSemResumo: 'Um vendedor da ECOCAIXAS vai continuar o atendimento pelo WhatsApp no número informado.',
};

// O que o Humanize diz para pegar o contato (a primeira pergunta já está no HTML).
const FALAS = {
  nomeDeNovo: 'Não consegui identificar seu nome. Pode escrever só o nome, por favor?',
  telefone: (nome) => `Obrigado, ${nome}! Qual é o seu telefone com DDD? É por ele que a equipe continua o atendimento no WhatsApp.`,
  telefoneDeNovo: 'Não consegui identificar o telefone. Escreva com DDD, como (31) 99999-0000.',
  comecar: 'Anotado! Agora conte o que você precisa resolver na sua obra. Vou organizar as informações para a nossa equipe.',
  corrigir: 'Vamos corrigir seus dados. Qual é o seu nome?',
  corrigido: 'Pronto, seus dados foram corrigidos.',
  mantido: 'Tudo bem, seus dados continuam como estavam.',
};

// Texto de ajuda embaixo do campo, conforme a pergunta.
const AJUDAS = {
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
  formChat: $('[data-form-chat]'),
  campoMensagem: $('#mensagem'),
  ajuda: $('#mensagem-ajuda'),
  alertaChat: $('[data-alerta-chat]'),
  contador: $('[data-contador]'),
  botaoEnviar: $('[data-enviar]'),
  botaoEncerrar: $('[data-encerrar]'),
  // Análise
  produto: $('[data-produto]'),
  produtoFoto: $('[data-produto-foto]'),
  produtoNome: $('[data-produto-nome]'),
  produtoDescricao: $('[data-produto-descricao]'),
  produtoLink: $('[data-produto-link]'),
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
  resumoEnviado: $('[data-resumo-enviado]'),
  resumoTexto: $('[data-resumo-texto]'),
};

const estado = {
  etapa: 'conversa',
  pergunta: 'nome',       // o que o Humanize espera: 'nome' | 'telefone' | null (null = conversa com a IA)
  nome: '',               // nome já respondido, até o telefone chegar
  sessao: null,           // sessão da conversa no back (null = não abriu ou venceu)
  contato: null,          // { nome, telefone } já informado
  corrigindo: null,       // de onde veio o "Corrigir dados": 'conversa' | 'analise' | null
  mensagensCliente: 0,    // respondidas pela IA
  limite: LIMITE_MENSAGENS, // o back informa quantas restam
  conversaAberta: true,   // false = o back não aceita mais mensagens
  triagem: null,          // última triagem com dados
  produto: null,          // produto do catálogo que bate com a triagem
  origem: null,           // por que saiu da conversa: 'resumo' | 'limite' | 'falha-ia'
  oferta: null,           // { mensagem, tipo } do alerta com o botão de enviar o contato
  envioMensagem: null,    // { texto, chave }: tentar de novo a mesma mensagem repete a chave
  envioSolicitacao: null, // { dados, chave }: idem para a solicitação
  ocupado: false,
};

iniciar();

function iniciar() {
  if (!tela.formChat || !tela.mensagens) return;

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

  esperar('nome');
}

/** Há conversa (ou resumo) que ainda não foi enviada? Depois do envio, a conversa sai da memória. */
function conversaEmAndamento() {
  return estado.etapa !== 'enviado' && (estado.mensagensCliente > 0 || Boolean(estado.contato));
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
  if (etapa === 'analise' && estado.produto) nomeDoTitulo = 'analiseComProduto';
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

/** Aceita texto: a conversa está aberta ou o Humanize espera o nome ou o telefone. */
function podeEscrever() {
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

  let resultado = null;
  try {
    resultado = await enviarMensagem(estado.sessao, texto, {
      chave: estado.envioMensagem.chave,
      respondidas: estado.mensagensCliente,
    });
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
  estado.mensagensCliente += 1;
  if (resultado.restantes > 0) estado.limite = estado.mensagensCliente + resultado.restantes;
  if (triagemTemDados(resultado.triagem)) estado.triagem = resultado.triagem;
  tela.mensagens.append(criarMensagem('ia', resultado.resposta));
  rolarConversa();

  const acabou = resultado.finalizada || estado.mensagensCliente >= LIMITE_MENSAGENS;
  if (acabou) fecharConversa();
  mudarOcupado(false);
  atualizarContador();

  // Chegou ao limite: o resumo vem sozinho. Sem resumo, o cliente envia o contato daqui mesmo.
  if (acabou) {
    estado.origem = 'limite';
    if (triagemTemDados(estado.triagem)) {
      await abrirAnalise();
      mostrarAviso(MENSAGENS.limite);
    } else {
      oferecerEnvio(MENSAGENS.limiteSemResumo, 'info');
    }
    return;
  }

  tela.campoMensagem.focus();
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
  } else if (erro?.status === 401) {
    // A sessão venceu no back: o resumo que já veio vai em texto, junto com o contato.
    estado.sessao = null;
    estado.origem = 'falha-ia';
    tela.campoMensagem.value = '';
    fecharConversa();
    oferecerEnvio(MENSAGENS.sessaoVencida, 'info');
    return;
  } else {
    estado.origem = 'falha-ia';
    oferecerEnvio(erro?.status === 429 ? MENSAGENS.limiteSemResumo : MENSAGENS.iaFalhou, erro?.status === 429 ? 'info' : 'erro');
  }
  tela.campoMensagem.focus();
}

/** Alerta na conversa com o botão "Enviar meu contato para a equipe". */
function oferecerEnvio(mensagem, tipo = 'erro') {
  estado.oferta = { mensagem, tipo };
  const alerta = mostrarAlerta(tela.alertaChat, { tipo, mensagem });
  const botao = criar('button', {
    classe: 'botao botao-secundario botao-pequeno alerta-acao',
    texto: 'Enviar meu contato para a equipe',
    atributos: { type: 'button' },
  });
  botao.addEventListener('click', () => enviarParaEquipe(botao, null));
  alerta.querySelector('.alerta-texto').append(botao);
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

async function acharProduto(nome) {
  if (!nome) return null;
  try {
    const { produtos } = await obterCatalogo();
    const procurado = chave(nome);
    return produtos.find((produto) => chave(produto.nome) === procurado || chave(produto.slug) === procurado) || null;
  } catch {
    return null; // sem catálogo, a Análise mostra só o resumo
  }
}

async function abrirAnalise() {
  const triagem = estado.triagem;
  estado.produto = await acharProduto(triagem.produto);

  montarProduto(estado.produto);

  const entendemos = [triagem.necessidade, triagem.medidas ? `Medidas informadas: ${triagem.medidas}` : null].filter(Boolean);
  preencherLista(tela.entendemos, entendemos);
  tela.blocoEntendemos.hidden = !entendemos.length;

  preencherLista(tela.pendentes, triagem.pendentes);
  tela.blocoPendentes.hidden = !triagem.pendentes.length;

  // Só quem encerrou antes do limite pode voltar a conversar.
  tela.botaoContinuar.hidden = !(estado.origem === 'resumo' && estado.conversaAberta);

  irPara('analise');
}

function montarProduto(produto) {
  tela.produto.hidden = !produto;
  if (!produto) return;

  const foto = produto.fotos?.[0];
  tela.produtoFoto.replaceChildren(
    foto
      ? criar('img', { atributos: { src: foto, alt: '', decoding: 'async' } })
      : criar('div', { classe: 'foto-vazia', texto: `Foto: ${produto.nome}` }),
  );
  definirTexto(tela.produtoNome, produto.nome);
  definirTexto(tela.produtoDescricao, produto.descricao || '');
  tela.produtoDescricao.hidden = !produto.descricao;
  tela.produtoLink.setAttribute('href', enderecoDoProduto(produto.slug));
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

/** Grava o contato no back: abre a conversa ou corrige os dados. */
async function salvarContato(contato) {
  const corrigir = Boolean(estado.corrigindo);
  const digitando = criarDigitando();
  tela.mensagens.append(digitando);
  rolarConversa();
  mudarOcupado(true);
  tela.botaoCorrigir.disabled = true;

  let falha = null;
  try {
    if (!corrigir) estado.sessao = await criarSessao();
    // Sem sessão (venceu), a correção vale só aqui: o envio final manda o contato direto.
    if (estado.sessao) await enviarContato(estado.sessao, contato, { corrigir });
  } catch (erro) {
    falha = erro || {};
  }

  digitando.remove();
  mudarOcupado(false);
  tela.botaoCorrigir.disabled = false;

  if (falha && corrigir && falha.status === 401) {
    // A conversa venceu durante a correção: o contato novo segue direto com a solicitação.
    estado.sessao = null;
    estado.origem = 'falha-ia';
    estado.conversaAberta = false;
    estado.oferta = { mensagem: MENSAGENS.sessaoVencida, tipo: 'info' };
    falha = null;
  }

  if (falha) {
    if (!corrigir) estado.sessao = null; // a próxima tentativa abre outra
    if (falha.codigo === 'CONTATO_INVALIDO' || falha.campos?.some(({ campo }) => campo === 'telefone')) {
      falar(FALAS.telefoneDeNovo);
    } else {
      // O telefone volta para o campo: é só enviar de novo.
      tela.mensagens.lastElementChild.remove();
      tela.campoMensagem.value = formatarTelefone(contato.telefone);
      const usarDoErro = [0, 429].includes(falha.status) && falha.mensagem;
      mostrarAlerta(tela.alertaChat, {
        mensagem: usarDoErro || (corrigir ? MENSAGENS.correcaoFalhou : MENSAGENS.comecoFalhou),
      });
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
  falar(FALAS.comecar);
  esperar(null);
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
  if (estado.oferta) oferecerEnvio(estado.oferta.mensagem, estado.oferta.tipo);
  if (estado.conversaAberta) tela.campoMensagem.focus();
  else tela.titulo.focus();
}

// ===========================================================================
// Envio para a equipe
// ===========================================================================

/** Texto da mensagem_inicial: o resumo da triagem, em linhas. */
function montarMensagemInicial() {
  const triagem = estado.triagem;
  if (!triagemTemDados(triagem)) {
    return estado.origem === 'falha-ia' ? MENSAGENS.semResumoFalha : MENSAGENS.semResumoLimite;
  }
  const linhas = ['Resumo do Humanize (gerado por IA, conferir):'];
  if (triagem.necessidade) linhas.push(`Necessidade: ${triagem.necessidade}`);
  if (triagem.produto) linhas.push(`Produto de interesse: ${triagem.produtoNome || triagem.produto}`);
  if (triagem.medidas) linhas.push(`Medidas informadas: ${triagem.medidas}`);
  if (triagem.pendentes.length) linhas.push(`Precisa de confirmação: ${triagem.pendentes.join('; ')}`);
  return linhas.join('\n').slice(0, 3000);
}

/** Resumo de uma linha mostrado no "Enviado". */
function resumoCurto() {
  const triagem = estado.triagem;
  if (!triagemTemDados(triagem)) return null;
  const partes = [triagem.necessidade, triagem.medidas];
  if (triagem.produto) partes.push(`produto de interesse: ${estado.produto?.nome || triagem.produtoNome || triagem.produto}`);
  return partes.filter(Boolean).join(' · ') || null;
}

/**
 * Envia a solicitação com o contato já informado.
 * @param {HTMLButtonElement} botao   o botão apertado (fica desativado durante o envio)
 * @param {Element|null} alvoDoErro   onde mostrar o erro; null = na conversa, com o botão para tentar de novo
 */
async function enviarParaEquipe(botao, alvoDoErro) {
  if (estado.ocupado) return;
  if (alvoDoErro) limparAlerta(alvoDoErro);

  const partes = [...botao.childNodes];
  const mensagem = montarMensagemInicial();

  mudarOcupado(true);
  botao.disabled = true;
  tela.botaoContinuar.disabled = true;
  tela.botaoCorrigir.disabled = true;
  definirTexto(botao, 'Enviando…');

  let falha = null;
  try {
    await gravarSolicitacao(mensagem);
  } catch (erro) {
    falha = erro || {};
  }

  mudarOcupado(false);
  botao.disabled = false;
  botao.replaceChildren(...partes);
  tela.botaoContinuar.disabled = false;
  tela.botaoCorrigir.disabled = false;

  if (!falha) {
    mostrarEnviado();
    return;
  }

  // Depois de encerrada no back, a conversa não volta.
  if (!estado.conversaAberta) tela.botaoContinuar.hidden = true;
  const texto = falha.status === 429 && falha.mensagem ? falha.mensagem : MENSAGENS.envioFalhou;
  if (alvoDoErro) {
    mostrarAlerta(alvoDoErro, { mensagem: texto });
    botao.focus();
  } else {
    oferecerEnvio(texto);
    tela.alertaChat.querySelector('button').focus();
  }
}

async function gravarSolicitacao(mensagem) {
  if (estado.sessao) {
    try {
      await encaminhar(estado.sessao);
      fecharConversa();
      await criarComChave(mensagem);
      return;
    } catch (erro) {
      if (erro?.status !== 401) throw erro;
      estado.sessao = null; // venceu: segue sem a sessão, com o contato e o resumo em texto
      fecharConversa();
    }
  }
  await criarComChave(mensagem);
}

/** Tentar de novo com os mesmos dados repete a chave: o back não cria a solicitação duas vezes. */
async function criarComChave(mensagem) {
  const { sessao, contato } = estado;
  const dados = JSON.stringify([sessao?.id || null, contato, mensagem]);
  if (estado.envioSolicitacao?.dados !== dados) estado.envioSolicitacao = { dados, chave: novaChave() };
  await criarSolicitacao({ sessao, contato, mensagem, chave: estado.envioSolicitacao.chave });
}

// ===========================================================================
// Enviado
// ===========================================================================

function mostrarEnviado() {
  const resumo = resumoCurto();
  definirTexto(tela.enviadoTexto, resumo ? MENSAGENS.enviadoComResumo : MENSAGENS.enviadoSemResumo);
  tela.resumoEnviado.hidden = !resumo;
  definirTexto(tela.resumoTexto, resumo || '');

  // A conversa não é guardada: depois do envio, sai da memória da página.
  estado.sessao = null;
  estado.contato = null;
  limpar(tela.mensagens);

  irPara('enviado');
}
