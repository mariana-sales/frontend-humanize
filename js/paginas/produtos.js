// Página Catálogo (pages/produtos.html).
// Abas de categoria + chips de aplicação + busca (os três juntos), filtros na URL,
// contador, cartões, estados (carregando, vazio, erro) e barra de comparação.
//
// URL: ?categoria=<slug>&aplicacao=<slug>&busca=<texto>  (slugs do catálogo)
//   - aba e chip criam um passo no histórico (o botão "voltar" desfaz o filtro);
//   - a busca só atualiza a URL, sem criar um passo por letra.
// Comparação: até 3 produtos da mesma categoria; vai para comparar.html?produtos=<slug>,<slug>.
// A seleção fica no sessionStorage para não se perder ao abrir um produto e voltar.
//
// Todo texto dos dados entra com textContent (utils/dom.js).

import { PAGINAS } from '../config.js';
import { obterCatalogo } from '../api/catalogo.js';
import { criarCartaoProduto } from '../componentes/cartao-produto.js';
import { mostrarAviso, mostrarCarregando, mostrarErro, mostrarVazio, limparEstado } from '../componentes/alerta.js';
import { criar, definirTexto, limpar } from '../utils/dom.js';
import {
  MAXIMO_COMPARAR,
  lerComparacao,
  salvarComparacao,
  podeAdicionar,
  enderecoDaComparacao,
  podeComparar,
} from '../utils/comparacao.js';

const ESPERA_BUSCA_MS = 250;
// Palavras que não ajudam a achar o produto ("caixa DE gordura", "caixa PARA esgoto").
const PALAVRAS_IGNORADAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'com', 'para', 'pra', 'um', 'uma']);

const elementos = {
  buscaForm: document.querySelector('[data-busca-form]'),
  busca: document.querySelector('[data-busca]'),
  categorias: document.querySelector('[data-categorias]'),
  aplicacoes: document.querySelector('[data-aplicacoes]'),
  categoriaInfo: document.querySelector('[data-categoria-info]'),
  listaTitulo: document.querySelector('[data-lista-titulo]'),
  contador: document.querySelector('[data-contador]'),
  produtos: document.querySelector('[data-produtos]'),
  comparacao: document.querySelector('[data-comparacao]'),
  comparacaoMiniaturas: document.querySelector('[data-comparacao-miniaturas]'),
  comparacaoTitulo: document.querySelector('[data-comparacao-titulo]'),
  comparacaoNomes: document.querySelector('[data-comparacao-nomes]'),
  comparacaoLimpar: document.querySelector('[data-comparacao-limpar]'),
  comparacaoIr: document.querySelector('[data-comparacao-ir]'),
};

/** Dados carregados e índices por slug. */
const dados = {
  categorias: [],
  aplicacoes: [],
  produtos: [],
  categoriaPorSlug: new Map(),
  aplicacaoPorSlug: new Map(),
  produtoPorSlug: new Map(),
  textoDeBusca: new Map(), // slug do produto → texto onde a busca procura
};

/** Filtros atuais (null = "Todas"). */
const filtro = { categoria: null, aplicacao: null, busca: '' };

/** Slugs marcados para comparar, na ordem em que foram marcados. */
let selecionados = [];

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

/** Minúsculas e sem acento: "Água" → "agua". */
function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

function palavrasDaBusca(texto) {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((palavra) => palavra && !PALAVRAS_IGNORADAS.has(palavra));
}

function plural(quantidade, singular, varios) {
  return `${quantidade} ${quantidade === 1 ? singular : varios}`;
}

// ---------------------------------------------------------------------------
// Dados
// ---------------------------------------------------------------------------

function prepararDados(catalogo) {
  dados.categorias = catalogo.categorias;
  dados.aplicacoes = catalogo.aplicacoes;
  dados.produtos = catalogo.produtos;
  dados.categoriaPorSlug = new Map(catalogo.categorias.map((item) => [item.slug, item]));
  dados.aplicacaoPorSlug = new Map(catalogo.aplicacoes.map((item) => [item.slug, item]));
  dados.produtoPorSlug = new Map(catalogo.produtos.map((item) => [item.slug, item]));

  // A busca olha nome, descrição, destaque, capacidade, categoria e aplicações.
  // Assim "caixa de gordura" acha as caixas sifonadas (categoria "Caixas sifonadas gordura/sabão").
  dados.textoDeBusca = new Map(
    catalogo.produtos.map((produto) => {
      const partes = [
        produto.nome,
        produto.descricao,
        produto.resumo_card,
        produto.capacidade,
        produto.medidas,
        typeof produto.volume_l === 'number' ? `${produto.volume_l} litros ${produto.volume_l}l` : '',
        dados.categoriaPorSlug.get(produto.categoria)?.nome,
        ...produto.aplicacoes.map((slug) => dados.aplicacaoPorSlug.get(slug)?.nome),
      ];
      return [produto.slug, normalizar(partes.filter(Boolean).join(' '))];
    }),
  );
}

