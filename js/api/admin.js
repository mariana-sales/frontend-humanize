// Gestão de produtos (painel, só admin). Formato do back: docs/CONTRATO_API.md do back.
//   GET   /api/admin/produtos      → todos, com os ocultos
//   POST  /api/admin/produtos      → cria
//   PUT   /api/admin/produtos/{id} → troca TODOS os campos: o que o formulário não mostra vai junto, como veio
//   PATCH /api/admin/produtos/{id} → { ativo } (ocultar e reativar)
// Erros: 409 SLUG_REPETIDO, 422 CATEGORIA_INVALIDA ou APLICACAO_INVALIDA, 404 PRODUTO_NAO_ENCONTRADO.
//
// Modo de exemplo (DADOS_DE_EXEMPLO no config.js): a lista vem de assets/dados/catalogo.json e as mudanças
// são simuladas na sessão do navegador; aparecem SÓ no painel.
//
// A página usa só o formato "normalizado" daqui. Se o back mudar, só este arquivo muda.

import { requisitar, ErroApi } from './cliente.js';
import { obterCatalogo, lerProdutoDaApi } from './catalogo.js';
import { DADOS_DE_EXEMPLO, ROTAS_API, enderecoDoSite } from '../config.js';

/**
 * @typedef {object} Tamanho
 * @property {string} nome
 * @property {string} [medida_interna_cm]
 * @property {string} [medida_externa_cm]
 * @property {number} [peso_aprox_kg]
 *   Outros campos do tamanho (grelha_opcional, imagem_medidas…) são mantidos como vieram.
 */

/**
 * Produto como o painel usa. Os caminhos de imagem ficam como no catálogo ("assets/img/…" ou https://…).
 * Campos que o formulário não mostra (peso, resumo_card, ordem…) são mantidos como vieram.
 * @typedef {object} ProdutoAdmin
 * @property {number} [id]            número do produto no back (não existe no modo de exemplo)
 * @property {string} slug
 * @property {string} nome
 * @property {string} categoria       slug da categoria
 * @property {string[]} aplicacoes    slugs das aplicações
 * @property {string} [descricao]
 * @property {string[]} fotos
 * @property {string} [imagem_medidas]
 * @property {string|null} [imagem_url]  foto principal do back (null = vazia); some quando as fotos mudam no formulário
 * @property {string} [medidas]       texto; nas sifonadas o catálogo usa "medida_cm" (ver chaveMedidas)
 * @property {'medidas'|'medida_cm'} chaveMedidas
 * @property {Tamanho[]} tamanhos
 * @property {Record<string, string[]>} opcoes   ex.: { tampa: [...], modelo: [...] }
 * @property {boolean} ativo          visível no catálogo do site
 */

/**
 * Produtos, categorias e aplicações para a gestão (inclui os ocultos).
 * @returns {Promise<{ produtos: ProdutoAdmin[], categorias: {slug: string, nome: string}[], aplicacoes: {slug: string, nome: string}[] }>}
 * @throws {ErroApi}
 */
export async function listarProdutosAdmin() {
  if (DADOS_DE_EXEMPLO) return listarExemplo();

  const [produtos, categorias, aplicacoes] = await Promise.all([
    requisitar(ROTAS_API.admin.produtos, { autenticado: true }),
    requisitar(ROTAS_API.catalogo.categorias),
    requisitar(ROTAS_API.catalogo.aplicacoes),
  ]);
  if (![produtos, categorias, aplicacoes].every(Array.isArray)) {
    throw new ErroApi({ status: 502, codigo: 'RESPOSTA_INVALIDA', mensagem: 'Não foi possível carregar os produtos. Tente de novo em instantes.' });
  }

  // O back grava a categoria e as aplicações pelo número; a tela usa o slug.
  idDaCategoria = new Map(categorias.map(({ slug, id }) => [slug, id]));
  idDaAplicacao = new Map(aplicacoes.map(({ slug, id }) => [slug, id]));
  maiorOrdem = Math.max(0, ...produtos.map(({ ordem }) => ordem || 0));

  return {
    produtos: produtos.map((produto) => paraAdmin(lerProdutoDaApi(produto))),
    categorias: categorias.map(({ slug, nome }) => ({ slug, nome })),
    aplicacoes: aplicacoes.map(({ slug, nome }) => ({ slug, nome })),
  };
}

