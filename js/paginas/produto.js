// Página Detalhe do produto (pages/produto.html?produto=<slug>, decisão 4A).
// Caminho (Produtos › Categoria › Produto), galeria, dados do catálogo, tabela de tamanhos,
// "Ver medidas", botões Humanize e comparação, outros produtos da mesma categoria e estados.
//
// Decisões de 14/12/2026 (contexto/planejamento.md, etapa 5):
//   1A  "Outros produtos" são da mesma categoria, até 4, com "Ver todos".
//   2   Caixas de passagem: "Ver medidas" em cada linha da tabela (uma imagem por tamanho).
//   3   Sem "(foto 1)" nas opções (tirado em js/api/catalogo.js) e sem "Foto 1" escrito nas miniaturas.
//   4   Nada "a confirmar com a empresa" aparece (revisto em 14/12/2026): o dado fica de fora.
//   5A  Botão "✓ Na comparação" + link "Ver comparação (N)" (sem a barra do catálogo).
//   6B  "Tirar dúvida com o Humanize" é um link simples para o assistente.
//
// A DISCUTIR COM O BACK (item 3 do contexto/backend.md): não há rota de detalhe; por enquanto
// o produto é procurado pelo slug no catálogo provisório (opção B, js/api/catalogo.js).
//
// Todo texto dos dados entra com textContent (utils/dom.js).

import { PAGINAS } from '../config.js';
import { obterCatalogo } from '../api/catalogo.js';
import { criarCartaoProduto } from '../componentes/cartao-produto.js';
import { mostrarAviso, mostrarCarregando, mostrarErro, mostrarVazio, limparEstado } from '../componentes/alerta.js';
import { adicionar, criar, definirTexto, enderecoSeguro, limpar } from '../utils/dom.js';
import { lerComparacao, salvarComparacao, podeAdicionar, enderecoDaComparacao, podeComparar } from '../utils/comparacao.js';

const QUANTIDADE_OUTROS = 4;
const TITULO_DO_SITE = 'ECOCAIXAS';

// Nome de cada lista de opções (chave em "opcoes" no catalogo.json).
const NOMES_DAS_OPCOES = { tampa: 'Tampa', modelo: 'Modelo' };

// Colunas da tabela de tamanhos. Só entram as que algum tamanho do produto tem.
const COLUNAS_DE_TAMANHO = [
  { chave: 'medida_interna_cm', titulo: 'Medida interna (cm)' },
  { chave: 'medida_externa_cm', titulo: 'Medida externa (cm, L×C×A)' },
  { chave: 'peso_aprox_kg', titulo: 'Peso aprox.', formatar: (valor) => `${valor} kg` },
  { chave: 'grelha_opcional', titulo: 'Grelha opcional' },
];

const elementos = {
  caminho: document.querySelector('[data-caminho]'),
  detalhe: document.querySelector('[data-detalhe]'),
  outros: document.querySelector('[data-outros]'),
  outrosTitulo: document.querySelector('[data-outros-titulo]'),
  outrosTodos: document.querySelector('[data-outros-todos]'),
  outrosLista: document.querySelector('[data-outros-lista]'),
  medidas: document.querySelector('[data-medidas]'),
  medidasTitulo: document.querySelector('[data-medidas-titulo]'),
  medidasImagem: document.querySelector('[data-medidas-imagem]'),
  medidasFechar: document.querySelector('[data-medidas-fechar]'),
};

/** Dados carregados e índices por slug. */
const dados = {
  produtos: [],
  produtoPorSlug: new Map(),
  categoriaPorSlug: new Map(),
  aplicacaoPorSlug: new Map(),
};

/** Produto desta página. */
let produto = null;
/** Slugs escolhidos para comparar (utils/comparacao.js). */
let selecionados = [];
/** Partes da página que mudam com a comparação. */
const comparacao = { botao: null, info: null, anuncio: null };

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

function seta() {
  return criar('span', { classe: 'seta', texto: '→', atributos: { 'aria-hidden': 'true' } });
}

