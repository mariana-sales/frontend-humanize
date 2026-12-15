// Detalhe da solicitação do painel (pages/painel/solicitacao.html?id=).
// Decisões da etapa 11 (14/12/2026), ver contexto/planejamento.md:
//   - 1A: sem relatório do Humanize, mostra a mensagem que o cliente enviou (sem o selo de IA);
//   - 2B: campo do relatório sem dado mostra "—";
//   - 3B: produto de interesse com nome igual a um produto do catálogo ganha foto e link; os outros, só o nome;
//   - 4A: data do aceite LGPD = data da solicitação (o back guarda só sim/não);
//   - 5: o link do WhatsApp vem do back (P2). Sem o link, o botão fica desativado com uma nota;
//        no modo de exemplo o botão só mostra um aviso;
//   - 6A: "Marcar como sob medida" funciona como o status: sem a rota no back, avisa e volta como estava;
//   - 7: sem "Responsável";
//   - 8A: abrir uma solicitação "Nova" não muda o status; quem muda é o funcionário;
//   - 9B: "Todas as solicitações" volta para a lista sem filtros (link no HTML).
// Texto vindo da API entra só com textContent (criar/definirTexto).

import { PAGINAS, DADOS_DE_EXEMPLO } from '../config.js';
import { exigirLogin } from '../utils/sessao.js';
import { montarMenuPainel } from '../componentes/menu-painel.js';
import { obterSolicitacao, listarSolicitacoes, mudarStatus, mudarSobMedida } from '../api/solicitacoes.js';
import { obterCatalogo } from '../api/catalogo.js';
import { criar, definirTexto, limpar } from '../utils/dom.js';
import { formatarRecebidaFrase, formatarDataHora, formatarTelefone, formatarCpf, descreverStatus, OPCOES_STATUS } from '../utils/formatar.js';
import { mostrarCarregando, mostrarVazio, mostrarErro, limparEstado, mostrarAviso } from '../componentes/alerta.js';

const SEM_DADO = '—';
// Aplicações conhecidas (classes chip-<slug> do componentes.css). Outra aplicação usa o chip neutro.
const APLICACOES_COM_COR = ['esgoto', 'agua-pluvial-drenagem', 'muros-acabamento', 'pavimentacao'];
const CLASSES_STATUS = ['selo-nova', 'selo-atendimento', 'selo-concluida', 'selo-cancelada'];

const sessao = exigirLogin();

