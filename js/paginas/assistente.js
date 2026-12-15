// Humanize (pages/assistente.html): Conversa → Análise → Contato → Enviado, numa página só.
// Decisões da etapa 7 (14/12/2026), ver contexto/planejamento.md:
//   - a Análise vem quando o cliente aperta "Encerrar conversa" ou chega a 8 mensagens;
//   - o resumo é a triagem da última resposta da IA (sem nova chamada);
//   - "Continuar conversando" só aparece se o cliente encerrou antes das 8 mensagens;
//   - mensagem_inicial = resumo montado da triagem; sem resumo, texto fixo;
//   - sem "Prefiro falar direto com a equipe" (T7 da revisão, 15/12/2026): primeiro a conversa com a IA,
//     depois o envio para a equipe;
//   - 429 (limite do back) leva ao Contato;
//   - o produto só aparece se o nome citado pela IA existir no catálogo (nada inventado);
//   - o "sob medida" da IA não aparece para o cliente (decisão P3).
// A conversa fica só na memória da página: não é guardada (decisão "Dados" do projeto.md).

import { enviarMensagem, triagemTemDados } from '../api/chat.js';
import { criarSolicitacao } from '../api/solicitacoes.js';
import { obterCatalogo } from '../api/catalogo.js';
import { enderecoDoProduto } from '../componentes/cartao-produto.js';
import { criarMensagem, criarDigitando } from '../componentes/mensagem-chat.js';
import { mostrarAlerta, limparAlerta, mostrarAviso } from '../componentes/alerta.js';
import { criar, definirTexto, limpar } from '../utils/dom.js';
import { marcarErro, limparErro, numerosDoTelefone, telefoneValido, problemaNoNome, numerosDoCpf, cpfValido } from '../utils/validar.js';

const LIMITE_MENSAGENS = 8; // mensagens do cliente por conversa (decisão "Limite" do projeto.md)
const ORDEM = ['conversa', 'analise', 'contato', 'enviado'];

const TITULOS = {
  conversa: ['Vamos entender o que sua obra precisa.', 'Descreva com suas palavras. Não precisa saber o nome técnico do produto.'],
  analiseComProduto: ['Encontramos uma possível opção.', 'Com base no que você descreveu, este produto pode ser um ponto de partida.'],
  // T1 da revisão (15/12/2026): a tela não promete correção; quem confirma os detalhes é o vendedor.
  analise: ['Veja o que entendemos.', 'Este é o resumo que vai para a equipe. O vendedor confirma os detalhes com você pelo WhatsApp.'],
  contato: ['Quase lá! Só faltam seus dados.', 'Usamos apenas nome, telefone e CPF, para a equipe responder você e dar andamento ao pedido.'],
  enviado: ['Tudo certo!', 'Sua solicitação já está com a nossa equipe.'],
};

const MENSAGENS = {
  mensagemVazia: 'Escreva sua mensagem.',
  iaFalhou: 'Não foi possível falar com o Humanize agora. Tente de novo em instantes ou deixe seu contato para a equipe.',
  falhaContato: 'O Humanize não respondeu. Deixe seu contato e a equipe continua o atendimento pelo WhatsApp.',
  limite: 'Você chegou ao limite de 8 mensagens. Confira o que entendemos.',
  limiteSemResumo: 'Você chegou ao limite de mensagens. Deixe seu contato e a equipe continua o atendimento pelo WhatsApp.',
  nomeVazio: 'Informe seu nome.',
  nomeCurto: 'O nome precisa ter pelo menos 2 letras.',
  nomeLongo: 'O nome pode ter até 120 caracteres.',
  telefone: 'Informe um telefone com DDD, como (31) 99999-0000.',
  cpfVazio: 'Informe seu CPF.',
  cpfInvalido: 'Confira o CPF: os números não formam um CPF válido.',
  aceite: 'Para enviar, marque a autorização.',
  envioFalhou: 'Não foi possível enviar sua solicitação. Confira sua conexão e tente de novo.',
  // Item 18 do backend.md: o que vai em mensagem_inicial quando não há resumo.
  semResumoLimite: 'O cliente chegou ao limite de mensagens do Humanize antes do resumo.',
  semResumoFalha: 'O Humanize não respondeu e o cliente deixou o contato para a equipe.',
  enviadoComResumo: 'Um vendedor da ECOCAIXAS vai conferir o resumo e continuar o atendimento pelo WhatsApp no número informado.',
  enviadoSemResumo: 'Um vendedor da ECOCAIXAS vai continuar o atendimento pelo WhatsApp no número informado.',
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
  botaoIrContato: $('[data-ir-contato]'),
  botaoContinuar: $('[data-continuar]'),
  // Contato
  formContato: $('[data-form-contato]'),
  alertaContato: $('[data-alerta-contato]'),
  campoNome: $('#nome'),
  campoTelefone: $('#telefone'),
  campoCpf: $('#cpf'),
  campoAceite: $('#aceite'),
  botaoEnviarSolicitacao: $('[data-enviar-solicitacao]'),
  botaoVoltar: $('[data-voltar]'),
  // Enviado
  enviadoTexto: $('[data-enviado-texto]'),
  resumoEnviado: $('[data-resumo-enviado]'),
  resumoTexto: $('[data-resumo-texto]'),
};