/** Ícone de seta (‹ ›) da galeria, o mesmo desenho do carrossel da Início. */
function iconeSeta(desenho) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const atributos = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2.2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  };
  for (const [nome, valor] of Object.entries(atributos)) svg.setAttribute(nome, valor);
  const caminho = document.createElementNS(ns, 'path');
  caminho.setAttribute('d', desenho);
  svg.append(caminho);
  return svg;
}

function plural(quantidade, singular, varios) {
  return `${quantidade} ${quantidade === 1 ? singular : varios}`;
}

function enderecoDaCategoria(slug) {
  return `${PAGINAS.produtos}?categoria=${encodeURIComponent(slug)}`;
}

// ---------------------------------------------------------------------------
// Caminho: Produtos › Categoria › Produto
// ---------------------------------------------------------------------------

function montarCaminho(partes) {
  const itens = partes.map(({ texto, endereco }, indice) => {
    const ultimo = indice === partes.length - 1;
    return criar('li', {}, [
      ultimo || !endereco
        ? criar('span', { texto, atributos: { 'aria-current': ultimo ? 'page' : null } })
        : criar('a', { texto, atributos: { href: endereco } }),
    ]);
  });
  elementos.caminho.replaceChildren(criar('ol', { classe: 'caminho-lista' }, itens));
}

// ---------------------------------------------------------------------------
// Galeria: setas sobre a foto (sem troca automática), pontos e miniaturas numeradas
// ---------------------------------------------------------------------------

function montarGaleria() {
  const fotos = produto.fotos || [];
  const galeria = criar('section', { classe: 'galeria entra', atributos: { 'aria-label': 'Fotos do produto', style: '--i:0' } });

  if (!fotos.length) {
    galeria.append(
      criar('div', { classe: 'galeria-palco' }, [criar('div', { classe: 'foto-vazia', texto: `Foto: ${produto.nome}` })]),
    );
    return galeria;
  }

  const foto = criar('img', { classe: 'galeria-foto', atributos: { decoding: 'async' } });
  const palco = criar('div', { classe: 'galeria-palco' }, [foto]);
  galeria.append(palco);

  if (fotos.length === 1) {
    foto.src = fotos[0];
    foto.alt = produto.nome;
    return galeria;
  }

  let atual = 0;
  const anuncio = criar('p', { classe: 'visualmente-oculto', atributos: { 'aria-live': 'polite' } });
  const pontos = fotos.map(() => criar('span', { classe: 'galeria-ponto' }));
  const miniaturas = fotos.map((endereco, indice) => {
    // Sem texto visível: o nome do botão é só para o leitor de tela.
    const botao = criar('button', {
      classe: 'galeria-miniatura',
      atributos: { type: 'button', 'aria-label': `Ver foto ${indice + 1} de ${fotos.length}` },
    }, [
      criar('img', { atributos: { src: endereco, alt: '', loading: 'lazy', decoding: 'async' } }),
    ]);
    botao.addEventListener('click', () => mostrar(indice));
    return criar('li', {}, [botao]);
  });

  function mostrar(indice, anunciar = true) {
    atual = (indice + fotos.length) % fotos.length;
    foto.src = fotos[atual];
    foto.alt = `${produto.nome} – foto ${atual + 1} de ${fotos.length}`;
    pontos.forEach((ponto, i) => ponto.classList.toggle('ativo', i === atual));
    miniaturas.forEach((item, i) => item.firstChild.setAttribute('aria-pressed', String(i === atual)));
    if (anunciar) definirTexto(anuncio, `Foto ${atual + 1} de ${fotos.length}`);
  }

  const anterior = criar('button', {
    classe: 'galeria-seta galeria-seta-anterior',
    atributos: { type: 'button', 'aria-label': 'Foto anterior' },
  }, [iconeSeta('M15 6l-6 6 6 6')]);
  const proxima = criar('button', {
    classe: 'galeria-seta galeria-seta-proxima',
    atributos: { type: 'button', 'aria-label': 'Próxima foto' },
  }, [iconeSeta('M9 6l6 6-6 6')]);
  anterior.addEventListener('click', () => mostrar(atual - 1));
  proxima.addEventListener('click', () => mostrar(atual + 1));

  palco.append(
    anterior,
    proxima,
    criar('div', { classe: 'galeria-pontos', atributos: { 'aria-hidden': 'true' } }, pontos),
    anuncio,
  );
  galeria.append(criar('ul', { classe: 'galeria-miniaturas' }, miniaturas));

  // Setas do teclado quando o foco está na galeria.
  galeria.addEventListener('keydown', (evento) => {
    if (evento.key === 'ArrowLeft') mostrar(atual - 1);
    else if (evento.key === 'ArrowRight') mostrar(atual + 1);
    else return;
    evento.preventDefault();
  });

  mostrar(0, false);
  return galeria;
}

