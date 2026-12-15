// Rodapé "carimbo de prancha" (igual em todas as páginas públicas).
// Basta a página ter <footer class="carimbo" data-rodape></footer> e carregar este arquivo:
//   <script type="module" src="../js/componentes/rodape.js"></script>
//
// Dados da empresa: contexto/projeto.md (fatos confirmados).

import { PAGINAS } from '../config.js';
import { criar } from '../utils/dom.js';

const rotulo = (texto) => criar('p', { classe: 'prancha-rotulo', texto });
const link = (texto, endereco) => criar('a', { texto, atributos: { href: endereco } });

function celula(filhos, extra = '') {
  return criar('div', { classe: `prancha-celula ${extra}`.trim() }, filhos);
}

export function montarRodape(alvo = document.querySelector('[data-rodape]')) {
  if (!alvo) return;

  const empresa = celula([
    rotulo('Empresa'),
    criar('p', { classe: 'prancha-destaque', texto: 'ECOCAIXAS Pré-Moldados Ltda.' }),
    criar('p', { classe: 'prancha-apoio', texto: 'Artefatos de concreto pré-fabricados' }),
  ]);

  const navegacao = celula([
    rotulo('Navegação'),
    criar('nav', { classe: 'prancha-lista', atributos: { 'aria-label': 'Rodapé' } }, [
      link('Produtos', PAGINAS.produtos),
      link('Fale com o Humanize', PAGINAS.assistente),
      link('Sobre', PAGINAS.sobre),
    ]),
  ]);

  const contato = celula([
    rotulo('Contato'),
    criar('address', { classe: 'prancha-lista' }, [
      // Os dois fixos na mesma linha, separados por barra (a barra é só visual).
      criar('span', { classe: 'prancha-linha' }, [
        link('(31) 3671-4912', 'tel:+553136714912'),
        criar('span', { texto: '/', atributos: { 'aria-hidden': 'true' } }),
        link('(31) 3098-0243', 'tel:+553130980243'),
      ]),
      link('(31) 98895-3637', 'tel:+5531988953637'),
      link('ecocaixas@yahoo.com.br', 'mailto:ecocaixas@yahoo.com.br'),
    ]),
  ]);

  // A política de privacidade saiu do rodapé (P4 da revisão, 15/12/2026): ela não existe.
  // A pendência continua no projeto.md; se a política for escrita, o link volta para esta célula.
  const legal = celula([
    rotulo('Equipe'),
    criar('div', { classe: 'prancha-lista' }, [
      link('Acesso da equipe', PAGINAS.painelLogin),
    ]),
  ]);

  const fabrica = celula(
    [
      rotulo('Fábrica'),
      criar('p', { classe: 'prancha-destaque', texto: 'Sabará (MG)' }),
      criar('p', { classe: 'prancha-apoio', texto: 'Desde 2008' }),
    ],
    'prancha-celula-final',
  );

  const pe = criar('div', { classe: 'carimbo-pe' }, [
    criar('p', {
      // Frase padrão sobre medidas (J3 da revisão, 15/12/2026): a mesma do Catálogo e do Detalhe.
      texto: '© 2026 ECOCAIXAS Pré-Moldados Ltda. · Dúvidas sobre as medidas? Consulte o Humanize ou fale com a nossa equipe.',
    }),
    criar('p', { texto: 'Nossos rios agradecem' }),
  ]);

  alvo.replaceChildren(
    criar('div', { classe: 'container' }, [
      criar('div', { classe: 'prancha' }, [empresa, navegacao, contato, legal, fabrica]),
      pe,
    ]),
  );
}

montarRodape();