function produtosFiltrados() {
  const palavras = palavrasDaBusca(filtro.busca);
  return dados.produtos.filter((produto) => {
    if (filtro.categoria && produto.categoria !== filtro.categoria) return false;
    if (filtro.aplicacao && !produto.aplicacoes.includes(filtro.aplicacao)) return false;
    if (palavras.length) {
      const texto = dados.textoDeBusca.get(produto.slug) || '';
      return palavras.every((palavra) => texto.includes(palavra));
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// URL
// ---------------------------------------------------------------------------

function lerFiltrosDaUrl() {
  const parametros = new URLSearchParams(window.location.search);
  const categoria = parametros.get('categoria');
  const aplicacao = parametros.get('aplicacao');
  // Slug desconhecido na URL é ignorado (vira "Todas").
  filtro.categoria = dados.categoriaPorSlug.has(categoria) ? categoria : null;
  filtro.aplicacao = dados.aplicacaoPorSlug.has(aplicacao) ? aplicacao : null;
  soltarAplicacaoSemProduto();
  filtro.busca = (parametros.get('busca') || '').slice(0, 80);
}

/** @param {'push'|'replace'} modo */
function gravarFiltrosNaUrl(modo) {
  const parametros = new URLSearchParams();
  if (filtro.categoria) parametros.set('categoria', filtro.categoria);
  if (filtro.aplicacao) parametros.set('aplicacao', filtro.aplicacao);
  if (filtro.busca.trim()) parametros.set('busca', filtro.busca.trim());

  const busca = parametros.toString();
  const endereco = `${window.location.pathname}${busca ? `?${busca}` : ''}`;
  if (endereco === `${window.location.pathname}${window.location.search}`) return;

  if (modo === 'push') window.history.pushState(null, '', endereco);
  else window.history.replaceState(null, '', endereco);
}

// ---------------------------------------------------------------------------
// Filtros: abas de categoria e chips de aplicação
// ---------------------------------------------------------------------------

function selosDaCategoria(categoria) {
  const selos = [];
  if (categoria.selo) selos.push(criar('span', { classe: 'selo selo-categoria', texto: categoria.selo }));
  // "Padrão COPASA" com contorno: fica escrito no site, porque o back não tem esse dado.
  if (categoria.slug === 'caixas-sifonadas') {
    selos.push(criar('span', { classe: 'selo selo-categoria selo-norma', texto: 'Padrão COPASA' }));
  }
  return selos;
}

function montarAbasDeCategoria() {
  const opcoes = [{ slug: null, nome: 'Todas' }, ...dados.categorias];
  const botoes = opcoes.map((categoria) => {
    const selos = categoria.slug ? selosDaCategoria(categoria) : [];
    const botao = criar(
      'button',
      { classe: 'catalogo-aba', atributos: { type: 'button', 'data-categoria': categoria.slug ?? '' } },
      [
        criar('span', { classe: 'catalogo-aba-nome', texto: categoria.nome }),
        selos.length ? criar('span', { classe: 'catalogo-aba-selos' }, selos) : null,
      ],
    );
    botao.addEventListener('click', () => trocarFiltro('categoria', categoria.slug));
    return botao;
  });
  elementos.categorias.replaceChildren(...botoes);
}

function montarChipsDeAplicacao() {
  const opcoes = [{ slug: null, nome: 'Todas' }, ...dados.aplicacoes];
  const botoes = opcoes.map((aplicacao) => {
    const botao = criar(
      'button',
      { classe: 'filtro', atributos: { type: 'button', 'data-aplicacao': aplicacao.slug ?? '' } },
      [
        aplicacao.slug
          ? criar('span', { classe: `bolinha bolinha-${aplicacao.slug}`, atributos: { 'aria-hidden': 'true' } })
          : null,
        aplicacao.nome,
      ],
    );
    botao.addEventListener('click', () => trocarFiltro('aplicacao', aplicacao.slug));
    return botao;
  });
  elementos.aplicacoes.replaceChildren(...botoes);
}

/**
 * Aplicações que têm produto na categoria escolhida.
 * Sem categoria ("Todas"), valem todas as que algum produto tem.
 * @returns {Set<string>}
 */
function aplicacoesComProduto() {
  const produtos = filtro.categoria
    ? dados.produtos.filter((produto) => produto.categoria === filtro.categoria)
    : dados.produtos;
  return new Set(produtos.flatMap((produto) => produto.aplicacoes));
}

/** A aplicação escolhida não tem produto na categoria nova: volta para "Todas". */
function soltarAplicacaoSemProduto() {
  if (filtro.aplicacao && !aplicacoesComProduto().has(filtro.aplicacao)) filtro.aplicacao = null;
}

/** Deixa abas, chips e busca iguais ao filtro atual. */
function sincronizarControles() {
  for (const botao of elementos.categorias.querySelectorAll('[data-categoria]')) {
    botao.setAttribute('aria-pressed', String((botao.dataset.categoria || null) === filtro.categoria));
  }
  const disponiveis = aplicacoesComProduto();
  for (const botao of elementos.aplicacoes.querySelectorAll('[data-aplicacao]')) {
    // Só aparecem as aplicações com produto na categoria; "Todas" fica sempre.
    botao.hidden = Boolean(botao.dataset.aplicacao) && !disponiveis.has(botao.dataset.aplicacao);
    botao.setAttribute('aria-pressed', String((botao.dataset.aplicacao || null) === filtro.aplicacao));
  }
  if (elementos.busca.value !== filtro.busca) elementos.busca.value = filtro.busca;
}

function trocarFiltro(tipo, slug) {
  if (filtro[tipo] === slug) return;
  filtro[tipo] = slug;
  if (tipo === 'categoria') soltarAplicacaoSemProduto();
  gravarFiltrosNaUrl('push');
  sincronizarControles();
  mostrarProdutos();
}

// ---------------------------------------------------------------------------
// Categoria escolhida: selo e texto oficial acima da grade
// ---------------------------------------------------------------------------

function mostrarInfoDaCategoria() {
  const categoria = filtro.categoria ? dados.categoriaPorSlug.get(filtro.categoria) : null;
  const titulo = elementos.listaTitulo;

  // O título da lista fica sempre (para o leitor de tela); só aparece com uma categoria escolhida.
  elementos.categoriaInfo.replaceChildren(titulo);
  titulo.classList.toggle('visualmente-oculto', !categoria);
  definirTexto(titulo, categoria ? categoria.nome : 'Todos os produtos');
  elementos.categoriaInfo.classList.toggle('ativa', Boolean(categoria));

  if (!categoria) return;

  const selos = selosDaCategoria(categoria);
  if (selos.length) elementos.categoriaInfo.prepend(criar('div', { classe: 'catalogo-categoria-selos' }, selos));
  if (categoria.descricao) {
    elementos.categoriaInfo.append(criar('p', { classe: 'catalogo-categoria-texto', texto: categoria.descricao }));
  }
}

// ---------------------------------------------------------------------------
// Grade de produtos
// ---------------------------------------------------------------------------

function cartaoConvite() {
  return criar('article', { classe: 'cartao cartao-convite' }, [
    criar('div', { classe: 'cartao-corpo' }, [
      criar('h3', { classe: 'cartao-titulo', texto: 'Precisa de outra medida?' }),
      criar('p', {
        classe: 'cartao-texto',
        texto: 'Fabricamos peças conforme a necessidade da obra. Conte ao Humanize o que você precisa.',
      }),
      criar('a', { classe: 'botao botao-secundario', atributos: { href: PAGINAS.assistente } }, [
        'Fale com o Humanize',
        criar('span', { classe: 'seta', texto: '→', atributos: { 'aria-hidden': 'true' } }),
      ]),
    ]),
  ]);
}

function atualizarContador(quantidade) {
  const partes = [plural(quantidade, 'produto', 'produtos')];
  if (selecionados.length) {
    partes.push(plural(selecionados.length, 'selecionado para comparar', 'selecionados para comparar'));
  }
  definirTexto(elementos.contador, partes.join(' · '));
}

function limparFiltros() {
  filtro.categoria = null;
  filtro.aplicacao = null;
  filtro.busca = '';
  gravarFiltrosNaUrl('push');
  sincronizarControles();
  mostrarProdutos();
  elementos.contador.focus();
}

function mostrarProdutos() {
  mostrarInfoDaCategoria();
  const lista = produtosFiltrados();
  atualizarContador(lista.length);

  // Nenhum produto publicado: não é o filtro, então não há o que limpar.
  if (!dados.produtos.length) {
    mostrarVazio(elementos.produtos, {
      titulo: 'Nenhum produto publicado no momento',
      mensagem: 'O catálogo está sendo atualizado. Enquanto isso, conte ao Humanize o que você precisa.',
      acao: { rotulo: 'Falar com o Humanize', endereco: PAGINAS.assistente },
    });
    return;
  }

  if (!lista.length) {
    mostrarVazio(elementos.produtos, {
      titulo: 'Nenhum produto com esse filtro',
      mensagem: 'Tente outra categoria, outra aplicação ou outra palavra na busca. Se não encontrar a peça, o Humanize ajuda.',
      acao: { rotulo: 'Limpar filtros', aoClicar: limparFiltros },
    });
    return;
  }

  const itens = lista.map((produto) =>
    criar('li', {}, [
      criarCartaoProduto(produto, {
        aplicacoes: dados.aplicacaoPorSlug,
        // Sem a caixa "Comparar" nas categorias sem comparação (Diversos).
        comparar: podeComparar(produto)
          ? {
              marcado: selecionados.includes(produto.slug),
              aoMudar: (marcado, caixa) => marcarParaComparar(produto.slug, marcado, caixa),
            }
          : undefined,
      }),
    ]),
  );
  itens.push(criar('li', {}, [cartaoConvite()]));

  limparEstado(elementos.produtos);
  elementos.produtos.append(criar('ul', { classe: 'grade-3 catalogo-grade' }, itens));
}

// ---------------------------------------------------------------------------
// Comparação
// ---------------------------------------------------------------------------

// A regra (até 3, mesma categoria) e o sessionStorage ficam em utils/comparacao.js,
// usada também pelo detalhe do produto.
function lerSelecaoSalva() {
  selecionados = lerComparacao(dados.produtoPorSlug);
}

function salvarSelecao() {
  salvarComparacao(selecionados);
}

function marcarParaComparar(slug, marcado, caixa) {
  if (marcado) {
    const resultado = podeAdicionar(selecionados, slug, dados);
    if (!resultado.pode) {
      caixa.checked = false;
      mostrarAviso(
        resultado.outraCategoria
          ? `${resultado.mensagem} Use "Limpar" para começar outra comparação.`
          : resultado.mensagem,
      );
      return;
    }
    if (!selecionados.includes(slug)) selecionados.push(slug);
  } else {
    selecionados = selecionados.filter((item) => item !== slug);
  }

  salvarSelecao();
  atualizarSelecao();
}

/** Atualiza cartões, contador e barra sem refazer a grade (o foco fica onde está). */
function atualizarSelecao() {
  for (const cartao of elementos.produtos.querySelectorAll('[data-produto]')) {
    const marcado = selecionados.includes(cartao.dataset.produto);
    cartao.classList.toggle('cartao-selecionado', marcado);
    const caixa = cartao.querySelector('[data-comparar]');
    if (caixa) caixa.checked = marcado;
  }
  atualizarContador(elementos.produtos.querySelectorAll('[data-produto]').length);
  atualizarBarra();
}

function miniatura(produto) {
  const foto = produto?.fotos?.[0];
  if (!produto) return criar('li', { classe: 'comparacao-miniatura comparacao-miniatura-vazia' });
  return criar('li', { classe: 'comparacao-miniatura' }, [
    foto ? criar('img', { atributos: { src: foto, alt: '' } }) : null,
  ]);
}

function atualizarBarra() {
  const barra = elementos.comparacao;
  const quantidade = selecionados.length;

  if (!quantidade) {
    barra.hidden = true;
    document.body.classList.remove('com-comparacao');
    document.body.style.removeProperty('--altura-comparacao');
    return;
  }

  const produtos = selecionados.map((slug) => dados.produtoPorSlug.get(slug));

  const slots = [];
  for (let i = 0; i < MAXIMO_COMPARAR; i += 1) slots.push(miniatura(produtos[i]));
  elementos.comparacaoMiniaturas.replaceChildren(...slots);

  definirTexto(elementos.comparacaoTitulo, plural(quantidade, 'produto para comparar', 'produtos para comparar'));
  const nomes = produtos.map((produto) => produto.nome).join(' · ');
  const regra = quantidade === 1 ? 'escolha mais 1 da mesma categoria' : 'até 3 da mesma categoria';
  definirTexto(elementos.comparacaoNomes, `${nomes} · ${regra}`);

  const ir = elementos.comparacaoIr;
  limpar(ir);
  ir.append(
    `Comparar (${quantidade})`,
    criar('span', { classe: 'seta', texto: '→', atributos: { 'aria-hidden': 'true' } }),
  );
  if (quantidade >= 2) {
    ir.href = enderecoDaComparacao(selecionados);
    ir.removeAttribute('aria-disabled');
  } else {
    // Com 1 produto ainda não há o que comparar (o back também pede de 2 a 3).
    ir.removeAttribute('href');
    ir.setAttribute('aria-disabled', 'true');
  }

  barra.hidden = false;
  document.body.classList.add('com-comparacao');
  ajustarEspacoDaBarra();
}

/** Guarda a altura da barra para o fim da página e o aviso flutuante não ficarem embaixo dela. */
function ajustarEspacoDaBarra() {
  if (elementos.comparacao.hidden) return;
  document.body.style.setProperty('--altura-comparacao', `${elementos.comparacao.offsetHeight}px`);
}

function limparComparacao() {
  selecionados = [];
  salvarSelecao();
  atualizarSelecao();
  // A barra some: o foco vai para o contador, que já diz quantos produtos há.
  elementos.contador.focus();
}

// ---------------------------------------------------------------------------
// Busca: filtra enquanto digita (com uma pequena espera), sem botão
// ---------------------------------------------------------------------------

function iniciarBusca() {
  let espera = null;

  const aplicar = () => {
    clearTimeout(espera);
    if (!dados.produtos.length) return; // ainda carregando: iniciar() usa o que foi digitado
    const valor = elementos.busca.value.slice(0, 80);
    if (valor === filtro.busca) return;
    filtro.busca = valor;
    gravarFiltrosNaUrl('replace');
    mostrarProdutos();
  };

  elementos.busca.addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(aplicar, ESPERA_BUSCA_MS);
  });

  // Enter aplica na hora (e não recarrega a página).
  elementos.buscaForm.addEventListener('submit', (evento) => {
    evento.preventDefault();
    aplicar();
  });
}

// ---------------------------------------------------------------------------
// Início
// ---------------------------------------------------------------------------

async function iniciar() {
  mostrarCarregando(elementos.produtos, { quantidade: 6, mensagem: 'Carregando produtos…' });
  definirTexto(elementos.contador, '');

  let catalogo;
  try {
    catalogo = await obterCatalogo();
  } catch (erro) {
    mostrarErro(elementos.produtos, {
      titulo: 'Não foi possível carregar os produtos',
      mensagem: erro?.mensagem || 'Tente de novo em instantes.',
      aoTentarDeNovo: iniciar,
    });
    return;
  }

  prepararDados(catalogo);
  montarAbasDeCategoria();
  montarChipsDeAplicacao();
  lerFiltrosDaUrl();
  // Texto digitado na busca enquanto os dados carregavam (ou devolvido pelo navegador ao voltar).
  if (!filtro.busca && elementos.busca.value.trim()) filtro.busca = elementos.busca.value.slice(0, 80);
  gravarFiltrosNaUrl('replace'); // tira da URL o que foi ignorado (slug desconhecido)
  lerSelecaoSalva();
  sincronizarControles();
  mostrarProdutos();
  atualizarBarra();
}

iniciarBusca();
elementos.comparacaoLimpar.addEventListener('click', limparComparacao);
window.addEventListener('resize', ajustarEspacoDaBarra);

// Botão "voltar" e "avançar" do navegador: refaz os filtros a partir da URL.
window.addEventListener('popstate', () => {
  if (!dados.produtos.length) return;
  lerFiltrosDaUrl();
  sincronizarControles();
  mostrarProdutos();
});

// Volta para a página pelo histórico (cache do navegador): a seleção pode ter mudado em outra página.
window.addEventListener('pageshow', (evento) => {
  if (!evento.persisted || !dados.produtos.length) return;
  lerSelecaoSalva();
  atualizarSelecao();
});

iniciar();
