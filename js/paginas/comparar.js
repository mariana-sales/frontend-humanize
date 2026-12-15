// Página Comparar (pages/comparar.html?produtos=<slug>,<slug>).
// Até 3 produtos da mesma categoria, lado a lado: coluna "Característica" fixa, uma coluna por
// produto (foto, nome, Ver detalhes, Remover), linhas com diferença em verde e bloco final.
//
// Decisões de 14/12/2026 (contexto/planejamento.md, etapa 6):
//   - Linhas a partir dos dados do catálogo; só entram as que algum produto tem; sem dado = "—".
//   - "+ Adicionar" abre, na própria página, a lista dos outros produtos da mesma categoria (2A).
//   - "Remover" pode deixar 1 produto: aparece "Escolha mais 1 produto para comparar" (3A).
//   - A URL manda; a seleção também é gravada para a barra do catálogo (utils/comparacao.js).
//
// A DISCUTIR COM O BACK (item 5 do contexto/backend.md): GET /catalogo/comparar não devolve foto,
// categoria nem aplicações; por enquanto os dados vêm do catálogo provisório (opção B).
//
// Todo texto dos dados entra com textContent (utils/dom.js).

import { PAGINAS } from '../config.js';
import { obterCatalogo } from '../api/catalogo.js';
import { enderecoDoProduto } from '../componentes/cartao-produto.js';
import { mostrarCarregando, mostrarErro, mostrarVazio, limparEstado } from '../componentes/alerta.js';
import { criar, definirTexto } from '../utils/dom.js';
import { MAXIMO_COMPARAR, lerComparacao, salvarComparacao, enderecoDaComparacao, podeComparar } from '../utils/comparacao.js';

const TITULO_DO_SITE = 'ECOCAIXAS';
const NOMES_DAS_OPCOES = { tampa: 'Tampa', modelo: 'Modelo' };
const QUANTOS = { 2: 'os dois', 3: 'os três' };

const elementos = {
  voltar: document.querySelector('[data-voltar]'),
  titulo: document.querySelector('[data-titulo]'),
  intro: document.querySelector('[data-intro]'),
  anuncio: document.querySelector('[data-anuncio]'),
  area: document.querySelector('[data-comparacao]'),
  legenda: document.querySelector('[data-legenda]'),
  final: document.querySelector('[data-final]'),
  finalTitulo: document.querySelector('[data-final-titulo]'),
};

/** Dados carregados e índices por slug. */
const dados = {
  produtos: [],
  produtoPorSlug: new Map(),
  categoriaPorSlug: new Map(),
  aplicacaoPorSlug: new Map(),
};

/** Slugs na comparação, na ordem das colunas. */
let selecionados = [];

// ---------------------------------------------------------------------------
// Linhas da tabela: cada uma diz como tirar o valor de um produto.
// O valor é texto, lista de textos ou null (sem dado).
// ---------------------------------------------------------------------------

const semPonto = (texto) => String(texto ?? '').trim().replace(/\.$/, '');

function linhasDaTabela(produtos) {
  const linhas = [
    {
      rotulo: 'Aplicações',
      chips: true,
      valor: (p) => {
        const nomes = p.aplicacoes.map((slug) => dados.aplicacaoPorSlug.get(slug)).filter(Boolean);
        return nomes.length ? nomes : null;
      },
    },
    {
      rotulo: 'Descrição',
      // Nas sifonadas a descrição oficial é a própria capacidade: não repete.
      valor: (p) => (p.descricao && semPonto(p.descricao) !== semPonto(p.capacidade) ? p.descricao : null),
    },
    { rotulo: 'Volume', valor: (p) => (typeof p.volume_l === 'number' ? `${p.volume_l} litros` : null) },
    { rotulo: 'Capacidade', valor: (p) => p.capacidade || null },
    { rotulo: 'Medidas', valor: (p) => (p.medida_cm ? `${p.medida_cm} cm` : p.medidas || null) },
    { rotulo: 'Peso aprox.', valor: (p) => (typeof p.peso_aprox_kg === 'number' ? `${p.peso_aprox_kg} kg` : null) },
    {
      rotulo: 'Tamanhos',
      valor: (p) => {
        if (!Array.isArray(p.tamanhos) || !p.tamanhos.length) return null;
        // Caixas de passagem: "20, 30, … e 100 cm" (linha do cartão); os outros: a lista de nomes.
        if (p.resumo_card) return p.resumo_card.replace(/^Tamanhos:\s*/i, '');
        return p.tamanhos.map((tamanho) => tamanho.nome);
      },
    },
  ];

  // Opções (tampa, modelo…): uma linha para cada tipo que algum produto tem.
  const tipos = [...new Set(produtos.flatMap((p) => Object.keys(p.opcoes || {})))];
  for (const tipo of tipos) {
    linhas.push({
      rotulo: NOMES_DAS_OPCOES[tipo] || tipo.charAt(0).toUpperCase() + tipo.slice(1),
      valor: (p) => (Array.isArray(p.opcoes?.[tipo]) && p.opcoes[tipo].length ? p.opcoes[tipo] : null),
    });
  }

  // Só as linhas que algum produto tem.
  return linhas.filter((linha) => produtos.some((p) => linha.valor(p) !== null));
}