// ---------------------------------------------------------------------------
// Dados do produto: ficha, opções, observações e tabela de tamanhos
// ---------------------------------------------------------------------------

/** Tamanhos que têm mais do que o nome (medidas, peso, grelha ou imagem) vão para a tabela. */
function tamanhosEmTabela() {
  const tamanhos = Array.isArray(produto.tamanhos) ? produto.tamanhos : [];
  const temDetalhe = tamanhos.some(
    (tamanho) => tamanho.imagem_medidas || COLUNAS_DE_TAMANHO.some(({ chave }) => tamanho[chave] != null),
  );
  return temDetalhe ? tamanhos : [];
}

function linhaDaFicha(rotulo, valor) {
  const conteudo = Array.isArray(valor)
    ? criar('ul', { classe: 'ficha-lista' }, valor.map((item) => criar('li', { texto: item })))
    : valor instanceof Node
      ? valor
      : criar('span', { texto: valor });
  return criar('div', { classe: 'ficha-linha' }, [
    criar('dt', { texto: rotulo }),
    criar('dd', {}, [conteudo]),
  ]);
}

function montarFicha() {
  const linhas = [];

  if (typeof produto.volume_l === 'number') linhas.push(linhaDaFicha('Volume', `${produto.volume_l} litros`));
  // Nas sifonadas a descrição oficial já é a capacidade ("Até 6 pias/tanques."): não repete.
  const semPonto = (texto) => String(texto ?? '').trim().replace(/\.$/, '');
  if (produto.capacidade && semPonto(produto.capacidade) !== semPonto(produto.descricao)) {
    linhas.push(linhaDaFicha('Capacidade', produto.capacidade));
  }
  if (produto.medida_cm) linhas.push(linhaDaFicha('Medidas', `${produto.medida_cm} cm`));
  if (produto.medidas) linhas.push(linhaDaFicha('Medidas', produto.medidas));
  if (typeof produto.peso_aprox_kg === 'number') linhas.push(linhaDaFicha('Peso aprox.', `${produto.peso_aprox_kg} kg`));

  const tamanhos = Array.isArray(produto.tamanhos) ? produto.tamanhos : [];
  if (tamanhos.length) {
    if (tamanhosEmTabela().length) {
      // A tabela fica logo abaixo; aqui vai um resumo com o link para ela.
      linhas.push(
        linhaDaFicha(
          'Tamanhos',
          criar('a', { texto: `${plural(tamanhos.length, 'tamanho', 'tamanhos')} (ver tabela)`, atributos: { href: '#tamanhos' } }),
        ),
      );
    } else {
      linhas.push(linhaDaFicha('Tamanhos', tamanhos.map((tamanho) => tamanho.nome)));
    }
  }

  const opcoes = produto.opcoes && typeof produto.opcoes === 'object' ? produto.opcoes : {};
  for (const [chave, lista] of Object.entries(opcoes)) {
    if (!Array.isArray(lista) || !lista.length) continue;
    const nome = NOMES_DAS_OPCOES[chave] || chave.charAt(0).toUpperCase() + chave.slice(1);
    linhas.push(linhaDaFicha(nome, lista));
  }

  return linhas.length ? criar('dl', { classe: 'ficha' }, linhas) : null;
}

function botaoVerMedidas(imagem, titulo, nomeAcessivel) {
  const botao = criar('button', { classe: 'botao botao-secundario botao-pequeno', atributos: { type: 'button' } }, [
    'Ver medidas',
    nomeAcessivel ? criar('span', { classe: 'visualmente-oculto', texto: ` – ${nomeAcessivel}` }) : null,
  ]);
  botao.addEventListener('click', () => abrirMedidas(imagem, titulo, botao));
  return botao;
}

