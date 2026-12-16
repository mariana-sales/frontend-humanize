// Lista de solicitações do painel (pages/painel/solicitacoes.html).
//   - filtros por status com contagem, "Só sob medida", ordem por data e 10 por página: tudo feito no front
//     (o back devolve a lista toda);
//   - filtros, ordem e página na URL (?status=&sob_medida=1&ordem=antigas&pagina=2); cada mudança é um passo
//     no histórico (o "voltar" desfaz);
//   - sem telefone na lista; novas em negrito; "Aplicação" e "Sob medida" sem dado mostram "—";
//   - o status muda direto na lista. A linha fica no lugar até o próximo filtro ou página (não some do nada);
//     contagens e "N novas" mudam na hora;
//   - a lista não se atualiza sozinha: há o botão "Atualizar lista".

import { PAGINAS } from '../config.js';
import { abrirPainel } from '../componentes/acesso-painel.js';
import { listarSolicitacoes, mudarStatus } from '../api/solicitacoes.js';
import { criar, definirTexto } from '../utils/dom.js';
import { confirmarEscolha } from '../utils/escolha.js';
import { formatarRecebida, formatarDataHora, dataIso, descreverStatus, OPCOES_STATUS } from '../utils/formatar.js';
import { mostrarCarregando, mostrarVazio, mostrarErro, limparEstado, mostrarAviso } from '../componentes/alerta.js';

const POR_PAGINA = 10;
const GRUPOS = ['novas', 'atendimento', 'concluidas', 'canceladas'];
// Aplicações conhecidas (classes chip-<slug> do componentes.css). Outra aplicação usa o chip neutro.
const APLICACOES_COM_COR = ['esgoto', 'agua-pluvial-drenagem', 'muros-acabamento', 'pavimentacao'];

const acesso = await abrirPainel({ area: document.querySelector('[data-lista]') });

