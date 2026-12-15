// Cartão de produto (catálogo; depois também em "outros produtos" no detalhe).
// Todo texto vem dos dados do catálogo e entra com textContent (helpers de utils/dom.js).
// O visual está em css/componentes.css (.cartao) e css/paginas/catalogo.css.
//
// Uso:
//   import { criarCartaoProduto } from '../componentes/cartao-produto.js';
//   const cartao = criarCartaoProduto(produto, { aplicacoes, comparar: { marcado, aoMudar } });

import { PAGINAS } from '../config.js';
import { criar } from '../utils/dom.js';

/** Endereço do detalhe do produto (decisão 4A: produto.html?produto=<slug>). */
export function enderecoDoProduto(slug) {
  return `${PAGINAS.produto}?produto=${encodeURIComponent(slug)}`;
}

/**
 * Linha de destaque do cartão:
 * caixas de passagem → "Tamanhos: 20, 30, …" (resumo_card); caixas sifonadas → "Volume: 31 litros"
 * (a capacidade já é a descrição oficial do produto, ex.: "Até 2 pias/tanques.").
 */
function linhaDeDestaque(produto) {
  if (produto.resumo_card) return produto.resumo_card;
  if (typeof produto.volume_l === 'number') return `Volume: ${produto.volume_l} litros`;
  return null;
}

function criarFoto(produto) {
  const foto = produto.fotos?.[0];
  const conteudo = foto
    ? criar('img', {
        atributos: {
          src: foto,
          alt: '', // o nome do produto vem logo abaixo; a foto não precisa repetir
          loading: 'lazy',
          decoding: 'async',
        },
      })
    : criar('div', { classe: 'foto-vazia', texto: `Foto: ${produto.nome}` });
  return criar('div', { classe: 'cartao-foto' }, [conteudo]);
}

/**
 * Cria o cartão de um produto.
 *
 * @param {import('../api/catalogo.js').Produto} produto
 * @param {object} [opcoes]
 * @param {Map<string, {slug: string, nome: string}>} [opcoes.aplicacoes] aplicações por slug (para os chips)
 * @param {'h2'|'h3'|'h4'} [opcoes.nivelTitulo='h3']
 * @param {{ marcado: boolean, aoMudar: (marcado: boolean, caixa: HTMLInputElement) => void }} [opcoes.comparar]
 *        sem esta opção, o cartão não tem a caixa "Comparar"
 * @returns {HTMLElement}
 */
export function criarCartaoProduto(produto, { aplicacoes = new Map(), nivelTitulo = 'h3', comparar } = {}) {
  const chips = (produto.aplicacoes || [])
    .map((slug) => aplicacoes.get(slug))
    .filter(Boolean)
    .map((aplicacao) => criar('li', { classe: `chip chip-${aplicacao.slug}`, texto: aplicacao.nome }));

  const destaque = linhaDeDestaque(produto);

  const verDetalhes = criar(
    'a',
    // O link cobre o cartão inteiro (classe cartao-link, J1 da revisão de 15/12/2026): clicar na foto
    // ou no nome também abre o detalhe. A caixa "Comparar" fica por cima e continua separada.
    { classe: 'link-seta cartao-link', atributos: { href: enderecoDoProduto(produto.slug) } },
    [
      'Ver detalhes',
      criar('span', { classe: 'visualmente-oculto', texto: `: ${produto.nome}` }),
      criar('span', { classe: 'seta', texto: '→', atributos: { 'aria-hidden': 'true' } }),
    ],
  );

  let caixaComparar = null;
  if (comparar) {
    const caixa = criar('input', {
      atributos: { type: 'checkbox', 'data-comparar': produto.slug },
    });
    caixa.checked = Boolean(comparar.marcado);
    caixa.addEventListener('change', () => comparar.aoMudar(caixa.checked, caixa));

    caixaComparar = criar('label', { classe: 'marcar' }, [
      caixa,
      'Comparar',
      criar('span', { classe: 'visualmente-oculto', texto: ` ${produto.nome}` }),
    ]);
  }

  return criar(
    'article',
    {
      classe: `cartao cartao-interativo cartao-produto${comparar?.marcado ? ' cartao-selecionado' : ''}`,
      atributos: { 'data-produto': produto.slug },
    },
    [
      criarFoto(produto),
      criar('div', { classe: 'cartao-corpo' }, [
        chips.length
          ? criar('ul', { classe: 'chips', atributos: { 'aria-label': 'Aplicações' } }, chips)
          : null,
        criar(nivelTitulo, { classe: 'cartao-titulo', texto: produto.nome }),
        produto.descricao ? criar('p', { classe: 'cartao-texto', texto: produto.descricao }) : null,
        destaque ? criar('p', { classe: 'cartao-destaque', texto: destaque }) : null,
        criar('div', { classe: 'cartao-pe' }, [verDetalhes, caixaComparar]),
      ]),
    ],
  );
}