function montarTabelaDeTamanhos() {
  const tamanhos = tamanhosEmTabela();
  if (!tamanhos.length) return null;

  const colunas = COLUNAS_DE_TAMANHO.filter(({ chave }) => tamanhos.some((tamanho) => tamanho[chave] != null));
  const comImagem = tamanhos.some((tamanho) => tamanho.imagem_medidas);

  const cabecalho = criar('tr', {}, [
    criar('th', { texto: 'Tamanho', atributos: { scope: 'col' } }),
    ...colunas.map(({ titulo }) => criar('th', { texto: titulo, atributos: { scope: 'col' } })),
    comImagem ? criar('th', { texto: 'Imagem com cotas', atributos: { scope: 'col' } }) : null,
  ]);

  const linhas = tamanhos.map((tamanho) =>
    criar('tr', {}, [
      criar('th', { texto: tamanho.nome, atributos: { scope: 'row' } }),
      ...colunas.map(({ chave, formatar }) => {
        const valor = tamanho[chave];
        return criar('td', { texto: valor == null ? '—' : formatar ? formatar(valor) : valor });
      }),
      comImagem
        ? criar('td', {}, [
            tamanho.imagem_medidas
              ? botaoVerMedidas(tamanho.imagem_medidas, `Medidas – ${tamanho.nome}`, tamanho.nome)
              : '—',
          ])
        : null,
    ]),
  );

  return criar('section', { classe: 'produto-tamanhos', atributos: { 'aria-labelledby': 'tamanhos' } }, [
    criar('h2', { classe: 'produto-secao-titulo', texto: 'Tamanhos', atributos: { id: 'tamanhos', tabindex: '-1' } }),
    criar('div', {
      classe: 'tabela-rolagem',
      atributos: { role: 'region', 'aria-labelledby': 'tamanhos', tabindex: '0' },
    }, [
      criar('table', { classe: 'tabela' }, [
        criar('thead', {}, [cabecalho]),
        criar('tbody', {}, linhas),
      ]),
    ]),
  ]);
}

// ---------------------------------------------------------------------------
// Comparação (regra em utils/comparacao.js: até 3, mesma categoria)
// ---------------------------------------------------------------------------

function montarAcoes() {
  const humanize = criar('a', { classe: 'botao botao-primario', atributos: { href: PAGINAS.assistente } }, [
    'Tirar dúvida com o Humanize',
    seta(),
  ]);

  // Categoria sem comparação (Diversos, T5 da revisão): só o botão do Humanize.
  if (!podeComparar(produto)) {
    return criar('div', { classe: 'produto-acoes' }, [criar('div', { classe: 'produto-botoes' }, [humanize])]);
  }

  comparacao.botao = criar('button', { classe: 'botao botao-secundario', atributos: { type: 'button' } });
  comparacao.botao.addEventListener('click', alternarComparacao);
  comparacao.info = criar('p', { classe: 'produto-comparacao' });
  comparacao.anuncio = criar('p', { classe: 'visualmente-oculto', atributos: { role: 'status' } });

  return criar('div', { classe: 'produto-acoes' }, [
    criar('div', { classe: 'produto-botoes' }, [humanize, comparacao.botao]),
    comparacao.info,
    comparacao.anuncio,
  ]);
}

function alternarComparacao() {
  if (selecionados.includes(produto.slug)) {
    selecionados = selecionados.filter((slug) => slug !== produto.slug);
    salvarComparacao(selecionados);
    atualizarComparacao();
    definirTexto(comparacao.anuncio, 'Produto retirado da comparação.');
    return;
  }

  const resultado = podeAdicionar(selecionados, produto.slug, dados);
  if (!resultado.pode) {
    mostrarAviso(
      resultado.outraCategoria
        ? `${resultado.mensagem} Use "Limpar" no catálogo para começar outra comparação.`
        : resultado.mensagem,
    );
    return;
  }

  selecionados = [...selecionados, produto.slug];
  salvarComparacao(selecionados);
  atualizarComparacao();
  definirTexto(comparacao.anuncio, 'Produto adicionado à comparação.');
}

