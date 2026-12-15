// Página Início: carrossel do topo, abas de categoria (com vitrine de produtos e "Ler mais")
// e animações ao aparecer.
// Os textos e a escolha dos produtos são fixos no index.html. Com o back ligado,
// acompanharCatalogo() atualiza nome e foto e tira da página o que o admin ocultou.

import { DADOS_DE_EXEMPLO, PAGINAS } from '../config.js';
import { obterCatalogo } from '../api/catalogo.js';
import { definirTexto, enderecoSeguro } from '../utils/dom.js';

const movimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const temMouse = window.matchMedia('(hover: hover)');

// ---------------------------------------------------------------------------
// Carrossel: troca sozinho a cada 5 s, pausa com mouse/foco em cima ou pelo botão,
// setas do teclado. Com movimento reduzido começa parado (o botão permite ligar).
// ---------------------------------------------------------------------------

function iniciarCarrossel(carrossel) {
  let itens = [...carrossel.querySelectorAll('[data-slide]')];
  let pontos = [...carrossel.querySelectorAll('[data-ir]')];
  const lista = carrossel.querySelector('[data-itens]');
  const botaoPausa = carrossel.querySelector('[data-pausa]');
  const iconePausar = botaoPausa.querySelector('[data-icone-pausar]');
  const iconeContinuar = botaoPausa.querySelector('[data-icone-continuar]');
  const intervalo = Number(carrossel.dataset.intervalo) || 5000;

  if (itens.length < 2) return;

  let atual = Math.max(0, itens.findIndex((item) => item.classList.contains('ativo')));
  let cronometro = null;
  let pausadoPeloBotao = movimentoReduzido;
  let emUso = false; // mouse ou foco dentro do carrossel

  function agendar() {
    clearTimeout(cronometro);
    if (pausadoPeloBotao || emUso || itens.length < 2) return;
    cronometro = setTimeout(() => mostrar(atual + 1, false), intervalo);
  }

  function mostrar(indice, manual) {
    itens[atual].classList.remove('ativo');
    pontos[atual]?.removeAttribute('aria-current');

    atual = (indice + itens.length) % itens.length;

    itens[atual].classList.add('ativo');
    pontos[atual]?.setAttribute('aria-current', 'true');
    // Troca feita pela pessoa é anunciada; a automática não (para não interromper a leitura).
    lista.setAttribute('aria-live', manual ? 'polite' : 'off');
    agendar();
  }

  function atualizarBotaoPausa() {
    botaoPausa.setAttribute('aria-label', pausadoPeloBotao ? 'Continuar troca automática' : 'Pausar troca automática');
    iconePausar.hidden = pausadoPeloBotao;
    iconeContinuar.hidden = !pausadoPeloBotao;
  }

  carrossel.querySelector('[data-anterior]').addEventListener('click', () => mostrar(atual - 1, true));
  carrossel.querySelector('[data-proximo]').addEventListener('click', () => mostrar(atual + 1, true));
  pontos.forEach((ponto) => ponto.addEventListener('click', () => mostrar(Number(ponto.dataset.ir), true)));

  botaoPausa.addEventListener('click', () => {
    pausadoPeloBotao = !pausadoPeloBotao;
    atualizarBotaoPausa();
    agendar();
  });

  carrossel.addEventListener('keydown', (evento) => {
    if (evento.key === 'ArrowLeft') mostrar(atual - 1, true);
    if (evento.key === 'ArrowRight') mostrar(atual + 1, true);
  });

  const parar = () => {
    emUso = true;
    clearTimeout(cronometro);
  };
  const voltar = () => {
    emUso = false;
    agendar();
  };

  carrossel.addEventListener('mouseenter', parar);
  carrossel.addEventListener('mouseleave', () => {
    if (!carrossel.contains(document.activeElement)) voltar();
  });
  carrossel.addEventListener('focusin', parar);
  carrossel.addEventListener('focusout', (evento) => {
    if (!carrossel.contains(evento.relatedTarget) && !carrossel.matches(':hover')) voltar();
  });

  // O catálogo mudou: tira os produtos ocultos e refaz a numeração.
  carrossel.addEventListener('catalogo', (evento) => {
    const fica = itens.map((item) => !evento.detail.has(item));
    const tiraOAtual = !fica[atual];
    const itemAtual = itens[atual];
    itens.forEach((item, i) => !fica[i] && item.remove());
    pontos.forEach((ponto, i) => !fica[i] && ponto.remove());
    itens = itens.filter((_, i) => fica[i]);
    pontos = pontos.filter((_, i) => fica[i]);
    carrossel.hidden = !itens.length;
    if (!itens.length) {
      clearTimeout(cronometro);
      return;
    }
    itens.forEach((item, i) => {
      item.setAttribute('aria-label', `${i + 1} de ${itens.length}`);
      pontos[i].dataset.ir = i;
      pontos[i].setAttribute('aria-label', `Mostrar produto ${i + 1}: ${item.querySelector('.carrossel-nome').textContent}`);
    });
    atual = tiraOAtual ? 0 : itens.indexOf(itemAtual);
    carrossel.querySelector('.carrossel-camada').hidden = itens.length < 2;
    mostrar(atual, false);
  });

  atualizarBotaoPausa();
  agendar();
}

