// Catálogo: categorias, aplicações e produtos.
//
// PROVISÓRIO (decisão de 14/12/2026, opção B): os dados vêm de assets/dados/catalogo.json,
// a cópia no site do contexto/catalogo.json organizado pela equipe com os produtos reais.
// A DISCUTIR COM O BACK (itens 4, 14, 22 e 23 do contexto/backend.md): hoje GET /catalogo/produtos
// não devolve slug, aplicações, fotos nem tamanhos, e o banco ainda tem só dados de teste.
// Quando o back tiver isso, só este arquivo muda: obterCatalogo() passa a chamar as rotas de
// ROTAS_API.catalogo pelo cliente.js e a devolver o mesmo formato. As páginas não mudam.

import { DADOS, enderecoDoSite } from '../config.js';
import { ErroApi } from './cliente.js';

/**
 * Formato devolvido (igual ao do catalogo.json, com os caminhos de imagem já completos):
 * @typedef {{ slug: string, nome: string, selo?: string, selo_extra?: string, descricao?: string, ordem?: number }} Categoria
 * @typedef {{ slug: string, nome: string }} Aplicacao
 * @typedef {{
 *   slug: string, nome: string, categoria: string, aplicacoes: string[], descricao?: string,
 *   resumo_card?: string, volume_l?: number, capacidade?: string, fotos: string[],
 *   imagem_medidas?: string, tamanhos?: object[], opcoes?: object, medidas?: string, ordem?: number
 * }} Produto
 * @typedef {{ categorias: Categoria[], aplicacoes: Aplicacao[], produtos: Produto[] }} Catalogo
 */

let pedido = null; // o arquivo é lido uma vez por página

const porOrdem = (a, b) => (a.ordem ?? 999) - (b.ordem ?? 999);

function completarImagem(caminho) {
  return typeof caminho === 'string' && caminho ? enderecoDoSite(caminho) : undefined;
}

// Texto que a empresa ainda não confirmou vem entre colchetes no catalogo.json
// (ex.: "[descrição – confirmar com a empresa]"). Decisão de 14/12/2026: não aparece no site;
// o campo fica vazio, como se não existisse. Nada é inventado no lugar.
const A_CONFIRMAR = /^\[.*confirmar.*\]$/is;

function semTextoAConfirmar(valor) {
  return typeof valor === 'string' && A_CONFIRMAR.test(valor.trim()) ? undefined : valor;
}

// As opções do catalogo.json citam as fotos do site antigo: "… (foto 1)", "… (fotos 1 e 2, tamanhos diferentes)".
// Decisão de 14/12/2026: essas referências não aparecem no site.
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
    pedido = lerArquivo().catch((erro) => {
      pedido = null; // deixa o "Tentar de novo" ler o arquivo outra vez
      throw erro;
    });
  }
  return pedido;
}