function atualizarComparacao() {
  if (!comparacao.botao) return;
  const marcado = selecionados.includes(produto.slug);

  comparacao.botao.setAttribute('aria-pressed', String(marcado));
  comparacao.botao.classList.toggle('produto-comparar-marcado', marcado);
  definirTexto(comparacao.botao, marcado ? '✓ Na comparação' : '+ Adicionar à comparação');

  limpar(comparacao.info);
  if (selecionados.length >= 2) {
    comparacao.info.append(
      criar('a', { classe: 'link-seta', atributos: { href: enderecoDaComparacao(selecionados) } }, [
        `Ver comparação (${selecionados.length})`,
        seta(),
      ]),
    );
  } else if (marcado) {
    comparacao.info.append(
      'Escolha mais 1 produto desta categoria para comparar. ',
      criar('a', { texto: 'Ver produtos da categoria', atributos: { href: enderecoDaCategoria(produto.categoria) } }),
    );
  }
}

// ---------------------------------------------------------------------------
// Janela "Ver medidas"
// ---------------------------------------------------------------------------

let origemDaJanela = null;

function abrirMedidas(imagem, titulo, botao) {
  const endereco = enderecoSeguro(imagem);
  if (!endereco) return;

  // Navegador sem <dialog>: abre a imagem na própria aba.
  if (typeof elementos.medidas.showModal !== 'function') {
    window.location.href = endereco;
    return;
  }

  definirTexto(elementos.medidasTitulo, titulo);
  elementos.medidasImagem.src = endereco;
  elementos.medidasImagem.alt = `${titulo}: desenho com as cotas`;
  origemDaJanela = botao;
  elementos.medidas.showModal();
}

function iniciarJanela() {
  elementos.medidasFechar.addEventListener('click', () => elementos.medidas.close());
  // Clique fora da imagem (no fundo escurecido) também fecha.
  elementos.medidas.addEventListener('click', (evento) => {
    if (evento.target === elementos.medidas) elementos.medidas.close();
  });
  // Esc já fecha (próprio do <dialog>). Ao fechar, o foco volta ao botão que abriu.
  elementos.medidas.addEventListener('close', () => {
    origemDaJanela?.focus();
    origemDaJanela = null;
  });
}

// ---------------------------------------------------------------------------
// Outros produtos da mesma categoria (decisão 1A)
// ---------------------------------------------------------------------------

/** Os próximos produtos da categoria, na ordem do catálogo, a partir deste (e voltando ao começo). */
function outrosDaCategoria() {
  const mesmaCategoria = dados.produtos.filter((item) => item.categoria === produto.categoria);
  const posicao = mesmaCategoria.findIndex((item) => item.slug === produto.slug);
  const seguintes = [...mesmaCategoria.slice(posicao + 1), ...mesmaCategoria.slice(0, posicao)];
  return seguintes.slice(0, QUANTIDADE_OUTROS);
}

function montarOutros() {
  const outros = outrosDaCategoria();
  const categoria = dados.categoriaPorSlug.get(produto.categoria);
  if (!outros.length || !categoria) {
    elementos.outros.hidden = true;
    return;
  }

  definirTexto(elementos.outrosTitulo, categoria.nome);
  elementos.outrosTodos.href = enderecoDaCategoria(categoria.slug);
  elementos.outrosTodos.replaceChildren(
    'Ver todos',
    criar('span', { classe: 'visualmente-oculto', texto: ` os produtos de ${categoria.nome}` }),
    seta(),
  );
  elementos.outrosLista.replaceChildren(
    ...outros.map((item) => criar('li', {}, [criarCartaoProduto(item, { aplicacoes: dados.aplicacaoPorSlug })])),
  );
  elementos.outros.hidden = false;
}

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