/** Texto usado só para saber se os valores são iguais. */
function chaveDoValor(valor) {
  if (valor === null) return '';
  return Array.isArray(valor) ? valor.map((item) => item.nome ?? item).join('|') : String(valor);
}

function celula(linha, produto) {
  const valor = linha.valor(produto);
  if (valor === null) {
    return criar('td', { classe: 'comparar-sem-dado' }, [
      criar('span', { texto: '—', atributos: { 'aria-hidden': 'true' } }),
      criar('span', { classe: 'visualmente-oculto', texto: 'Sem informação' }),
    ]);
  }
  if (linha.chips) {
    return criar('td', {}, [
      criar('ul', { classe: 'chips' }, valor.map((a) => criar('li', { classe: `chip chip-${a.slug}`, texto: a.nome }))),
    ]);
  }
  if (Array.isArray(valor)) {
    return criar('td', {}, [criar('ul', { classe: 'comparar-lista' }, valor.map((item) => criar('li', { texto: item })))]);
  }
  return criar('td', { texto: valor });
}

// ---------------------------------------------------------------------------
// Seleção: URL ⇄ sessionStorage
// ---------------------------------------------------------------------------

/** Lê ?produtos=; sem ele, usa a seleção do catálogo. Só produtos que existem, da mesma categoria, até 3. */
function lerSelecaoDaUrl() {
  const parametro = new URLSearchParams(window.location.search).get('produtos');
  if (parametro === null) return lerComparacao(dados.produtoPorSlug);

  // Produto de categoria sem comparação (Diversos, T5) é ignorado, como um slug desconhecido.
  const validos = [...new Set(parametro.split(',').map((slug) => slug.trim()))].filter((slug) =>
    podeComparar(dados.produtoPorSlug.get(slug)),
  );
  const categoria = validos.length ? dados.produtoPorSlug.get(validos[0]).categoria : null;
  return validos.filter((slug) => dados.produtoPorSlug.get(slug).categoria === categoria).slice(0, MAXIMO_COMPARAR);
}

/** A URL mostra a seleção atual (sem criar passo no histórico) e a barra do catálogo fica igual. */
function gravarSelecao() {
  salvarComparacao(selecionados);
  const endereco = selecionados.length ? enderecoDaComparacao(selecionados) : PAGINAS.comparar;
  window.history.replaceState(null, '', endereco);
}

function categoriaAtual() {
  const primeiro = dados.produtoPorSlug.get(selecionados[0]);
  return primeiro ? dados.categoriaPorSlug.get(primeiro.categoria) : null;
}

// ---------------------------------------------------------------------------
// Ações: remover e adicionar
// ---------------------------------------------------------------------------

function remover(slug) {
  const produto = dados.produtoPorSlug.get(slug);
  selecionados = selecionados.filter((item) => item !== slug);
  gravarSelecao();
  montar();
  definirTexto(elementos.anuncio, `${produto.nome} saiu da comparação.`);
  // A coluna sumiu: o foco vai para o título, de onde a pessoa segue lendo.
  elementos.titulo.focus();
}

