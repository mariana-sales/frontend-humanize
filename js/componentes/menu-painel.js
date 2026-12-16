// Menu lateral do painel (todas as páginas do painel, menos o login).
// A página precisa de: <aside class="painel-menu" data-menu-painel></aside> antes do <main>.
//
// Uso:
//   const { menu } = await abrirPainel({ area });   // acesso-painel.js confirma o perfil e monta o menu
//   menu.atualizarNovas(4);   // contador "4 novas" ao lado de Solicitações
//
//   - mostra só o perfil, sem o nome do usuário;
//   - "Produtos" só para admin;
//   - no celular o menu vira uma barra compacta no topo (painel.css);
//   - modo de exemplo: faixa "Dados de exemplo" no topo do conteúdo.

import { PAGINAS, IMAGENS, DADOS_DE_EXEMPLO } from '../config.js';
import { criar, definirTexto } from '../utils/dom.js';

const PERFIS = { admin: 'Administrador', funcionario: 'Funcionário' };

// Ícones (traço, 20 px). Montados com createElementNS: SVG não é HTML.
const ICONES = {
  solicitacoes: ['M4 5h16v11H9l-5 4z'],
  produtos: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5', 'M12 12v9'],
};

function icone(nome) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [atributo, valor] of Object.entries({
    viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.8', 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
    'aria-hidden': 'true', focusable: 'false',
  })) svg.setAttribute(atributo, valor);
  for (const d of ICONES[nome]) {
    const caminho = document.createElementNS(ns, 'path');
    caminho.setAttribute('d', d);
    svg.append(caminho);
  }
  return svg;
}

// Página atual: "page" no próprio link; "true" no detalhe da solicitação (fica em Solicitações).
function estado(endereco, extras = []) {
  const atual = window.location.pathname;
  const caminho = (url) => new URL(url).pathname;
  if (caminho(endereco) === atual) return 'page';
  if (extras.some((url) => caminho(url) === atual)) return 'true';
  return null;
}

/**
 * Monta o menu e devolve o que a página pode atualizar.
 * @param {{ perfil: 'admin'|'funcionario'|null }} sessao  null = perfil ainda não confirmado pelo back
 * @returns {{ atualizarNovas: (quantidade: number|null) => void }}
 */
export function montarMenuPainel(sessao) {
  const alvo = document.querySelector('[data-menu-painel]');
  if (!alvo || !sessao) return { atualizarNovas() {} };

  const contador = criar('span', { classe: 'contador', atributos: { hidden: true } });

  const itens = [
    criar('li', {}, [
      criar(
        'a',
        {
          classe: 'painel-menu-link',
          atributos: {
            href: PAGINAS.painelSolicitacoes,
            'aria-current': estado(PAGINAS.painelSolicitacoes, [PAGINAS.painelSolicitacao]),
          },
        },
        [icone('solicitacoes'), criar('span', { classe: 'painel-menu-rotulo', texto: 'Solicitações' }), contador],
      ),
    ]),
  ];

  if (sessao.perfil === 'admin') {
    itens.push(
      criar('li', {}, [
        criar(
          'a',
          {
            classe: 'painel-menu-link',
            atributos: { href: PAGINAS.painelGestaoProdutos, 'aria-current': estado(PAGINAS.painelGestaoProdutos) },
          },
          [
            icone('produtos'),
            criar('span', { classe: 'painel-menu-rotulo', texto: 'Produtos' }),
            criar('span', { classe: 'painel-menu-marca', texto: 'admin' }),
          ],
        ),
      ]),
    );
  }

  const sair = criar('button', { classe: 'botao botao-secundario botao-pequeno painel-sair', texto: 'Sair', atributos: { type: 'button' } });
  // A sessão só é apagada no login (?sair=1). Assim, se a página tiver
  // mudanças não salvas e a pessoa escolher ficar, ela continua com a sessão.
  sair.addEventListener('click', () => {
    window.location.replace(`${PAGINAS.painelLogin}?sair=1`);
  });

  alvo.replaceChildren(
    criar('div', { classe: 'painel-menu-topo' }, [
      criar('a', { classe: 'painel-menu-logo', atributos: { href: PAGINAS.painelSolicitacoes } }, [
        criar('img', {
          atributos: { src: IMAGENS.logo, alt: 'ECOCAIXAS – Solicitações', width: 194, height: 57 },
        }),
      ]),
      criar('p', { classe: 'painel-menu-nome', texto: 'Painel de atendimento' }),
    ]),
    criar('nav', { classe: 'painel-menu-nav', atributos: { 'aria-label': 'Menu do painel' } }, [
      criar('ul', { classe: 'painel-menu-lista' }, itens),
    ]),
    criar('div', { classe: 'painel-menu-usuario' }, [
      criar('p', { classe: 'painel-menu-perfil', texto: PERFIS[sessao.perfil] || '' }),
      sair,
    ]),
  );

  if (DADOS_DE_EXEMPLO) mostrarFaixaExemplo();

  return {
    atualizarNovas(quantidade) {
      if (!quantidade) {
        contador.hidden = true;
        definirTexto(contador, '');
        return;
      }
      definirTexto(contador, quantidade === 1 ? '1 nova' : `${quantidade} novas`);
      contador.hidden = false;
    },
  };
}

/** Modo de exemplo: faixa no topo do conteúdo para ninguém confundir com dados reais. */
function mostrarFaixaExemplo() {
  const main = document.querySelector('main');
  if (!main || main.querySelector('.painel-faixa-exemplo')) return;
  main.prepend(
    criar('p', { classe: 'painel-faixa-exemplo', atributos: { role: 'note' } }, [
      criar('strong', { texto: 'Dados de exemplo' }),
      ' – sem ligação com o back. Nomes e números são fictícios.',
    ]),
  );
}