let idDaCategoria = new Map();
let idDaAplicacao = new Map();
let maiorOrdem = 0;

/**
 * Cria ou atualiza um produto.
 * @param {ProdutoAdmin} produto
 * @param {{ novo: boolean }} opcoes
 * @returns {Promise<ProdutoAdmin>}
 * @throws {ErroApi}
 */
export async function salvarProduto(produto, { novo }) {
  if (DADOS_DE_EXEMPLO) {
    gravarExemplo(produto);
    return produto;
  }

  // Produto novo vai para o fim do catálogo.
  const ordem = novo ? maiorOrdem + 1 : produto.ordem ?? 0;
  const corpo = paraApi({ ...produto, ordem });
  try {
    const salvo = novo
      ? await requisitar(ROTAS_API.admin.produtos, { metodo: 'POST', corpo, autenticado: true })
      : await requisitar(ROTAS_API.admin.produto(produto.id), { metodo: 'PUT', corpo, autenticado: true });
    if (novo) maiorOrdem = ordem;
    return { ...produto, id: salvo?.id ?? produto.id, ordem };
  } catch (erro) {
    if (erro?.codigo === 'SLUG_REPETIDO') erro.mensagem = 'Já existe um produto com este endereço. Mude o nome e tente de novo.';
    throw erro;
  }
}

/**
 * Oculta ou reativa um produto no catálogo do site.
 * @param {ProdutoAdmin} produto
 * @param {boolean} ativo
 * @returns {Promise<ProdutoAdmin>}
 * @throws {ErroApi}
 */
export async function mudarVisibilidade(produto, ativo) {
  if (DADOS_DE_EXEMPLO) {
    const atualizado = { ...produto, ativo };
    gravarExemplo(atualizado);
    return atualizado;
  }
  await requisitar(ROTAS_API.admin.produto(produto.id), { metodo: 'PATCH', corpo: { ativo }, autenticado: true });
  return { ...produto, ativo };
}

/**
 * Endereço da imagem para mostrar (miniatura): https fica como está; caminho do site vira endereço completo.
 * @param {string} caminho
 * @returns {string|null}
 */