function adicionar(slug) {
  const produto = dados.produtoPorSlug.get(slug);
  if (selecionados.includes(slug) || selecionados.length >= MAXIMO_COMPARAR) return;
  selecionados = [...selecionados, slug];
  gravarSelecao();
  montar();
  definirTexto(elementos.anuncio, `${produto.nome} entrou na comparação.`);
  elementos.area.querySelector(`[data-nome="${CSS.escape(slug)}"]`)?.focus();
}

/** Outros produtos da mesma categoria que ainda não estão na comparação. */
function candidatos() {
  const categoria = categoriaAtual();
  if (!categoria) return [];
  return dados.produtos.filter((p) => p.categoria === categoria.slug && !selecionados.includes(p.slug));
}

/** Espaço "+ Adicionar": botão que abre a lista dos outros produtos da categoria (2A). */
function espacoDeAdicionar() {
  const lista = candidatos();
  if (selecionados.length >= MAXIMO_COMPARAR || !lista.length) return null;

  const rotulo = selecionados.length === 1 ? '+ Adicionar produto' : '+ Adicionar terceiro produto';
  const idLista = 'comparar-candidatos';

  const botao = criar('button', {
    classe: 'comparar-adicionar-botao',
    texto: rotulo,
    atributos: { type: 'button', 'aria-expanded': 'false', 'aria-controls': idLista },
  });

  const opcoes = lista.map((produto) => {
    const foto = produto.fotos?.[0];
    const escolher = criar('button', { classe: 'comparar-candidato', atributos: { type: 'button' } }, [
      foto ? criar('img', { atributos: { src: foto, alt: '', loading: 'lazy', decoding: 'async' } }) : null,
      criar('span', { texto: produto.nome }),
    ]);
    escolher.addEventListener('click', () => adicionar(produto.slug));
    return criar('li', {}, [escolher]);
  });

  const painel = criar('div', { classe: 'comparar-candidatos', atributos: { id: idLista, hidden: true } }, [
    criar('p', { classe: 'comparar-candidatos-titulo', texto: 'Escolha um produto' }),
    criar('ul', {}, opcoes),
  ]);

  botao.addEventListener('click', () => {
    const abrir = botao.getAttribute('aria-expanded') !== 'true';
    botao.setAttribute('aria-expanded', String(abrir));
    painel.hidden = !abrir;
    if (abrir) painel.querySelector('button')?.focus();
  });

  // Esc fecha a lista e devolve o foco ao botão.
  painel.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape') return;
    botao.setAttribute('aria-expanded', 'false');
    painel.hidden = true;
    botao.focus();
  });

  return criar('div', { classe: 'comparar-adicionar' }, [botao, painel]);
}

// ---------------------------------------------------------------------------
// Tabela
// ---------------------------------------------------------------------------

function cabecalhoDoProduto(produto) {
  const foto = produto.fotos?.[0];
  const botaoRemover = criar('button', { classe: 'comparar-remover', atributos: { type: 'button' } }, [
    'Remover',
    criar('span', { classe: 'visualmente-oculto', texto: ` ${produto.nome} da comparação` }),
  ]);
  botaoRemover.addEventListener('click', () => remover(produto.slug));

  return criar('th', { classe: 'comparar-produto', atributos: { scope: 'col' } }, [
    criar('div', { classe: 'comparar-foto' }, [
      foto
        ? criar('img', { atributos: { src: foto, alt: '', decoding: 'async' } })
        : criar('div', { classe: 'foto-vazia', texto: `Foto: ${produto.nome}` }),
    ]),
    criar('span', {
      classe: 'comparar-nome',
      texto: produto.nome,
      atributos: { tabindex: '-1', 'data-nome': produto.slug },
    }),
    criar('span', { classe: 'comparar-acoes' }, [
      criar('a', { atributos: { href: enderecoDoProduto(produto.slug) } }, [
        'Ver detalhes',
        criar('span', { classe: 'visualmente-oculto', texto: `: ${produto.nome}` }),
      ]),
      botaoRemover,
    ]),
  ]);
}

