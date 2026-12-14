// Alertas, aviso flutuante e estados da tela (carregando, vazio, erro).
// Todo texto entra com textContent (helpers de utils/dom.js): pode vir da API sem risco.
// O visual está em css/componentes.css.
//
// Uso:
//   import { mostrarAlerta, mostrarAviso, mostrarCarregando, mostrarVazio, mostrarErro, limparEstado }
//     from '../js/componentes/alerta.js';

import { criar, limpar } from '../utils/dom.js';

const TEMPO_AVISO_MS = 5000;

// ---------------------------------------------------------------------------
// Alerta na página
// ---------------------------------------------------------------------------

/**
 * Mostra um alerta dentro de um elemento (troca o que havia nele).
 * Erro é lido na hora pelo leitor de tela (role="alert"); os outros, com calma (role="status").
 *
 * @param {Element} alvo  onde o alerta aparece (ex.: <div data-alerta></div> acima do formulário)
 * @param {object} opcoes
 * @param {'erro'|'sucesso'|'info'} [opcoes.tipo='erro']
 * @param {string} opcoes.mensagem
 * @param {string} [opcoes.titulo]  texto em negrito antes da mensagem
 * @returns {HTMLElement} o alerta criado
 */
export function mostrarAlerta(alvo, { tipo = 'erro', mensagem, titulo } = {}) {
  const alerta = criar(
    'div',
    {
      classe: `alerta alerta-${tipo}`,
      atributos: { role: tipo === 'erro' ? 'alert' : 'status' },
    },
    [
      criar('div', { classe: 'alerta-texto' }, [
        titulo ? criar('strong', { classe: 'alerta-titulo', texto: titulo }) : null,
        criar('span', { texto: mensagem }),
      ]),
    ],
  );

  alvo.replaceChildren(alerta);
  return alerta;
}

/**
 * Tira o alerta de um elemento.
 * @param {Element} alvo
 */
export function limparAlerta(alvo) {
  limpar(alvo);
}

// ---------------------------------------------------------------------------
// Aviso flutuante escuro (ex.: "Status atualizado para Em atendimento")
// Some em 5 s; não some enquanto o mouse ou o foco estiverem nele; tem botão "Fechar".
// ---------------------------------------------------------------------------

let caixaDeAvisos = null; // onde os avisos aparecem (canto da tela)
let regiaoFalada = null;  // área invisível que o leitor de tela lê

function prepararAvisos() {
  if (caixaDeAvisos) return;

  caixaDeAvisos = criar('div', { classe: 'avisos' });
  // A área falada fica separada do aviso para o leitor ler só a mensagem (sem "Fechar aviso").
  regiaoFalada = criar('div', {
    classe: 'visualmente-oculto',
    atributos: { role: 'status', 'aria-live': 'polite' },
  });

  document.body.append(caixaDeAvisos, regiaoFalada);
}

/**
 * Mostra um aviso flutuante.
 * @param {string} mensagem
 * @returns {HTMLElement} o aviso criado
 */
export function mostrarAviso(mensagem) {
  const primeiraVez = !caixaDeAvisos;
  prepararAvisos();

  const botaoFechar = criar('button', {
    classe: 'aviso-fechar',
    atributos: { type: 'button', 'aria-label': 'Fechar aviso' },
  });

  const aviso = criar('div', { classe: 'aviso' }, [
    criar('p', { classe: 'aviso-texto', texto: mensagem }),
    botaoFechar,
  ]);

  let cronometro = null;

  function fechar() {
    clearTimeout(cronometro);
    // Se o foco estava no aviso, ele não pode sumir junto: volta para o início da página.
    const tinhaFoco = aviso.contains(document.activeElement);
    aviso.remove();
    if (tinhaFoco) document.querySelector('main')?.focus();
  }

  function contar() {
    clearTimeout(cronometro);
    cronometro = setTimeout(fechar, TEMPO_AVISO_MS);
  }

  function pausar() {
    clearTimeout(cronometro);
  }

  botaoFechar.addEventListener('click', fechar);
  aviso.addEventListener('mouseenter', pausar);
  aviso.addEventListener('mouseleave', () => {
    if (!aviso.contains(document.activeElement)) contar();
  });
  aviso.addEventListener('focusin', pausar);
  aviso.addEventListener('focusout', (evento) => {
    if (!aviso.contains(evento.relatedTarget) && !aviso.matches(':hover')) contar();
  });

  caixaDeAvisos.append(aviso);
  contar();

  // O leitor de tela só anuncia mudanças numa área que já existia antes.
  // Na primeira vez, espera um instante para a área ser percebida.
  const falar = () => {
    regiaoFalada.textContent = '';
    regiaoFalada.textContent = String(mensagem ?? '');
  };
  if (primeiraVez) setTimeout(falar, 150);
  else falar();

  return aviso;
}

// ---------------------------------------------------------------------------
// Estados da tela: carregando · vazio · erro
// O "alvo" é a área que vai receber o conteúdo (ex.: a grade de produtos).
// Quando o conteúdo chegar, a página chama limparEstado(alvo) e monta o conteúdo.
// ---------------------------------------------------------------------------