if (sessao) {
  const menu = montarMenuPainel(sessao);

  const elementos = {
    estado: document.querySelector('[data-estado]'),
    solicitacao: document.querySelector('[data-solicitacao]'),
    cliente: document.querySelector('[data-cliente]'),
    seloStatus: document.querySelector('[data-selo-status]'),
    numero: document.querySelector('[data-numero]'),
    relatorio: document.querySelector('[data-relatorio]'),
    contatoNome: document.querySelector('[data-contato-nome]'),
    contatoTelefone: document.querySelector('[data-contato-telefone]'),
    contatoCpf: document.querySelector('[data-contato-cpf]'),
    aceite: document.querySelector('[data-aceite]'),
    whatsapp: document.querySelector('[data-whatsapp]'),
    status: document.querySelector('[data-status]'),
    sobMedida: document.querySelector('[data-sob-medida]'),
  };

  const id = lerId();
  let solicitacao = null;
  let novas = null; // contador "N novas" do menu (null = não carregou)

  // ---------------------------------------------------------------------------
  // Carregar
  // ---------------------------------------------------------------------------

  function lerId() {
    const valor = new URLSearchParams(window.location.search).get('id');
    return valor && /^\d+$/.test(valor.trim()) ? valor.trim() : null;
  }

  async function carregar() {
    elementos.solicitacao.hidden = true;
    mostrarCarregando(elementos.estado, { formato: 'linhas', quantidade: 4, mensagem: 'Carregando a solicitação…' });

    try {
      solicitacao = await obterSolicitacao(id);
    } catch (erro) {
      // 401: o cliente da API já levou ao login.
      if (erro?.status === 401) return;
      if (erro?.status === 404) {
        mostrarNaoEncontrada();
        return;
      }
      mostrarErro(elementos.estado, {
        titulo: 'Não foi possível carregar a solicitação',
        mensagem: erro?.mensagem || 'Verifique a sua conexão e tente de novo.',
        aoTentarDeNovo: carregar,
      });
      return;
    }

    limparEstado(elementos.estado);
    await mostrar();
    elementos.solicitacao.hidden = false;
  }

  function mostrarNaoEncontrada() {
    mostrarVazio(elementos.estado, {
      titulo: 'Solicitação não encontrada',
      mensagem: id ? `Não há solicitação com o número ${id}.` : 'O endereço não indica qual solicitação abrir.',
      acao: { rotulo: 'Ver todas as solicitações', endereco: PAGINAS.painelSolicitacoes },
    });
  }

  // Contador "N novas" do menu: lê a lista à parte. Se falhar, o contador só não aparece.
  async function carregarNovas() {
    try {
      const lista = await listarSolicitacoes();
      novas = lista.filter((item) => item.status === 'nova').length;
      menu.atualizarNovas(novas);
    } catch {
      novas = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Mostrar
  // ---------------------------------------------------------------------------

  async function mostrar() {
    const nome = solicitacao.cliente || 'Cliente sem nome';
    document.title = `Solicitação #${solicitacao.id} · Painel ECOCAIXAS`;

    definirTexto(elementos.cliente, nome);
    atualizarSeloStatus();
    mostrarNumero();

    await mostrarRelatorio();
    mostrarContato(nome);
    mostrarAtendimento();
  }

  function atualizarSeloStatus() {
    const { texto, classe } = descreverStatus(solicitacao.status);
    elementos.seloStatus.classList.remove(...CLASSES_STATUS);
    if (classe) elementos.seloStatus.classList.add(classe);
    definirTexto(elementos.seloStatus, texto);
  }

  function mostrarNumero() {
    limpar(elementos.numero);
    elementos.numero.append(`Solicitação #${solicitacao.id}`);
    const quando = formatarRecebidaFrase(solicitacao.recebidaEm);
    if (quando) {
      elementos.numero.append(
        ' · recebida ',
        criar('time', {
          texto: quando,
          atributos: { datetime: solicitacao.recebidaEm.toISOString(), title: formatarDataHora(solicitacao.recebidaEm) },
        }),
      );
    }
  }

  // ---------- Relatório ----------

  async function mostrarRelatorio() {
    const alvo = elementos.relatorio;
    const { relatorio } = solicitacao;

    // 1A: sem relatório, a mensagem enviada pelo cliente (não foi gerada pela IA: sem o selo).
    if (!relatorio) {
      alvo.replaceChildren(
        criar('div', { classe: 'relatorio-cabeca' }, [
          criar('h2', { classe: 'painel-cartao-titulo', texto: 'Mensagem enviada', atributos: { id: 'titulo-relatorio' } }),
        ]),
        criar('p', { classe: 'relatorio-nota', texto: 'Esta solicitação não tem relatório do Humanize. Abaixo, a mensagem que o cliente enviou.' }),
        criar('div', { classe: 'relatorio-resumo' }, [criar('p', { texto: solicitacao.mensagem || SEM_DADO })]),
      );
      return;
    }

    const produtos = await montarProdutos(relatorio.produtos);

    alvo.replaceChildren(
      criar('div', { classe: 'relatorio-cabeca' }, [
        criar('h2', { classe: 'painel-cartao-titulo', texto: 'Relatório do Humanize', atributos: { id: 'titulo-relatorio' } }),
        criar('span', { classe: 'selo selo-ia', texto: 'Gerado por IA · conferir' }),
      ]),
      criar('div', { classe: 'relatorio-resumo' }, [
        criar('h3', { classe: 'rotulo-pequeno', texto: 'Resumo' }),
        criar('p', { texto: relatorio.resumo || SEM_DADO }),
      ]),
      criar('dl', { classe: 'relatorio-dados' }, [
        dado('Aplicação', chipAplicacao(solicitacao.aplicacao)),
        dado('Medidas informadas', relatorio.medidas),
        dado('Local', relatorio.local),
        dado('Circulação', relatorio.circulacao),
      ]),
      criar('div', { classe: 'relatorio-pendentes' }, [
        criar('h3', { classe: 'rotulo-pequeno', texto: 'Informações pendentes' }),
        relatorio.pendentes.length
          ? criar('ul', {}, relatorio.pendentes.map((texto) => criar('li', { texto })))
          : criar('p', { classe: 'sem-dado', texto: SEM_DADO }),
      ]),
      criar('div', { classe: 'relatorio-produtos' }, [
        criar('h3', { classe: 'rotulo-pequeno', texto: 'Produtos de interesse' }),
        produtos,
      ]),
    );
  }

  /** Um par rótulo/valor do relatório. Valor vazio mostra "—" (decisão 2B). */
  function dado(rotulo, valor) {
    let conteudo = valor;
    if (conteudo === null || conteudo === undefined || conteudo === '') {
      conteudo = criar('span', { classe: 'sem-dado', texto: SEM_DADO });
    }
    return criar('div', {}, [criar('dt', { classe: 'rotulo-pequeno', texto: rotulo }), criar('dd', {}, [conteudo])]);
  }

  function chipAplicacao(aplicacao) {
    if (!aplicacao) return null;
    const cor = APLICACOES_COM_COR.includes(aplicacao.slug) ? `chip-${aplicacao.slug}` : 'chip-neutro';
    return criar('span', { classe: `chip ${cor}`, texto: aplicacao.nome });
  }

  // ---------- Produtos de interesse (3B) ----------

  // Compara nomes sem acento, maiúsculas e espaços a mais ("Caixa sifonada 63 Litros" = "caixa sifonada 63 litros").
  function chave(texto) {
    return String(texto)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function montarProdutos(nomes) {
    if (!nomes.length) return criar('p', { classe: 'sem-dado', texto: SEM_DADO });

    // Catálogo provisório (opção B). Se não carregar, os produtos aparecem só com o nome.
    let porNome = new Map();
    try {
      const { produtos } = await obterCatalogo();
      porNome = new Map(produtos.flatMap((produto) => [[chave(produto.nome), produto], [chave(produto.slug), produto]]));
    } catch {
      // segue sem foto e sem link
    }

    return criar(
      'ul',
      { classe: 'produtos-interesse' },
      nomes.map((nome) => {
        const produto = porNome.get(chave(nome));
        if (!produto) {
          return criar('li', {}, [criar('span', { classe: 'produto-interesse', texto: nome })]);
        }
        const foto = produto.fotos[0];
        return criar('li', {}, [
          criar(
            'a',
            {
              classe: 'produto-interesse produto-interesse-link',
              atributos: { href: `${PAGINAS.produto}?produto=${encodeURIComponent(produto.slug)}` },
            },
            [
              foto ? criar('img', { atributos: { src: foto, alt: '', width: 56, height: 42, loading: 'lazy' } }) : null,
              criar('span', { texto: produto.nome }),
            ],
          ),
        ]);
      }),
    );
  }

  // ---------- Contato ----------

  function mostrarContato(nome) {
    definirTexto(elementos.contatoNome, nome);
    definirTexto(elementos.contatoTelefone, formatarTelefone(solicitacao.telefone) || SEM_DADO);
    // CPF do Contato do Humanize (P12 da revisão). Sem o dado do back, "—".
    if (elementos.contatoCpf) definirTexto(elementos.contatoCpf, formatarCpf(solicitacao.cpf) || SEM_DADO);
    mostrarAceite();
    mostrarWhatsapp(nome);
  }

  function mostrarAceite() {
    const { dado: aceito, em } = solicitacao.aceite;
    elementos.aceite.classList.toggle('aceite-registro-falta', aceito === false);
    limpar(elementos.aceite);

    if (aceito === true) {
      elementos.aceite.append(
        icone('escudo'),
        criar('span', { texto: em ? `Aceite LGPD registrado em ${formatarDataHora(em)}` : 'Aceite LGPD registrado' }),
      );
    } else if (aceito === false) {
      elementos.aceite.append(icone('escudo'), criar('span', { texto: 'Sem aceite LGPD registrado' }));
    } else {
      elementos.aceite.append(icone('escudo'), criar('span', { texto: `Aceite LGPD: ${SEM_DADO}` }));
    }
  }

  function mostrarWhatsapp(nome) {
    const alvo = elementos.whatsapp;
    const texto = 'Abrir conversa no WhatsApp';

    // Link montado pelo back (P2): abre em outra aba.
    if (solicitacao.whatsapp) {
      alvo.replaceChildren(
        criar(
          'a',
          {
            classe: 'botao botao-primario botao-largo',
            atributos: { href: solicitacao.whatsapp, target: '_blank', rel: 'noopener noreferrer' },
          },
          [icone('conversa'), texto, criar('span', { classe: 'visualmente-oculto', texto: ` com ${nome} (abre em outra aba)` })],
        ),
      );
      return;
    }

    // TEMPORÁRIO (modo de exemplo): os telefones são fictícios, então o botão não abre o WhatsApp.
    if (DADOS_DE_EXEMPLO) {
      const botao = criar('button', { classe: 'botao botao-primario botao-largo', atributos: { type: 'button' } }, [
        icone('conversa'),
        texto,
      ]);
      botao.addEventListener('click', () =>
        mostrarAviso('Dados de exemplo: aqui abriria a conversa com o cliente no WhatsApp (link enviado pelo back).'),
      );
      alvo.replaceChildren(botao);
      return;
    }

    // A DISCUTIR COM O BACK (item 15): sem o link, o botão fica desativado e explica o motivo.
    alvo.replaceChildren(
      criar(
        'button',
        {
          classe: 'botao botao-primario botao-largo',
          atributos: { type: 'button', disabled: true, 'aria-describedby': 'whatsapp-nota' },
        },
        [icone('conversa'), texto],
      ),
      criar('p', {
        classe: 'campo-ajuda',
        texto: 'O link do WhatsApp ainda não está disponível. Use o telefone acima.',
        atributos: { id: 'whatsapp-nota' },
      }),
    );
  }

  // ---------- Atendimento ----------

  function mostrarAtendimento() {
    montarOpcoesStatus();
    elementos.sobMedida.checked = solicitacao.sobMedida === true;
    elementos.status.dataset.anterior = elementos.status.value;
  }

  // aguardando_cliente aparece como "Em atendimento" (mesma opção). Status desconhecido: primeira opção, escrito.
  function montarOpcoesStatus() {
    const atual = solicitacao.status === 'aguardando_cliente' ? 'em_atendimento' : solicitacao.status;
    const opcoes = OPCOES_STATUS.map((opcao) =>
      criar('option', { texto: opcao.texto, atributos: { value: opcao.valor, selected: opcao.valor === atual } }),
    );
    if (!OPCOES_STATUS.some((opcao) => opcao.valor === atual)) {
      opcoes.unshift(
        criar('option', { texto: descreverStatus(solicitacao.status).texto, atributos: { value: solicitacao.status, selected: true } }),
      );
    }
    elementos.status.replaceChildren(...opcoes);
  }

  elementos.status.addEventListener('change', async () => {
    const escolha = elementos.status;
    const anterior = escolha.dataset.anterior;
    const novo = escolha.value;
    const eraNova = solicitacao.status === 'nova';

    escolha.disabled = true;
    try {
      await mudarStatus(solicitacao.id, novo);
    } catch (erro) {
      escolha.value = anterior;
      escolha.disabled = false;
      escolha.focus();
      mostrarAviso(erro?.mensagem || 'Não foi possível mudar o status. Tente de novo.');
      return;
    }

    solicitacao.status = novo;
    escolha.dataset.anterior = novo;
    escolha.disabled = false;
    escolha.focus();
    atualizarSeloStatus();

    if (novas !== null) {
      novas += (novo === 'nova' ? 1 : 0) - (eraNova ? 1 : 0);
      menu.atualizarNovas(Math.max(0, novas));
    }
    mostrarAviso(`Status atualizado para ${descreverStatus(novo).texto}.`);
  });

  elementos.sobMedida.addEventListener('change', async () => {
    const caixa = elementos.sobMedida;
    const marcado = caixa.checked;

    caixa.disabled = true;
    try {
      await mudarSobMedida(solicitacao.id, marcado);
    } catch (erro) {
      caixa.checked = !marcado;
      caixa.disabled = false;
      caixa.focus();
      mostrarAviso(erro?.mensagem || 'Não foi possível salvar. Tente de novo.');
      return;
    }

    solicitacao.sobMedida = marcado;
    caixa.disabled = false;
    caixa.focus();
    mostrarAviso(marcado ? 'Solicitação marcada como sob medida.' : 'Solicitação desmarcada como sob medida.');
  });

  // ---------------------------------------------------------------------------
  // Ícones (traço, 16 px). SVG montado com createElementNS.
  // ---------------------------------------------------------------------------

  const ICONES = {
    escudo: ['M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z'],
    conversa: ['M4 5h16v11H9l-5 4z'],
  };

  function icone(nome) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [atributo, valor] of Object.entries({
      viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor',
      'stroke-width': '2', 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      'aria-hidden': 'true', focusable: 'false', class: 'icone',
    })) svg.setAttribute(atributo, valor);
    for (const d of ICONES[nome]) {
      const caminho = document.createElementNS(ns, 'path');
      caminho.setAttribute('d', d);
      svg.append(caminho);
    }
    return svg;
  }

  // ---------------------------------------------------------------------------
  // Início
  // ---------------------------------------------------------------------------

  if (id) {
    carregar();
    carregarNovas();
  } else {
    mostrarNaoEncontrada();
  }
}
