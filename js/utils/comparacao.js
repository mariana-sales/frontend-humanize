// Seleção de produtos para comparar (usada pelo catálogo e pelo detalhe do produto).
//
// Regra (telas.md): até 3 produtos da mesma categoria; vai para comparar.html?produtos=<slug>,<slug>.
// A seleção fica no sessionStorage (humanize.comparar) para não se perder ao trocar de página
// e some ao fechar a aba.

import { PAGINAS } from '../config.js';

export const MAXIMO_COMPARAR = 3;
const CHAVE_COMPARAR = 'humanize.comparar';

// Categorias sem comparação (T5 da revisão, 15/12/2026): em "Diversos" as peças não têm relação
// entre si (chapéu de muro × meio-fio), e a tabela não ajuda a escolher.
const CATEGORIAS_SEM_COMPARAR = new Set(['diversos']);

/**
 * O produto pode entrar numa comparação?
 * @param {{categoria: string}|undefined} produto
 */
export function podeComparar(produto) {
  return Boolean(produto) && !CATEGORIAS_SEM_COMPARAR.has(produto.categoria);
}

/**
 * Lê a seleção salva e devolve só o que vale: produtos que existem, da mesma categoria
 * do primeiro, sem repetir, até 3.
 * @param {Map<string, {categoria: string}>} produtoPorSlug
 * @returns {string[]} slugs, na ordem em que foram escolhidos
 */
export function lerComparacao(produtoPorSlug) {
  let salvos = [];
  try {
    salvos = JSON.parse(window.sessionStorage.getItem(CHAVE_COMPARAR) || '[]');
  } catch {
    salvos = [];
  }
  if (!Array.isArray(salvos)) salvos = [];

  const validos = salvos.filter((slug) => typeof slug === 'string' && podeComparar(produtoPorSlug.get(slug)));
  const categoria = validos.length ? produtoPorSlug.get(validos[0]).categoria : null;
  return [...new Set(validos)]
    .filter((slug) => produtoPorSlug.get(slug).categoria === categoria)
    .slice(0, MAXIMO_COMPARAR);
}

/**
 * Guarda a seleção.
 * @param {string[]} selecionados
 */
export function salvarComparacao(selecionados) {
  try {
    window.sessionStorage.setItem(CHAVE_COMPARAR, JSON.stringify(selecionados));
  } catch {
    // navegador bloqueou o armazenamento: a seleção vale só enquanto a página estiver aberta
  }
}

/**
 * Confere se um produto pode entrar na seleção.
 * @param {string[]} selecionados
 * @param {string} slug
 * @param {{ produtoPorSlug: Map<string, {categoria: string}>, categoriaPorSlug: Map<string, {nome: string}> }} dados
 * @returns {{ pode: true } | { pode: false, mensagem: string, outraCategoria?: boolean }}
 */
export function podeAdicionar(selecionados, slug, { produtoPorSlug, categoriaPorSlug }) {
  if (selecionados.includes(slug)) return { pode: true };

  if (!podeComparar(produtoPorSlug.get(slug))) {
    return { pode: false, mensagem: 'Os produtos desta categoria não têm comparação.' };
  }

  if (selecionados.length >= MAXIMO_COMPARAR) {
    return { pode: false, mensagem: 'Você pode comparar até 3 produtos. Desmarque um para escolher outro.' };
  }

  const categoriaEscolhida = selecionados.length ? produtoPorSlug.get(selecionados[0])?.categoria : null;
  if (categoriaEscolhida && produtoPorSlug.get(slug)?.categoria !== categoriaEscolhida) {
    const nome = categoriaPorSlug.get(categoriaEscolhida)?.nome || 'outra categoria';
    // Cada página completa a mensagem dizendo onde começar outra comparação.
    return { pode: false, outraCategoria: true, mensagem: `Compare produtos da mesma categoria. Os que você marcou são de ${nome}.` };
  }

  return { pode: true };
}

/**
 * Endereço da página Comparar com os produtos escolhidos.
 * @param {string[]} selecionados
 */
export function enderecoDaComparacao(selecionados) {
  return `${PAGINAS.comparar}?produtos=${selecionados.map(encodeURIComponent).join(',')}`;
}
