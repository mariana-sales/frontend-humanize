// Catálogo: categorias, aplicações e produtos.
//
// DADOS_DE_EXEMPLO = false (config.js): vem do back, que só devolve os produtos visíveis:
//   GET /catalogo/categorias · GET /catalogo/aplicacoes · GET /catalogo/produtos
// DADOS_DE_EXEMPLO = true: vem de assets/dados/catalogo.json, para ver o site sem o back.
//
// As páginas recebem sempre o mesmo formato (ver abaixo) e não sabem de onde ele veio.

import { DADOS, DADOS_DE_EXEMPLO, ROTAS_API, enderecoDoSite } from '../config.js';
import { requisitar, ErroApi } from './cliente.js';

/**
 * Formato devolvido (o do catalogo.json, com os caminhos de imagem já completos):
 * @typedef {{ slug: string, nome: string, selo?: string, descricao?: string, ordem?: number }} Categoria
 * @typedef {{ slug: string, nome: string }} Aplicacao
 * @typedef {{
 *   slug: string, nome: string, categoria: string, aplicacoes: string[], descricao?: string,
 *   resumo_card?: string, volume_l?: number, capacidade?: string, fotos: string[],
 *   imagem_medidas?: string, tamanhos?: object[], opcoes?: object, medidas?: string,
 *   medida_cm?: string, peso_aprox_kg?: number, ordem?: number
 * }} Produto
 * @typedef {{ categorias: Categoria[], aplicacoes: Aplicacao[], produtos: Produto[] }} Catalogo
 */

let pedido = null; // o catálogo é pedido uma vez por página

const porOrdem = (a, b) => (a.ordem ?? 999) - (b.ordem ?? 999);

function completarImagem(caminho) {
  return typeof caminho === 'string' && caminho ? enderecoDoSite(caminho) : undefined;
}

// Texto que a empresa ainda não confirmou vem entre colchetes no catalogo.json
// (ex.: "[descrição – confirmar com a empresa]"): não aparece no site;
// o campo fica vazio, como se não existisse. Nada é inventado no lugar.
const A_CONFIRMAR = /^\[.*confirmar.*\]$/is;

function semTextoAConfirmar(valor) {
  return typeof valor === 'string' && A_CONFIRMAR.test(valor.trim()) ? undefined : valor;
}

// As opções do catalogo.json citam as fotos do site antigo: "… (foto 1)", "… (fotos 1 e 2, tamanhos diferentes)".
// Essas referências não aparecem no site.
const CITA_FOTO = /\s*\(fotos?\s[^)]*\)/gi;

function semCitacaoDeFoto(texto) {
  return typeof texto === 'string' ? texto.replace(CITA_FOTO, '').trim() : texto;
}

function prepararProduto(bruto) {
  const produto = { ...bruto };
  produto.descricao = semTextoAConfirmar(bruto.descricao);
  delete produto.obs; // anotações da equipe (ex.: "foto provisória", "a confirmar"): não aparecem no site
  produto.aplicacoes = Array.isArray(bruto.aplicacoes) ? bruto.aplicacoes : [];
  produto.fotos = (Array.isArray(bruto.fotos) ? bruto.fotos : []).map(completarImagem).filter(Boolean);
  produto.imagem_medidas = completarImagem(bruto.imagem_medidas);
  if (bruto.opcoes && typeof bruto.opcoes === 'object') {
    produto.opcoes = Object.fromEntries(
      Object.entries(bruto.opcoes).map(([chave, lista]) => [
        chave,
        Array.isArray(lista) ? lista.map(semCitacaoDeFoto) : lista,
      ]),
    );
  }
  if (Array.isArray(bruto.tamanhos)) {
    produto.tamanhos = bruto.tamanhos.map((tamanho) => ({
      ...tamanho,
      imagem_medidas: completarImagem(tamanho.imagem_medidas),
    }));
  }
  return produto;
}

/**
 * Produto do back no formato do catalogo.json: campo vazio (null) sai, a categoria e as aplicações viram slugs.
 * Usado também pela gestão de produtos (js/api/admin.js).
 * @param {object} bruto
 * @returns {object}
 */
export function lerProdutoDaApi(bruto) {
  const produto = Object.fromEntries(Object.entries(bruto).filter(([, valor]) => valor !== null && valor !== undefined));
  produto.categoria = bruto.categoria_slug ?? '';
  produto.aplicacoes = (Array.isArray(bruto.aplicacoes) ? bruto.aplicacoes : []).map((aplicacao) => aplicacao.slug);
  // A foto pode ser o caminho ou um objeto com o endereço.
  const fotos = (Array.isArray(bruto.fotos) ? bruto.fotos : [])
    .map((foto) => (foto && typeof foto === 'object' ? foto.url || foto.imagem_url : foto))
    .filter((foto) => typeof foto === 'string' && foto);
  produto.fotos = fotos.length || !bruto.imagem_url ? fotos : [bruto.imagem_url];
  return produto;
}

async function lerApi() {
  const [categorias, aplicacoes, produtos] = await Promise.all([
    requisitar(ROTAS_API.catalogo.categorias),
    requisitar(ROTAS_API.catalogo.aplicacoes),
    requisitar(ROTAS_API.catalogo.produtos),
  ]);
  if (![categorias, aplicacoes, produtos].every(Array.isArray)) {
    throw new ErroApi({
      status: 502,
      codigo: 'CATALOGO_INDISPONIVEL',
      mensagem: 'Não foi possível carregar o catálogo agora. Tente de novo em instantes.',
    });
  }
  return {
    categorias: [...categorias].sort(porOrdem),
    aplicacoes,
    produtos: produtos.map((produto) => prepararProduto(lerProdutoDaApi(produto))).sort(porOrdem),
  };
}

async function lerArquivo() {
  let resposta;
  try {
    resposta = await fetch(DADOS.catalogo, { headers: { Accept: 'application/json' } });
  } catch {
    throw new ErroApi({
      status: 0,
      codigo: 'SEM_CONEXAO',
      mensagem: 'Não foi possível carregar o catálogo. Verifique sua conexão e tente de novo.',
    });
  }

  let dados = null;
  try {
    dados = resposta.ok ? await resposta.json() : null;
  } catch {
    dados = null;
  }

  if (!dados || !Array.isArray(dados.produtos) || !Array.isArray(dados.categorias)) {
    throw new ErroApi({
      status: resposta.status,
      codigo: 'CATALOGO_INDISPONIVEL',
      mensagem: 'Não foi possível carregar o catálogo agora. Tente de novo em instantes.',
    });
  }

  return {
    categorias: [...dados.categorias].sort(porOrdem),
    aplicacoes: Array.isArray(dados.aplicacoes) ? dados.aplicacoes : [],
    produtos: dados.produtos.map(prepararProduto).sort(porOrdem),
  };
}

/**
 * Devolve o catálogo inteiro (categorias, aplicações e produtos, já na ordem do catálogo).
 * Os filtros (categoria, aplicação, busca) são feitos na página: são só 20 produtos.
 * @returns {Promise<Catalogo>}
 * @throws {ErroApi}
 */
export function obterCatalogo() {
  if (!pedido) {
    pedido = (DADOS_DE_EXEMPLO ? lerArquivo() : lerApi()).catch((erro) => {
      pedido = null; // deixa o "Tentar de novo" pedir outra vez
      throw erro;
    });
  }
  return pedido;
}
