// Balões da conversa do Humanize: cliente (verde, à direita) e IA (clara, à esquerda), e o "digitando…".
// O texto vem do cliente ou da IA: entra só com textContent (helpers de utils/dom.js).
// O visual está em css/paginas/assistente.css.
//
// Uso:
//   import { criarMensagem, criarDigitando } from '../componentes/mensagem-chat.js';
//   lista.append(criarMensagem('cliente', 'Preciso de uma caixa…'));

import { criar } from '../utils/dom.js';

const QUEM = {
  cliente: { classe: 'balao-cliente', leitor: 'Você: ' },
  ia: { classe: 'balao-ia', leitor: 'Humanize: ' },
};

/**
 * Um balão da conversa.
 * @param {'cliente'|'ia'} autor
 * @param {string} texto
 * @returns {HTMLElement}
 */
export function criarMensagem(autor, texto) {
  const { classe, leitor } = QUEM[autor] || QUEM.ia;
  // O leitor de tela ouve quem falou; na tela, a cor e o lado já dizem isso.
  return criar('li', { classe: `balao ${classe}` }, [
    criar('span', { classe: 'visualmente-oculto', texto: leitor }),
    String(texto ?? ''),
  ]);
}

/**
 * Os três pontos de "digitando…". Para o leitor de tela, o texto "Humanize está escrevendo".
 * @returns {HTMLElement}
 */
export function criarDigitando() {
  return criar('li', { classe: 'digitando' }, [
    criar('span', { classe: 'visualmente-oculto', texto: 'Humanize está escrevendo…' }),
    criar('i', { atributos: { 'aria-hidden': 'true' } }),
    criar('i', { atributos: { 'aria-hidden': 'true' } }),
    criar('i', { atributos: { 'aria-hidden': 'true' } }),
  ]);
}