if (acesso) {
  const { menu } = acesso;

  const elementos = {
    filtros: [...document.querySelectorAll('[data-filtros] [data-status]')],
    sobMedida: document.querySelector('[data-sob-medida]'),
    sobMedidaRotulo: document.querySelector('[data-sob-medida-rotulo]'),
    atualizar: document.querySelector('[data-atualizar]'),
    ordem: document.querySelector('[data-ordem]'),
    lista: document.querySelector('[data-lista]'),
    pe: document.querySelector('[data-pe]'),
    mostrando: document.querySelector('[data-mostrando]'),
    anterior: document.querySelector('[data-anterior]'),
    proxima: document.querySelector('[data-proxima]'),
    anuncio: document.querySelector('[data-anuncio]'),
  };

  const filtro = { status: '', sobMedida: false, ordem: 'recentes', pagina: 1 };
  let todas = null; // null = ainda não carregou

  // ---------------------------------------------------------------------------
  // URL ↔ filtro
  // ---------------------------------------------------------------------------

  function lerUrl() {
    const parametros = new URLSearchParams(window.location.search);
    const status = parametros.get('status');
    filtro.status = GRUPOS.includes(status) ? status : '';
    filtro.sobMedida = parametros.get('sob_medida') === '1';
    filtro.ordem = parametros.get('ordem') === 'antigas' ? 'antigas' : 'recentes';
    const pagina = Number.parseInt(parametros.get('pagina') || '1', 10);
    filtro.pagina = Number.isFinite(pagina) && pagina > 0 ? pagina : 1;
  }

  function gravarUrl() {
    const parametros = new URLSearchParams();
    if (filtro.status) parametros.set('status', filtro.status);
    if (filtro.sobMedida) parametros.set('sob_medida', '1');
    if (filtro.ordem === 'antigas') parametros.set('ordem', 'antigas');
    if (filtro.pagina > 1) parametros.set('pagina', String(filtro.pagina));
    const busca = parametros.toString();
    window.history.pushState(null, '', busca ? `?${busca}` : window.location.pathname);
  }

  // ---------------------------------------------------------------------------
  // Carregar
  // ---------------------------------------------------------------------------

  async function carregar({ anunciar = false } = {}) {
    elementos.pe.hidden = true;
    elementos.atualizar.disabled = true;
    mostrarCarregando(elementos.lista, { formato: 'linhas', quantidade: 5, mensagem: 'Carregando solicitações…' });
    try {
      todas = await listarSolicitacoes();
    } catch (erro) {
      todas = null;
      elementos.atualizar.disabled = false;
      // 401: o cliente da API já levou ao login.
      if (erro?.status === 401) return;
      mostrarErro(elementos.lista, {
        titulo: 'Não foi possível carregar as solicitações',
        mensagem: erro?.mensagem || 'Verifique a sua conexão e tente de novo.',
        aoTentarDeNovo: carregar,
      });
      return;
    }
    elementos.atualizar.disabled = false;
    atualizarNovas();
    mostrar({ anunciar });
  }

  function atualizarNovas() {
    menu.atualizarNovas(todas.filter((item) => item.status === 'nova').length);
  }

  // "Só sob medida" só aparece quando alguma solicitação já foi marcada
  // ou desmarcada pela equipe (antes disso o back manda vazio). Sem o dado, o filtro não vale.
  function prepararSobMedida() {
    const temDado = Boolean(todas?.some((item) => typeof item.sobMedida === 'boolean'));
    elementos.sobMedidaRotulo.hidden = !temDado;
    if (!temDado) filtro.sobMedida = false;
  }

  function baseAtual() {
    // "Só sob medida" vale também para as contagens dos filtros.
    return filtro.sobMedida ? todas.filter((item) => item.sobMedida === true) : todas;
  }

  // ---------------------------------------------------------------------------
  // Mostrar
  // ---------------------------------------------------------------------------

  function mostrar({ anunciar = false } = {}) {
    if (todas) prepararSobMedida();
    sincronizarControles();
    if (!todas) return;

    const base = baseAtual();
    atualizarContagens(base);

    const filtradas = base
      .filter((item) => !filtro.status || descreverStatus(item.status).grupo === filtro.status)
      .sort(compararDatas);

    const paginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
    filtro.pagina = Math.min(filtro.pagina, paginas);

    if (!todas.length) {
      elementos.pe.hidden = true;
      mostrarVazio(elementos.lista, {
        titulo: 'Nenhuma solicitação ainda',
        mensagem: 'As solicitações enviadas pelo Humanize aparecem aqui.',
      });
      return;
    }

    if (!filtradas.length) {
      elementos.pe.hidden = true;
      mostrarVazio(elementos.lista, {
        titulo: 'Nenhuma solicitação com esse filtro',
        mensagem: filtro.sobMedida ? 'Tente outro status ou desmarque "Só sob medida".' : 'Tente outro status.',
        acao: { rotulo: 'Limpar filtros', aoClicar: limparFiltros },
      });
      if (anunciar) anunciarTexto('Nenhuma solicitação com esse filtro.');
      return;
    }

    const inicio = (filtro.pagina - 1) * POR_PAGINA;
    const daPagina = filtradas.slice(inicio, inicio + POR_PAGINA);

    limparEstado(elementos.lista);
    elementos.lista.append(montarTabela(daPagina, paginas));

    const ate = inicio + daPagina.length;
    definirTexto(
      elementos.mostrando,
      `Mostrando ${inicio + 1}–${ate} de ${filtradas.length} · o telefone do cliente só aparece ao abrir a solicitação.`,
    );
    elementos.anterior.disabled = filtro.pagina <= 1;
    elementos.proxima.disabled = filtro.pagina >= paginas;
    elementos.anterior.parentElement.hidden = paginas <= 1;
    elementos.pe.hidden = false;

    if (anunciar) {
      const total = filtradas.length === 1 ? '1 solicitação' : `${filtradas.length} solicitações`;
      anunciarTexto(paginas > 1 ? `${total}. Página ${filtro.pagina} de ${paginas}.` : `${total}.`);
    }
  }

  function compararDatas(a, b) {
    const tempoA = a.recebidaEm ? a.recebidaEm.getTime() : null;
    const tempoB = b.recebidaEm ? b.recebidaEm.getTime() : null;
    if (tempoA === tempoB) return 0;
    if (tempoA === null) return 1; // sem data vai para o fim
    if (tempoB === null) return -1;
    return filtro.ordem === 'antigas' ? tempoA - tempoB : tempoB - tempoA;
  }

  function atualizarContagens(base) {
    const contagem = { '': base.length };
    for (const grupo of GRUPOS) contagem[grupo] = 0;
    for (const item of base) {
      const { grupo } = descreverStatus(item.status);
      if (grupo) contagem[grupo] += 1;
    }
    for (const botao of elementos.filtros) {
      // Sem espaço no começo (o botão já separa o nome da contagem).
      definirTexto(botao.querySelector('[data-conta]'), `· ${contagem[botao.dataset.status] ?? 0}`);
    }
  }

  function sincronizarControles() {
    for (const botao of elementos.filtros) {
      botao.setAttribute('aria-pressed', String(botao.dataset.status === filtro.status));
    }
    elementos.sobMedida.checked = filtro.sobMedida;
    elementos.ordem.value = filtro.ordem;
  }

  function anunciarTexto(texto) {
    definirTexto(elementos.anuncio, '');
    window.setTimeout(() => definirTexto(elementos.anuncio, texto), 50);
  }

  // ---------------------------------------------------------------------------
  // Tabela
  // ---------------------------------------------------------------------------

  function montarTabela(itens, paginas) {
    const cabecalhos = ['Cliente', 'Aplicação', 'Recebida', 'Sob medida', 'Status'].map((texto) =>
      criar('th', { texto, atributos: { scope: 'col' } }),
    );
    cabecalhos.push(criar('th', { atributos: { scope: 'col' } }, [criar('span', { classe: 'visualmente-oculto', texto: 'Abrir' })]));

    const legenda = paginas > 1 ? `Solicitações, página ${filtro.pagina} de ${paginas}` : 'Solicitações';

    const tabela = criar('table', { classe: 'tabela' }, [
      criar('caption', { classe: 'visualmente-oculto', texto: legenda }),
      criar('thead', {}, [criar('tr', {}, cabecalhos)]),
      criar('tbody', {}, itens.map(linha)),
    ]);

    // Caixa que rola para o lado no celular (com foco, para rolar pelo teclado).
    return criar(
      'div',
      { classe: 'tabela-caixa', atributos: { role: 'region', 'aria-label': legenda, tabindex: '0' } },
      [tabela],
    );
  }

  function linha(item) {
    const nova = item.status === 'nova';
    const endereco = `${PAGINAS.painelSolicitacao}?id=${encodeURIComponent(item.id)}`;

    return criar('tr', { classe: nova ? 'linha-nova' : '' }, [
      // O nome também abre a solicitação (no celular, "Abrir" fica fora da tela).
      criar('td', { classe: 'tabela-cliente' }, [
        criar('a', { classe: 'tabela-cliente-link', texto: item.cliente || 'Cliente sem nome', atributos: { href: endereco } }),
      ]),
      criar('td', {}, [celulaAplicacao(item.aplicacao)]),
      criar('td', { classe: 'tabela-data' }, [
        criar('time', {
          texto: formatarRecebida(item.recebidaEm),
          atributos: { datetime: dataIso(item.recebidaEm) || null, title: formatarDataHora(item.recebidaEm) || null },
        }),
      ]),
      criar('td', {}, [celulaSobMedida(item.sobMedida)]),
      criar('td', {}, [escolhaDeStatus(item)]),
      criar('td', { classe: 'tabela-acao' }, [
        criar('a', { classe: 'link-seta', atributos: { href: endereco } }, [
          'Abrir',
          criar('span', { classe: 'visualmente-oculto', texto: ` a solicitação de ${item.cliente || 'cliente sem nome'}` }),
          criar('span', { classe: 'seta', texto: '→', atributos: { 'aria-hidden': 'true' } }),
        ]),
      ]),
    ]);
  }

  // Caixa de escolha do status, com a cor do status atual.
  // aguardando_cliente aparece como "Em atendimento" (mesma opção).
  function escolhaDeStatus(item) {
    const atual = item.status === 'aguardando_cliente' ? 'em_atendimento' : item.status;
    const conhecido = OPCOES_STATUS.some((opcao) => opcao.valor === atual);

    const opcoes = OPCOES_STATUS.map((opcao) =>
      criar('option', { texto: opcao.texto, atributos: { value: opcao.valor, selected: opcao.valor === atual } }),
    );
    // Status desconhecido (fora da lista): aparece escrito, como primeira opção.
    if (!conhecido) {
      opcoes.unshift(criar('option', { texto: descreverStatus(item.status).texto, atributos: { value: item.status, selected: true } }));
    }

    const escolha = criar('select', {
      classe: 'status-escolha',
      atributos: { 'aria-label': `Status de ${item.cliente || 'cliente sem nome'}`, 'data-cor': descreverStatus(item.status).grupo || 'outro' },
    }, opcoes);

    let anterior = escolha.value;
    // Com as setas do teclado, só grava no Enter ou ao sair da caixa.
    confirmarEscolha(escolha, async (novo) => {
      escolha.disabled = true;
      let confirmado;
      try {
        ({ status: confirmado } = await mudarStatus(item.id, novo));
      } catch (erro) {
        escolha.value = anterior;
        escolha.disabled = false;
        escolha.focus();
        mostrarAviso(erro?.mensagem || 'Não foi possível mudar o status. Tente de novo.');
        return;
      }
      // Vale o que o back confirmou.
      item.status = confirmado;
      escolha.value = confirmado;
      anterior = escolha.value;
      escolha.disabled = false;
      escolha.focus();
      escolha.dataset.cor = descreverStatus(confirmado).grupo || 'outro';
      escolha.closest('tr')?.classList.toggle('linha-nova', confirmado === 'nova');
      atualizarContagens(baseAtual());
      atualizarNovas();
      mostrarAviso(`Status de ${item.cliente || 'cliente sem nome'} alterado para ${descreverStatus(confirmado).texto}.`);
    }, () => anterior);

    return escolha;
  }

  function celulaAplicacao(aplicacao) {
    if (!aplicacao) return criar('span', { classe: 'tabela-sem-dado', texto: '—' });
    const cor = APLICACOES_COM_COR.includes(aplicacao.slug) ? `chip-${aplicacao.slug}` : 'chip-neutro';
    return criar('span', { classe: `chip ${cor}`, texto: aplicacao.nome });
  }

  function celulaSobMedida(sobMedida) {
    if (sobMedida === true) return criar('span', { classe: 'selo selo-sob-medida', texto: 'Sob medida' });
    if (sobMedida === false) return criar('span', { texto: 'Não' });
    return criar('span', { classe: 'tabela-sem-dado', texto: '—' });
  }

  // ---------------------------------------------------------------------------
  // Ações
  // ---------------------------------------------------------------------------

  function mudar(alteracao) {
    Object.assign(filtro, alteracao);
    gravarUrl();
    mostrar({ anunciar: true });
  }

  function limparFiltros() {
    mudar({ status: '', sobMedida: false, pagina: 1 });
    elementos.filtros[0]?.focus();
  }

  for (const botao of elementos.filtros) {
    botao.addEventListener('click', () => {
      if (botao.dataset.status === filtro.status) return;
      mudar({ status: botao.dataset.status, pagina: 1 });
    });
  }

  elementos.sobMedida.addEventListener('change', () => mudar({ sobMedida: elementos.sobMedida.checked, pagina: 1 }));
  elementos.ordem.addEventListener('change', () => mudar({ ordem: elementos.ordem.value, pagina: 1 }));

  // Lê a lista de novo, mantendo filtros, ordem e página.
  elementos.atualizar.addEventListener('click', () => {
    carregar({ anunciar: true }).then(() => elementos.atualizar.focus());
  });

  // Troca de página: o foco vai para a tabela nova (o botão pode ter ficado desativado).
  function irParaPagina(pagina) {
    mudar({ pagina });
    elementos.lista.querySelector('.tabela-caixa')?.focus();
  }
  elementos.anterior.addEventListener('click', () => irParaPagina(filtro.pagina - 1));
  elementos.proxima.addEventListener('click', () => irParaPagina(filtro.pagina + 1));

  // "Voltar" e "avançar" do navegador: refaz a lista a partir da URL.
  window.addEventListener('popstate', () => {
    lerUrl();
    mostrar({ anunciar: true });
  });

  lerUrl();
  sincronizarControles();
  carregar();
}
