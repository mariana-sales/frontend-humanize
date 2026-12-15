// Gestão de produtos (painel, só admin).
//
// Back hoje (ver item 6 do contexto/backend.md):
//   POST /api/admin/produtos e PUT /api/admin/produtos/{id} (JWT admin) recebem
//   { categoria_id, nome (2–150), descricao, imagem_url, especificacoes: {} }.
//   Não há: lista com os ocultos, rota para ocultar/reativar, aplicações no cadastro, slug, várias fotos.
//
// Decisão 1A (etapa 12, 14/12/2026): a tabela lê o catálogo provisório (assets/dados/catalogo.json, opção B).
//   - sem o back: salvar, ocultar e reativar avisam que ainda não estão disponíveis;
//   - modo de exemplo (DADOS_DE_EXEMPLO): as mudanças são simuladas na sessão e aparecem SÓ no painel
//     (o catálogo do site continua lendo o arquivo).
//
// A página usa só o formato "normalizado" daqui. Quando o back tiver as rotas, só este arquivo muda.

import { ErroApi } from './cliente.js';
import { obterCatalogo } from './catalogo.js';
import { DADOS_DE_EXEMPLO, enderecoDoSite } from '../config.js';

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
 * Campos que o formulário não mostra (volume_l, capacidade, peso, resumo_card, ordem…) são mantidos como vieram.
 * @typedef {object} ProdutoAdmin
 * @property {string} slug
 * @property {string} nome
 * @property {string} categoria       slug da categoria
 * @property {string[]} aplicacoes    slugs das aplicações
 * @property {string} [descricao]
 * @property {string[]} fotos
 * @property {string} [imagem_medidas]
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
  // A DISCUTIR COM O BACK (item 6): falta uma lista que inclua os ocultos (ex.: GET /admin/produtos).
  // Até lá, a lista vem do catálogo provisório.
  const catalogo = await obterCatalogo();
  let produtos = catalogo.produtos.map(paraAdmin);

  if (DADOS_DE_EXEMPLO) {
    const alterados = lerExemplo();
    produtos = produtos.map((produto) => alterados[produto.slug] || produto);
    const novos = Object.values(alterados).filter((produto) => !catalogo.produtos.some((p) => p.slug === produto.slug));
    produtos.push(...novos);
  }

  return {
    produtos,
    categorias: catalogo.categorias.map(({ slug, nome }) => ({ slug, nome })),
    aplicacoes: catalogo.aplicacoes.map(({ slug, nome }) => ({ slug, nome })),
  };
}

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
  // A DISCUTIR COM O BACK (itens 6, 14 e 23): o back pede categoria_id (número) e guarda uma imagem só;
  // faltam slug, aplicações, várias fotos e o id do produto no catálogo provisório.
  // Quando existir, algo como:
  //   novo ? POST ROTAS_API.admin.produtos : PUT ROTAS_API.admin.produto(id)
  //   corpo: { categoria_id, nome, descricao, imagem_url: fotos[0], aplicacoes, especificacoes: { fotos, imagem_medidas, medidas, tamanhos, opcoes }, ativo }
  throw naoDisponivel(novo ? 'Criar produto' : 'Salvar alterações');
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
  // A DISCUTIR COM O BACK (item 6): não há rota para ocultar/reativar (sugestão: PATCH /admin/produtos/{id} com { ativo }).
  throw naoDisponivel(ativo ? 'Reativar produto' : 'Ocultar produto');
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

function naoDisponivel(oque) {
  return new ErroApi({
    status: 0,
    codigo: 'NAO_DISPONIVEL',
    mensagem: `${oque} ainda não está disponível: falta a rota no back.`,
  });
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
    aplicacoes: [...(produto.aplicacoes || [])],
    fotos: (produto.fotos || []).map(caminhoDoSite).filter(Boolean),
    imagem_medidas: caminhoDoSite(produto.imagem_medidas) || undefined,
    medidas: produto[chaveMedidas] !== undefined ? String(produto[chaveMedidas]) : undefined,
    chaveMedidas,
    tamanhos: (produto.tamanhos || []).map((tamanho) => ({
      ...tamanho,
      imagem_medidas: caminhoDoSite(tamanho.imagem_medidas) || undefined,
    })),
    opcoes: produto.opcoes && typeof produto.opcoes === 'object' ? { ...produto.opcoes } : {},
    // O catálogo provisório só tem produtos visíveis.
    ativo: produto.ativo !== false,
  };
}

// ---------------------------------------------------------------------------
// TEMPORÁRIO: modo de exemplo (mudanças guardadas na sessão do navegador)
// ---------------------------------------------------------------------------

const CHAVE_EXEMPLO = 'humanize.exemplo.produtos';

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