const estado = {
  etapa: 'conversa',
  historico: [],          // [{ role, content }] da conversa toda (só na memória)
  mensagensCliente: 0,    // respondidas pela IA
  triagem: null,          // última triagem com dados
  produto: null,          // produto do catálogo que bate com a triagem
  origem: null,           // por que saiu da conversa: 'resumo' | 'limite' | 'limite-back' | 'falha-ia'
  analiseVista: false,    // a Análise fez parte do caminho (para o indicador de etapas)
  voltarPara: null,       // aonde o "Voltar" do Contato leva (null = sem "Voltar")
  ocupado: false,
};

iniciar();

function iniciar() {
  if (!tela.formChat || !tela.formContato || !tela.mensagens) return;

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
  tela.botaoIrContato.addEventListener('click', () => {
    estado.voltarPara = 'analise';
    irPara('contato');
  });

  tela.botaoContinuar.addEventListener('click', () => {
    estado.origem = null;
    estado.analiseVista = false;
    irPara('conversa');
    tela.campoMensagem.focus();
  });

  // ---------- Contato ----------
  tela.formContato.addEventListener('submit', (evento) => {
    evento.preventDefault();
    enviarSolicitacao();
  });

  for (const campo of [tela.campoNome, tela.campoTelefone, tela.campoCpf]) {
    campo.addEventListener('input', () => {
      if (campo.getAttribute('aria-invalid') === 'true') limparErro(campo);
    });
  }
  tela.campoAceite.addEventListener('change', () => {
    if (tela.campoAceite.checked) limparErro(tela.campoAceite);
  });

  tela.botaoVoltar.addEventListener('click', () => {
    if (!estado.voltarPara || estado.ocupado) return;
    if (estado.voltarPara === 'conversa') estado.origem = null;
    limparAlerta(tela.alertaContato); // o aviso do Contato (ex.: falha da IA) não fica para a próxima vez
    irPara(estado.voltarPara);
  });

  // ---------- Não perder a conversa (J2 da revisão, 15/12/2026) ----------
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

  atualizarContador();
}

/** Há conversa (ou resumo) que ainda não foi enviada? Depois do envio, a conversa sai da memória. */
function conversaEmAndamento() {
  return estado.etapa !== 'enviado' && estado.historico.length > 0;
}

// ===========================================================================
// Etapas
// ===========================================================================

/**
 * Mostra uma etapa: troca o painel, o título, o subtítulo e o indicador.
 * @param {'conversa'|'analise'|'contato'|'enviado'} etapa
 * @param {{ focar?: boolean }} [opcoes]  leva o foco ao título (padrão: sim)
 */
function irPara(etapa, { focar = true } = {}) {
  estado.etapa = etapa;

  for (const [nome, painel] of Object.entries(tela.paineis)) painel.hidden = nome !== etapa;

  const chave = etapa === 'analise' && estado.produto ? 'analiseComProduto' : etapa;
  const [titulo, subtitulo] = TITULOS[chave];
  definirTexto(tela.titulo, titulo);
  definirTexto(tela.subtitulo, subtitulo);

  atualizarIndicador();

  if (etapa === 'contato') {
    tela.botaoVoltar.hidden = !estado.voltarPara;
  }

  // O foco vai ao título novo: quem usa leitor de tela ouve a etapa; a página sobe até ele.
  if (focar) tela.titulo.focus();
}