function montarProduto() {
  const categoria = dados.categoriaPorSlug.get(produto.categoria);
  document.title = `${produto.nome} · ${TITULO_DO_SITE}`;

  montarCaminho([
    { texto: 'Produtos', endereco: PAGINAS.produtos },
    categoria ? { texto: categoria.nome, endereco: enderecoDaCategoria(categoria.slug) } : null,
    { texto: produto.nome },
  ].filter(Boolean));

  const chips = produto.aplicacoes
    .map((slug) => dados.aplicacaoPorSlug.get(slug))
    .filter(Boolean)
    .map((aplicacao) => criar('li', { classe: `chip chip-${aplicacao.slug}`, texto: aplicacao.nome }));

  const info = criar('div', { classe: 'produto-info entra', atributos: { style: '--i:1' } }, [
    criar('div', { classe: 'produto-etiquetas' }, [
      chips.length ? criar('ul', { classe: 'chips', atributos: { 'aria-label': 'Aplicações' } }, chips) : null,
      categoria ? criar('p', { classe: 'produto-categoria', texto: `Categoria: ${categoria.nome}` }) : null,
    ]),
    criar('h1', { classe: 'produto-nome', texto: produto.nome }),
    // Sem descrição confirmada (ex.: meio-fio), a página segue sem ela.
    produto.descricao ? criar('p', { classe: 'produto-descricao', texto: produto.descricao }) : null,
    montarFicha(),
    produto.imagem_medidas
      ? criar('div', { classe: 'produto-medidas' }, [
          botaoVerMedidas(produto.imagem_medidas, `Medidas – ${produto.nome}`),
        ])
      : null,
    montarAcoes(),
    criar('p', {
      classe: 'produto-aviso',
      texto: 'Dúvidas sobre as medidas? Consulte o Humanize ou fale com a nossa equipe.', // frase padrão (J3)
    }),
  ]);

  limparEstado(elementos.detalhe);
  // adicionar() ignora o que não existe (produto sem tabela de tamanhos).
  adicionar(elementos.detalhe, [
    criar('div', { classe: 'produto-topo' }, [montarGaleria(), info]),
    montarTabelaDeTamanhos(),
  ]);

  atualizarComparacao();
  montarOutros();
}

function mostrarNaoEncontrado() {
  document.title = `Produto não encontrado · ${TITULO_DO_SITE}`;
  montarCaminho([{ texto: 'Produtos', endereco: PAGINAS.produtos }, { texto: 'Produto não encontrado' }]);
  elementos.outros.hidden = true;
  mostrarVazio(elementos.detalhe, {
    titulo: 'Produto não encontrado',
    mensagem: 'O endereço pode estar incompleto ou o produto não está mais no catálogo. Veja todos os produtos ou conte ao Humanize o que você procura.',
    acao: { rotulo: 'Ver todos os produtos', endereco: PAGINAS.produtos },
  });
}

async function iniciar() {
  montarCaminho([{ texto: 'Produtos', endereco: PAGINAS.produtos }, { texto: 'Carregando…' }]);
  mostrarCarregando(elementos.detalhe, { quantidade: 2, mensagem: 'Carregando produto…' });

  let catalogo;
  try {
    catalogo = await obterCatalogo();
  } catch (erro) {
    mostrarErro(elementos.detalhe, {
      titulo: 'Não foi possível carregar o produto',
      mensagem: erro?.mensagem || 'Tente de novo em instantes.',
      aoTentarDeNovo: iniciar,
    });
    return;
  }

  dados.produtos = catalogo.produtos;
  dados.produtoPorSlug = new Map(catalogo.produtos.map((item) => [item.slug, item]));
  dados.categoriaPorSlug = new Map(catalogo.categorias.map((item) => [item.slug, item]));
  dados.aplicacaoPorSlug = new Map(catalogo.aplicacoes.map((item) => [item.slug, item]));

  const slug = new URLSearchParams(window.location.search).get('produto');
  produto = slug ? dados.produtoPorSlug.get(slug) : null;
  if (!produto) {
    mostrarNaoEncontrado();
    return;
  }

  selecionados = lerComparacao(dados.produtoPorSlug);
  montarProduto();
}

iniciarJanela();

// Volta para a página pelo histórico (cache do navegador): a comparação pode ter mudado em outra página.
window.addEventListener('pageshow', (evento) => {
  if (!evento.persisted || !produto) return;
  selecionados = lerComparacao(dados.produtoPorSlug);
  atualizarComparacao();
});

iniciar();