// ---------------------------------------------------------------------------
// Abas de categoria: clique, mouse em cima (só onde há mouse) e teclado
// (setas, Home e End), no padrão de abas acessíveis.
// ---------------------------------------------------------------------------

function iniciarAbas(lista) {
  const abas = [...lista.querySelectorAll('[role="tab"]')];

  function ativar(aba, focar = false) {
    for (const outra of abas) {
      const selecionada = outra === aba;
      outra.setAttribute('aria-selected', String(selecionada));
      outra.tabIndex = selecionada ? 0 : -1;
      document.getElementById(outra.getAttribute('aria-controls'))?.classList.toggle('ativo', selecionada);
    }
    if (focar) aba.focus();
  }

  abas.forEach((aba, indice) => {
    aba.addEventListener('click', () => ativar(aba));

    aba.addEventListener('mouseenter', () => {
      if (temMouse.matches) ativar(aba);
    });

    aba.addEventListener('keydown', (evento) => {
      const total = abas.length;
      let destino = null;
      if (evento.key === 'ArrowDown' || evento.key === 'ArrowRight') destino = abas[(indice + 1) % total];
      if (evento.key === 'ArrowUp' || evento.key === 'ArrowLeft') destino = abas[(indice - 1 + total) % total];
      if (evento.key === 'Home') destino = abas[0];
      if (evento.key === 'End') destino = abas[total - 1];
      if (destino) {
        evento.preventDefault();
        ativar(destino, true);
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Vitrine de produtos de cada categoria: fileira de cards que rola para o lado.
// Só anda pelas setas (ou arrastando no celular); sem troca automática.
// As setas ficam desativadas nas pontas e somem quando todos os cards cabem.
// ---------------------------------------------------------------------------

function iniciarVitrine(vitrine) {
  const lista = vitrine.querySelector('[data-vitrine-lista]');
  const anterior = vitrine.querySelector('[data-vitrine-anterior]');
  const proximo = vitrine.querySelector('[data-vitrine-proximo]');
  const controles = anterior.parentElement;

  function atualizarSetas() {
    const fim = lista.scrollWidth - lista.clientWidth;
    controles.hidden = fim <= 1;
    anterior.disabled = lista.scrollLeft <= 1;
    proximo.disabled = lista.scrollLeft >= fim - 1;
  }

  // Anda um card por vez (largura do primeiro card + espaço entre eles).
  function passo() {
    const card = lista.firstElementChild;
    const espaco = parseFloat(getComputedStyle(lista).columnGap) || 0;
    return card ? card.getBoundingClientRect().width + espaco : lista.clientWidth;
  }

  const rolar = (direcao) =>
    lista.scrollBy({ left: direcao * passo(), behavior: movimentoReduzido ? 'auto' : 'smooth' });

  anterior.addEventListener('click', () => rolar(-1));
  proximo.addEventListener('click', () => rolar(1));
  lista.addEventListener('scroll', atualizarSetas, { passive: true });
  window.addEventListener('resize', atualizarSetas);
  atualizarSetas();
}

// ---------------------------------------------------------------------------
// "Ler mais" do texto oficial de cada categoria: o texto começa com 2 linhas.
// O botão só aparece se o texto passar disso (o de "Produtos diversos" é curto).
// ---------------------------------------------------------------------------

function iniciarLerMais(botao) {
  const texto = document.getElementById(botao.getAttribute('aria-controls'));
  if (!texto) return;

  texto.classList.add('recolhido');

  function conferir() {
    if (botao.getAttribute('aria-expanded') === 'true') return;
    botao.hidden = texto.scrollHeight <= texto.clientHeight + 1;
  }

  botao.addEventListener('click', () => {
    const abrir = botao.getAttribute('aria-expanded') !== 'true';
    botao.setAttribute('aria-expanded', String(abrir));
    texto.classList.toggle('recolhido', !abrir);
    botao.textContent = abrir ? 'Ler menos' : 'Ler mais';
  });

  window.addEventListener('resize', conferir);
  conferir();
}

// ---------------------------------------------------------------------------
// Animação quando a seção aparece na tela.
// Só liga (.anima) se o movimento não for reduzido; sem JS, tudo já aparece pronto.
// ---------------------------------------------------------------------------

// alvo = o que precisa estar na tela para começar (por padrão, o próprio elemento).
function animarAoAparecer(elemento, aoAparecer, alvo = elemento) {
  if (!elemento || !alvo || movimentoReduzido || !('IntersectionObserver' in window)) return;

  elemento.classList.add('anima');
  const observador = new IntersectionObserver(
    (entradas) => {
      if (!entradas.some((entrada) => entrada.isIntersecting)) return;
      observador.disconnect();
      elemento.classList.add('visivel');
      aoAparecer?.();
    },
    { threshold: 0.3 },
  );
  observador.observe(alvo);
}

// Rios: depois que a linha termina de ser desenhada, a gota começa a correr.
function soltarGota(secao) {
  const gota = secao.querySelector('[data-gota]');
  const movimento = gota?.querySelector('animateMotion');
  if (!movimento || typeof movimento.beginElement !== 'function') return;

  setTimeout(() => {
    gota.classList.add('correndo');
    movimento.beginElement();
  }, 2700);
}

// ---------------------------------------------------------------------------
// Catálogo do back: nome e foto atualizados; produto oculto sai do carrossel e da vitrine.
// Se o back não responder, a página continua como está no HTML.
// ---------------------------------------------------------------------------

async function acompanharCatalogo() {
  if (DADOS_DE_EXEMPLO) return;

  let produtos;
  try {
    produtos = new Map((await obterCatalogo()).produtos.map((produto) => [produto.slug, produto]));
  } catch {
    return;
  }

  const ocultos = new Set();
  for (const link of document.querySelectorAll('main a[href*="produto.html?produto="]')) {
    const produto = produtos.get(new URL(link.href).searchParams.get('produto'));
    const item = link.closest('[data-slide], .vitrine-lista > li');

    if (!produto) {
      if (item) ocultos.add(item);
      else link.href = PAGINAS.produtos; // "rios": o desenho fica e o link leva ao catálogo
      continue;
    }

    const imagem = (item || link).querySelector('img');
    const foto = produto.fotos[0] && enderecoSeguro(produto.fotos[0]);
    if (foto && imagem && imagem.src !== foto) {
      imagem.removeAttribute('width'); // as medidas eram da foto anterior
      imagem.removeAttribute('height');
      imagem.src = foto;
      if (imagem.alt) imagem.alt = produto.nome;
    }
    if (!item) continue;
    definirTexto(item.querySelector('.carrossel-nome, .vitrine-nome'), produto.nome);
    const oculto = item.querySelector('.link-seta .visualmente-oculto');
    if (oculto) definirTexto(oculto, `: ${produto.nome}`);
  }

  document.querySelectorAll('[data-carrossel]').forEach((carrossel) =>
    carrossel.dispatchEvent(new CustomEvent('catalogo', { detail: ocultos })),
  );
  document.querySelectorAll('[data-vitrine]').forEach((vitrine) => {
    for (const item of vitrine.querySelectorAll('.vitrine-lista > li')) if (ocultos.has(item)) item.remove();
    vitrine.hidden = !vitrine.querySelector('.vitrine-lista > li');
  });
  window.dispatchEvent(new Event('resize')); // as setas da vitrine conferem de novo se precisam aparecer
}

// ---------------------------------------------------------------------------

document.querySelectorAll('[data-carrossel]').forEach(iniciarCarrossel);
document.querySelectorAll('[data-abas]').forEach(iniciarAbas);
document.querySelectorAll('[data-vitrine]').forEach(iniciarVitrine);
document.querySelectorAll('[data-ler-mais]').forEach(iniciarLerMais);

const secaoRios = document.querySelector('[data-rios]');
animarAoAparecer(secaoRios, () => soltarGota(secaoRios), secaoRios?.querySelector('.trilha'));
animarAoAparecer(document.querySelector('[data-conversa]'));
acompanharCatalogo();