function atualizarIndicador() {
  const atual = ORDEM.indexOf(estado.etapa);
  for (const item of tela.etapas) {
    const etapa = item.dataset.etapa;
    const posicao = ORDEM.indexOf(etapa);
    const feita = posicao < atual && (etapa !== 'analise' || estado.analiseVista);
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
  definirTexto(tela.contador, `${estado.mensagensCliente} de ${LIMITE_MENSAGENS} mensagens usadas`);
  // "Encerrar conversa" só depois de a IA ter montado algum resumo.
  tela.botaoEncerrar.hidden = !triagemTemDados(estado.triagem);
}

function mudarOcupado(ocupado) {
  estado.ocupado = ocupado;
  tela.botaoEnviar.disabled = ocupado;
  tela.botaoEncerrar.disabled = ocupado;
  tela.mensagens.setAttribute('aria-busy', String(ocupado));
}

function rolarConversa() {
  tela.mensagens.scrollTop = tela.mensagens.scrollHeight;
}

async function enviar() {
  if (estado.ocupado || estado.mensagensCliente >= LIMITE_MENSAGENS) return;

  const texto = tela.campoMensagem.value.trim();
  limparAlerta(tela.alertaChat);
  if (!texto) {
    marcarErro(tela.campoMensagem, MENSAGENS.mensagemVazia);
    tela.campoMensagem.focus();
    return;
  }
  limparErro(tela.campoMensagem);

  const balaoCliente = criarMensagem('cliente', texto);
  const digitando = criarDigitando();
  tela.mensagens.append(balaoCliente, digitando);
  tela.campoMensagem.value = '';
  rolarConversa();
  mudarOcupado(true);

  let resultado = null;
  try {
    resultado = await enviarMensagem(texto, estado.historico);
  } catch (erro) {
    digitando.remove();
    balaoCliente.remove();
    mudarOcupado(false);

    // Limite do back (por IP): segue para o Contato com o que já tiver (decisão da etapa 7).
    if (erro?.status === 429) {
      estado.origem = 'limite-back';
      irParaContatoSemConversa();
      return;
    }

    // Outro erro: a mensagem volta para o campo, para tentar de novo.
    tela.campoMensagem.value = texto;
    mostrarFalhaDaIa();
    tela.campoMensagem.focus();
    return;
  }

  digitando.remove();
  estado.historico.push({ role: 'user', content: texto }, { role: 'assistant', content: resultado.resposta });
  estado.mensagensCliente += 1;
  if (triagemTemDados(resultado.triagem)) estado.triagem = resultado.triagem;
  tela.mensagens.append(criarMensagem('ia', resultado.resposta));
  rolarConversa();
  mudarOcupado(false);
  atualizarContador();

  // Chegou a 8: o resumo vem sozinho (ou o Contato, se a IA não montou resumo).
  if (estado.mensagensCliente >= LIMITE_MENSAGENS) {
    estado.origem = 'limite';
    if (triagemTemDados(estado.triagem)) {
      await abrirAnalise();
      mostrarAviso(MENSAGENS.limite);
    } else {
      irParaContatoSemConversa();
    }
    return;
  }

  tela.campoMensagem.focus();
}

/**
 * Erro da IA (fora o 429): a mensagem volta para o campo e o cliente pode tentar de novo
 * ou deixar o contato para a equipe (T11 da revisão, 15/12/2026). O "Voltar" do Contato
 * traz de volta à conversa.
 */
function mostrarFalhaDaIa() {
  const alerta = mostrarAlerta(tela.alertaChat, { mensagem: MENSAGENS.iaFalhou });
  const botao = criar('button', {
    classe: 'botao botao-secundario botao-pequeno alerta-acao',
    texto: 'Deixar meu contato para a equipe',
    atributos: { type: 'button' },
  });
  botao.addEventListener('click', () => {
    if (estado.ocupado) return;
    limparAlerta(tela.alertaChat);
    estado.origem = 'falha-ia';
    estado.analiseVista = false;
    estado.voltarPara = 'conversa';
    irPara('contato');
    mostrarAlerta(tela.alertaContato, { tipo: 'info', mensagem: MENSAGENS.falhaContato });
  });
  alerta.querySelector('.alerta-texto').append(botao);
}

/**
 * Contato sem poder voltar à conversa (limite atingido, sem resumo para mostrar, ou 429 do back).
 * O resumo que já existir vai junto na solicitação.
 */
function irParaContatoSemConversa() {
  estado.voltarPara = null;
  estado.analiseVista = false;
  irPara('contato');
  mostrarAlerta(tela.alertaContato, { tipo: 'info', mensagem: MENSAGENS.limiteSemResumo });
}

// ===========================================================================
// Análise
// ===========================================================================

// Compara nomes sem acento, maiúsculas e espaços a mais (mesma regra do painel, decisão 3B).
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

  // A DISCUTIR COM O BACK (item 19): campos usados enquanto o formato da triagem não é combinado.
  const entendemos = [triagem.necessidade, triagem.medidas ? `Medidas informadas: ${triagem.medidas}` : null].filter(Boolean);
  preencherLista(tela.entendemos, entendemos);
  tela.blocoEntendemos.hidden = !entendemos.length;

  preencherLista(tela.pendentes, triagem.pendentes);
  tela.blocoPendentes.hidden = !triagem.pendentes.length;

  // Só quem encerrou antes das 8 mensagens pode voltar a conversar.
  tela.botaoContinuar.hidden = !(estado.origem === 'resumo' && estado.mensagensCliente < LIMITE_MENSAGENS);

  estado.analiseVista = true;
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
// Contato
// ===========================================================================

function conferirContato() {
  let primeiro = null;
  const marcar = (campo, mensagem) => {
    marcarErro(campo, mensagem);
    primeiro ??= campo;
  };

  limparErro(tela.campoNome);
  const problema = problemaNoNome(tela.campoNome.value);
  if (problema === 'vazio') marcar(tela.campoNome, MENSAGENS.nomeVazio);
  else if (problema === 'curto') marcar(tela.campoNome, MENSAGENS.nomeCurto);
  else if (problema === 'longo') marcar(tela.campoNome, MENSAGENS.nomeLongo);

  limparErro(tela.campoTelefone);
  if (!telefoneValido(tela.campoTelefone.value)) marcar(tela.campoTelefone, MENSAGENS.telefone);

  limparErro(tela.campoCpf);
  if (!tela.campoCpf.value.trim()) marcar(tela.campoCpf, MENSAGENS.cpfVazio);
  else if (!cpfValido(tela.campoCpf.value)) marcar(tela.campoCpf, MENSAGENS.cpfInvalido);

  limparErro(tela.campoAceite);
  if (!tela.campoAceite.checked) marcar(tela.campoAceite, MENSAGENS.aceite);

  return primeiro;
}

/** Texto da mensagem_inicial (item 18 do backend.md): o resumo da triagem, em linhas. */
function montarMensagemInicial() {
  const triagem = estado.triagem;
  if (!triagemTemDados(triagem)) {
    return estado.origem === 'falha-ia' ? MENSAGENS.semResumoFalha : MENSAGENS.semResumoLimite;
  }
  const linhas = ['Resumo do Humanize (gerado por IA, conferir):'];
  if (triagem.necessidade) linhas.push(`Necessidade: ${triagem.necessidade}`);
  if (triagem.produto) linhas.push(`Produto de interesse: ${triagem.produto}`);
  if (triagem.medidas) linhas.push(`Medidas informadas: ${triagem.medidas}`);
  if (triagem.pendentes.length) linhas.push(`Precisa de confirmação: ${triagem.pendentes.join('; ')}`);
  return linhas.join('\n').slice(0, 3000);
}

/** Resumo de uma linha mostrado no "Enviado". */
function resumoCurto() {
  const triagem = estado.triagem;
  if (!triagemTemDados(triagem)) return null;
  const partes = [triagem.necessidade, triagem.medidas];
  if (triagem.produto) partes.push(`produto de interesse: ${estado.produto?.nome || triagem.produto}`);
  return partes.filter(Boolean).join(' · ') || null;
}

function mudarBotaoEnvio(enviando) {
  tela.botaoEnviarSolicitacao.disabled = enviando;
  tela.botaoVoltar.disabled = enviando;
  definirTexto(tela.botaoEnviarSolicitacao, enviando ? 'Enviando…' : 'Enviar solicitação');
}

async function enviarSolicitacao() {
  if (estado.ocupado) return;
  limparAlerta(tela.alertaContato);

  const primeiroErro = conferirContato();
  if (primeiroErro) {
    primeiroErro.focus();
    return;
  }

  estado.ocupado = true;
  mudarBotaoEnvio(true);

  try {
    await criarSolicitacao({
      nome: tela.campoNome.value.trim(),
      telefone: numerosDoTelefone(tela.campoTelefone.value),
      cpf: numerosDoCpf(tela.campoCpf.value),
      mensagem: montarMensagemInicial(),
      aceite: true,
      triagem: estado.triagem?.bruta || null,
    });
  } catch (erro) {
    estado.ocupado = false;
    mudarBotaoEnvio(false);
    tratarErroEnvio(erro);
    return;
  }

  estado.ocupado = false;
  mostrarEnviado();
}

function tratarErroEnvio(erro) {
  // O back recusou algum campo (422): erro no campo, com a mensagem do front.
  if (erro?.codigo === 'VALIDACAO' && erro.campos?.length) {
    let primeiro = null;
    for (const { campo } of erro.campos) {
      const alvo = {
        nome_cliente: [tela.campoNome, MENSAGENS.nomeCurto],
        telefone: [tela.campoTelefone, MENSAGENS.telefone],
        cpf: [tela.campoCpf, MENSAGENS.cpfInvalido],
        consentimento_dados: [tela.campoAceite, MENSAGENS.aceite],
      }[campo];
      if (!alvo) continue;
      marcarErro(alvo[0], alvo[1]);
      primeiro ??= alvo[0];
    }
    if (primeiro) {
      primeiro.focus();
      return;
    }
  }

  const mensagem = erro?.status === 0 || !erro?.mensagem ? MENSAGENS.envioFalhou : erro.mensagem;
  mostrarAlerta(tela.alertaContato, { mensagem });
  tela.botaoEnviarSolicitacao.focus();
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
  estado.historico = [];
  limpar(tela.mensagens);
  tela.formContato.reset();

  irPara('enviado');
}