function montarTabela(produtos) {
  const adicionarEspaco = espacoDeAdicionar();
  const linhas = linhasDaTabela(produtos);
  const comparando = produtos.length >= 2;

  const cabecalho = criar('tr', {}, [
    criar('th', { classe: 'comparar-caracteristica', texto: 'Característica', atributos: { scope: 'col' } }),
    ...produtos.map(cabecalhoDoProduto),
    adicionarEspaco ? criar('td', { classe: 'comparar-coluna-adicionar' }, [adicionarEspaco]) : null,
  ]);

  const corpo = linhas.map((linha) => {
    const diferente = comparando && new Set(produtos.map((p) => chaveDoValor(linha.valor(p)))).size > 1;
    return criar('tr', { classe: diferente ? 'comparar-diferente' : null }, [
      criar('th', { texto: linha.rotulo, atributos: { scope: 'row' } }, [
        diferente ? criar('span', { classe: 'visualmente-oculto', texto: ' (diferente)' }) : null,
      ]),
      ...produtos.map((produto) => celula(linha, produto)),
      adicionarEspaco ? criar('td', { classe: 'comparar-coluna-adicionar' }) : null,
    ]);
  });

  return criar('div', {
    classe: 'comparar-rolagem',
    atributos: { role: 'region', 'aria-labelledby': 'comparar-titulo', tabindex: '0' },
  }, [
    criar('table', { classe: `comparar-tabela comparar-${produtos.length}` }, [
      criar('caption', {
        classe: 'visualmente-oculto',
        texto: `Comparação: ${produtos.map((p) => p.nome).join(', ')}`,
      }),
      criar('thead', {}, [cabecalho]),
      criar('tbody', {}, corpo),
    ]),
  ]);
}

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

function montar() {
  const produtos = selecionados.map((slug) => dados.produtoPorSlug.get(slug));
  const categoria = categoriaAtual();

  elementos.voltar.href = categoria
    ? `${PAGINAS.produtos}?categoria=${encodeURIComponent(categoria.slug)}`
    : PAGINAS.produtos;
  definirTexto(
    elementos.intro,
    categoria ? `Categoria: ${categoria.nome} · até 3 produtos da mesma categoria.` : 'Até 3 produtos da mesma categoria.',
  );
  document.title = produtos.length
    ? `Comparar: ${produtos.map((p) => p.nome).join(' × ')} · ${TITULO_DO_SITE}`
    : `Comparar produtos · ${TITULO_DO_SITE}`;

  if (!produtos.length) {
    elementos.legenda.hidden = true;
    elementos.final.hidden = true;
    mostrarVazio(elementos.area, {
      titulo: 'Nenhum produto para comparar',
      mensagem: 'No catálogo, marque "Comparar" em 2 ou 3 produtos da mesma categoria.',
      acao: { rotulo: 'Ver produtos', endereco: PAGINAS.produtos },
    });
    return;
  }

  limparEstado(elementos.area);
  if (produtos.length === 1) {
    elementos.area.append(
      criar('p', { classe: 'comparar-aviso', texto: 'Escolha mais 1 produto para comparar.' }),
    );
  }
  elementos.area.append(montarTabela(produtos));

  elementos.legenda.hidden = produtos.length < 2;
  elementos.final.hidden = false;
  definirTexto(
    elementos.finalTitulo,
    QUANTOS[produtos.length] ? `Ainda em dúvida entre ${QUANTOS[produtos.length]}?` : 'Ainda em dúvida?',
  );
}

async function iniciar() {
  mostrarCarregando(elementos.area, { formato: 'linhas', quantidade: 6, mensagem: 'Carregando comparação…' });

  let catalogo;
  try {
    catalogo = await obterCatalogo();
  } catch (erro) {
    mostrarErro(elementos.area, {
      titulo: 'Não foi possível carregar a comparação',
      mensagem: erro?.mensagem || 'Tente de novo em instantes.',
      aoTentarDeNovo: iniciar,
    });
    return;
  }

  dados.produtos = catalogo.produtos;
  dados.produtoPorSlug = new Map(catalogo.produtos.map((item) => [item.slug, item]));
  dados.categoriaPorSlug = new Map(catalogo.categorias.map((item) => [item.slug, item]));
  dados.aplicacaoPorSlug = new Map(catalogo.aplicacoes.map((item) => [item.slug, item]));

  selecionados = lerSelecaoDaUrl();
  gravarSelecao(); // a URL passa a mostrar só o que valeu
  montar();
}

iniciar();