export function enderecoDaImagem(caminho) {
  const valor = String(caminho ?? '').trim();
  if (!valor) return null;
  if (/^https:\/\//i.test(valor)) return valor;
  return enderecoDoSite(valor);
}

// ---------------------------------------------------------------------------

/**
 * Número de uma categoria ou aplicação. Sem correspondência, o salvamento para aqui:
 * o PUT troca todas as aplicações, então mandar a lista incompleta apagaria a que faltou.
 */
function numeroDe(ids, slug, tipo) {
  const id = ids.get(slug);
  if (Number.isInteger(id)) return id;
  throw new ErroApi({
    status: 422,
    codigo: 'CATALOGO_DESATUALIZADO',
    mensagem: `Nada foi salvo: ${tipo} "${slug}" não existe mais no catálogo. Recarregue a página e confira o produto.`,
  });
}

/** Produto da tela → corpo do POST e do PUT. Campo vazio vai como null. */
function paraApi(produto) {
  const { fotos, tamanhos, opcoes } = produto;
  return {
    categoria_id: numeroDe(idDaCategoria, produto.categoria, 'a categoria'),
    aplicacao_ids: [...new Set(produto.aplicacoes)].map((slug) => numeroDe(idDaAplicacao, slug, 'a aplicação')),
    slug: produto.slug,
    nome: produto.nome,
    descricao: produto.descricao ?? null,
    resumo_card: produto.resumo_card ?? null,
    // Sem mexer nas fotos, vai como veio do back, mesmo vazia. Em produto novo ou com fotos mudadas, a primeira foto.
    imagem_url: produto.imagem_url === undefined ? fotos[0] ?? null : produto.imagem_url,
    fotos,
    imagem_medidas: produto.imagem_medidas ?? null,
    volume_l: produto.volume_l ?? null,
    capacidade: produto.capacidade ?? null,
    // Nas sifonadas o texto de medidas fica em "medida_cm" (ver chaveMedidas).
    medidas: produto.chaveMedidas === 'medida_cm' ? null : produto.medidas ?? null,
    medida_cm: produto.medida_cm ?? null,
    peso_aprox_kg: produto.peso_aprox_kg ?? null,
    tamanhos: tamanhos.length ? tamanhos : null,
    opcoes: Object.keys(opcoes).length ? opcoes : null,
    especificacoes: produto.especificacoes ?? {},
    ordem: produto.ordem,
    ativo: produto.ativo,
  };
}

// O catálogo devolve as imagens com o endereço completo; o painel trabalha com o caminho do catálogo.
function caminhoDoSite(endereco) {
  if (typeof endereco !== 'string' || !endereco) return '';
  const raiz = enderecoDoSite('');
  return endereco.startsWith(raiz) ? endereco.slice(raiz.length) : endereco;
}

function paraAdmin(produto) {
  const chaveMedidas = produto.medidas === undefined && produto.medida_cm !== undefined ? 'medida_cm' : 'medidas';
  return {
    ...produto,
    imagem_url: produto.imagem_url ?? null,
    aplicacoes: [...(produto.aplicacoes || [])],
    fotos: (produto.fotos || []).map(caminhoDoSite).filter(Boolean),
    imagem_medidas: caminhoDoSite(produto.imagem_medidas) || undefined,
    medidas: produto[chaveMedidas],
    chaveMedidas,
    // Tamanho que veio só com o nome, em texto, vira { nome }.
    tamanhos: (Array.isArray(produto.tamanhos) ? produto.tamanhos : [])
      .map((tamanho) => (tamanho && typeof tamanho === 'object' ? tamanho : { nome: String(tamanho) }))
      .map((tamanho) => ({ ...tamanho, imagem_medidas: caminhoDoSite(tamanho.imagem_medidas) || undefined })),
    opcoes: produto.opcoes && typeof produto.opcoes === 'object' ? structuredClone(produto.opcoes) : {},
    // O arquivo de exemplo só tem produtos visíveis e não traz este campo.
    ativo: produto.ativo !== false,
  };
}

// ---------------------------------------------------------------------------
// Modo de exemplo (mudanças guardadas na sessão do navegador)
// ---------------------------------------------------------------------------

const CHAVE_EXEMPLO = 'humanize.exemplo.produtos';

async function listarExemplo() {
  const catalogo = await obterCatalogo();
  const alterados = lerExemplo();
  const produtos = catalogo.produtos.map(paraAdmin).map((produto) => alterados[produto.slug] || produto);
  const novos = Object.values(alterados).filter((produto) => !catalogo.produtos.some((p) => p.slug === produto.slug));
  return {
    produtos: [...produtos, ...novos],
    categorias: catalogo.categorias.map(({ slug, nome }) => ({ slug, nome })),
    aplicacoes: catalogo.aplicacoes.map(({ slug, nome }) => ({ slug, nome })),
  };
}

function lerExemplo() {
  try {
    const dados = JSON.parse(window.sessionStorage.getItem(CHAVE_EXEMPLO) || '{}');
    return dados && typeof dados === 'object' ? dados : {};
  } catch {
    return {};
  }
}

function gravarExemplo(produto) {
  const alterados = lerExemplo();
  alterados[produto.slug] = produto;
  try {
    window.sessionStorage.setItem(CHAVE_EXEMPLO, JSON.stringify(alterados));
  } catch {
    // sem armazenamento: a mudança vale só até recarregar a página
  }
}
