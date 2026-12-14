// Cabeçalho do site (todas as páginas públicas).
// Basta a página ter <header class="topo" data-cabecalho></header> e carregar este arquivo:
//   <script type="module" src="../js/componentes/cabecalho.js"></script>
//
// Item ativo do menu:
//   - aria-current="page" no link da página em que a pessoa está;
//   - aria-current="true" na seção (ex.: produto.html e comparar.html ficam em "Produtos").
//     A seção vem do <body data-secao="...">: inicio | produtos | sobre | humanize.

import { PAGINAS, IMAGENS } from '../config.js';
import { criar } from '../utils/dom.js';

const ITENS_MENU = [
  { rotulo: 'Início', endereco: PAGINAS.inicio, secao: 'inicio' },
  { rotulo: 'Produtos', endereco: PAGINAS.produtos, secao: 'produtos' },
  { rotulo: 'Sobre', endereco: PAGINAS.sobre, secao: 'sobre' },
];

// Caminho da página sem ?busca e #âncora; "/pasta/" vira "/pasta/index.html".
function caminhoDe(endereco) {
  const caminho = new URL(endereco, window.location.href).pathname;
  return caminho.endsWith('/') ? `${caminho}index.html` : caminho;
}

function estadoAtual(endereco, secao) {
  if (caminhoDe(endereco) === caminhoDe(window.location.href)) return 'page';
  if (secao && secao === document.body.dataset.secao) return 'true';
  return null;
}

export function montarCabecalho(alvo = document.querySelector('[data-cabecalho]')) {
  if (!alvo) return;

  const logo = criar('a', { classe: 'topo-logo', atributos: { href: PAGINAS.inicio } }, [
    criar('img', {
      atributos: {
        src: IMAGENS.logo,
        alt: 'EcoCaixas – Artefatos de concreto pré-fabricados. Página inicial',
        width: 194,
        height: 57,
      },
    }),
  ]);

  const itens = ITENS_MENU.map((item) =>
    criar('li', {}, [
      criar('a', {
        classe: 'menu-link',
        texto: item.rotulo,
        atributos: { href: item.endereco, 'aria-current': estadoAtual(item.endereco, item.secao) },
      }),
    ]),
  );

  const botaoHumanize = criar('li', { classe: 'menu-acao' }, [
    criar(
      'a',
      {
        classe: 'botao botao-primario botao-pequeno',
        atributos: {
          href: PAGINAS.assistente,
          'aria-current': estadoAtual(PAGINAS.assistente, 'humanize'),
        },
      },
      [criar('span', { classe: 'ponto-vivo', atributos: { 'aria-hidden': 'true' } }), 'Fale com o Humanize'],
    ),
  ]);

  const menu = criar('nav', { classe: 'menu', atributos: { 'aria-label': 'Menu principal' } }, [
    criar('ul', { classe: 'menu-lista' }, [...itens, botaoHumanize]),
  ]);

  alvo.replaceChildren(criar('div', { classe: 'container topo-conteudo' }, [logo, menu]));
}

montarCabecalho();