function cartaoEsqueleto() {
  return criar('div', { classe: 'cartao' }, [
    criar('div', { classe: 'esqueleto esqueleto-foto' }),
    criar('div', { classe: 'cartao-corpo' }, [
      criar('div', { classe: 'esqueleto esqueleto-chip' }),
      criar('div', { classe: 'esqueleto esqueleto-titulo' }),
      criar('div', { classe: 'esqueleto esqueleto-linha' }),
      criar('div', { classe: 'esqueleto esqueleto-linha esqueleto-linha-curta' }),
    ]),
  ]);
}

function linhaEsqueleto() {
  return criar('div', { classe: 'esqueleto-lista-item' }, [
    criar('div', { classe: 'esqueleto esqueleto-linha' }),
    criar('div', { classe: 'esqueleto esqueleto-linha esqueleto-linha-curta' }),
    criar('div', { classe: 'esqueleto esqueleto-linha esqueleto-linha-curta' }),
  ]);
}

/**
 * Mostra o estado "carregando" (blocos cinza no formato do conteúdo).
 * @param {Element} alvo
 * @param {object} [opcoes]
 * @param {'cartoes'|'linhas'} [opcoes.formato='cartoes']  cartões (catálogo) ou linhas (tabelas do painel)
 * @param {number} [opcoes.quantidade=3]
 * @param {string} [opcoes.mensagem='Carregando…']  lida pelo leitor de tela
 */
export function mostrarCarregando(alvo, { formato = 'cartoes', quantidade = 3, mensagem = 'Carregando…' } = {}) {
  const blocos = Array.from({ length: quantidade }, formato === 'linhas' ? linhaEsqueleto : cartaoEsqueleto);
  const desenho =
    formato === 'linhas'
      ? criar('div', { classe: 'esqueleto-lista', atributos: { 'aria-hidden': 'true' } }, blocos)
      : criar('div', { classe: 'grade-3', atributos: { 'aria-hidden': 'true' } }, blocos);

  alvo.setAttribute('aria-busy', 'true');
  alvo.replaceChildren(criar('p', { classe: 'visualmente-oculto', texto: mensagem, atributos: { role: 'status' } }), desenho);
}

/**
 * Mostra o estado "vazio" (ex.: "Nenhum produto com esse filtro").
 * @param {Element} alvo
 * @param {object} opcoes
 * @param {string} opcoes.titulo
 * @param {string} [opcoes.mensagem]
 * @param {{ rotulo: string, endereco?: string, aoClicar?: Function }} [opcoes.acao]
 *        botão opcional: link (endereco) ou botão (aoClicar)
 */
export function mostrarVazio(alvo, { titulo, mensagem, acao } = {}) {
  let botao = null;
  if (acao?.endereco) {
    botao = criar('a', { classe: 'botao botao-secundario', texto: acao.rotulo, atributos: { href: acao.endereco } });
  } else if (acao?.aoClicar) {
    botao = criar('button', { classe: 'botao botao-secundario', texto: acao.rotulo, atributos: { type: 'button' } });
    botao.addEventListener('click', acao.aoClicar);
  }

  alvo.removeAttribute('aria-busy');
  alvo.replaceChildren(
    criar('div', { classe: 'estado estado-vazio', atributos: { role: 'status' } }, [
      criar('p', { classe: 'estado-titulo', texto: titulo }),
      mensagem ? criar('p', { classe: 'estado-texto', texto: mensagem }) : null,
      botao,
    ]),
  );
}

/**
 * Mostra o estado de erro com o botão "Tentar de novo".
 * @param {Element} alvo
 * @param {object} [opcoes]
 * @param {string} [opcoes.titulo='Não foi possível carregar']
 * @param {string} [opcoes.mensagem]  ex.: a mensagem do erro padronizado do cliente da API
 * @param {Function} [opcoes.aoTentarDeNovo]  sem ela, o botão não aparece
 */
export function mostrarErro(
  alvo,
  {
    titulo = 'Não foi possível carregar',
    mensagem = 'Verifique a sua conexão e tente de novo.',
    aoTentarDeNovo,
  } = {},
) {
  let botao = null;
  if (aoTentarDeNovo) {
    botao = criar('button', { classe: 'botao botao-secundario', texto: 'Tentar de novo', atributos: { type: 'button' } });
    botao.addEventListener('click', aoTentarDeNovo);
  }

  alvo.removeAttribute('aria-busy');
  alvo.replaceChildren(
    criar('div', { classe: 'estado estado-erro', atributos: { role: 'alert' } }, [
      criar('p', { classe: 'estado-titulo', texto: titulo }),
      criar('p', { classe: 'estado-texto', texto: mensagem }),
      botao,
    ]),
  );
}

/**
 * Sai do estado (carregando, vazio ou erro) para a página montar o conteúdo.
 * @param {Element} alvo
 */
export function limparEstado(alvo) {
  alvo.removeAttribute('aria-busy');
  limpar(alvo);
}
