// Detalhe da solicitação do painel (pages/painel/solicitacao.html?id=).
//   - sem relatório do Humanize, mostra o texto que chegou com a solicitação, como "Resumo enviado";
//   - campo do relatório sem dado mostra "—";
//   - produto de interesse que existe no catálogo ganha foto e link; os outros, só o nome;
//   - o link do WhatsApp vem do back. Sem ele, o botão fica desativado com uma nota; no modo de exemplo,
//     o botão só mostra um aviso;
//   - status, responsável e "Marcar como sob medida" gravam na hora e mostram o que o back confirmou;
//     se ele recusar, avisa e volta como estava;
//   - o selo "Gerado por IA" só aparece quando o back diz que o relatório veio da IA;
//   - abrir uma solicitação "Nova" não muda o status: quem muda é o funcionário.
// Texto vindo da API entra só com textContent (criar/definirTexto).

import { PAGINAS, DADOS_DE_EXEMPLO } from '../config.js';
import { abrirPainel } from '../componentes/acesso-painel.js';
import {
  obterSolicitacao, listarSolicitacoes, contarSolicitacoes, mudarStatus, mudarSobMedida, mudarResponsavel,
} from '../api/solicitacoes.js';
import { obterCatalogo } from '../api/catalogo.js';
import { criar, definirTexto, limpar } from '../utils/dom.js';
import { confirmarEscolha } from '../utils/escolha.js';
import { formatarRecebidaFrase, formatarDataHora, formatarTelefone, descreverStatus, OPCOES_STATUS } from '../utils/formatar.js';
import { mostrarCarregando, mostrarVazio, mostrarErro, limparEstado, mostrarAviso } from '../componentes/alerta.js';

const SEM_DADO = '—';
// Aplicações conhecidas (classes chip-<slug> do componentes.css). Outra aplicação usa o chip neutro.
const APLICACOES_COM_COR = ['esgoto', 'agua-pluvial-drenagem', 'muros-acabamento', 'pavimentacao'];
const CLASSES_STATUS = ['selo-nova', 'selo-atendimento', 'selo-concluida', 'selo-cancelada'];

const acesso = await abrirPainel({ area: document.querySelector('[data-estado]') });

if (acesso) {
  const { menu, usuario } = acesso;

  const elementos = {
    estado: document.querySelector('[data-estado]'),
    solicitacao: document.querySelector('[data-solicitacao]'),
    cliente: document.querySelector('[data-cliente]'),
    seloStatus: document.querySelector('[data-selo-status]'),
    numero: document.querySelector('[data-numero]'),
    relatorio: document.querySelector('[data-relatorio]'),
    contatoNome: document.querySelector('[data-contato-nome]'),
    contatoTelefone: document.querySelector('[data-contato-telefone]'),
    whatsapp: document.querySelector('[data-whatsapp]'),
    status: document.querySelector('[data-status]'),
    sobMedida: document.querySelector('[data-sob-medida]'),
    responsavel: document.querySelector('[data-responsavel]'),
    assumir: document.querySelector('[data-assumir]'),
  };

  const id = lerId();
  let solicitacao = null;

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

  // Contador "N novas" do menu, contado pelo back. Se falhar, fica como estava.
  async function carregarNovas() {
    try {
      menu.atualizarNovas((await contarSolicitacoes()).novas);
    } catch {
      // sem o contador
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

    // Sem relatório, o texto que chegou com a solicitação (mensagem_inicial).
    // Esse texto é montado pelo Humanize (resumo ou texto fixo), não escrito pelo cliente.
    if (!relatorio) {
      alvo.replaceChildren(
        criar('div', { classe: 'relatorio-cabeca' }, [
          criar('h2', { classe: 'painel-cartao-titulo', texto: 'Resumo enviado', atributos: { id: 'titulo-relatorio' } }),
        ]),
        criar('p', { classe: 'relatorio-nota', texto: 'Esta solicitação ainda não tem o relatório completo do Humanize. Abaixo, o texto que chegou com ela.' }),
        criar('div', { classe: 'relatorio-resumo' }, [criar('p', { texto: solicitacao.mensagem || SEM_DADO })]),
      );
      return;
    }

    const produtos = await montarProdutos(relatorio.produtos);

    alvo.replaceChildren(
      criar('div', { classe: 'relatorio-cabeca' }, [
        criar('h2', { classe: 'painel-cartao-titulo', texto: 'Relatório do Humanize', atributos: { id: 'titulo-relatorio' } }),
        criar('span', { classe: 'selo selo-ia', texto: relatorio.geradoPorIa ? 'Gerado por IA · conferir' : 'Conferir' }),
      ]),
      criar('div', { classe: 'relatorio-resumo' }, [
        criar('h3', { classe: 'rotulo-pequeno', texto: 'Resumo' }),
        criar('p', { texto: relatorio.resumo || SEM_DADO }),
      ]),
      relatorio.necessidade && relatorio.necessidade !== relatorio.resumo
        ? criar('div', { classe: 'relatorio-produtos' }, [
            criar('h3', { classe: 'rotulo-pequeno', texto: 'Necessidade' }),
            criar('p', { texto: relatorio.necessidade }),
          ])
        : '',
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

  /** Um par rótulo/valor do relatório. Valor vazio mostra "—". */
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

  // ---------- Produtos de interesse ----------

  // Compara nomes sem acento, maiúsculas e espaços a mais ("Caixa sifonada 63 Litros" = "caixa sifonada 63 litros").
  function chave(texto) {
    return String(texto)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function montarProdutos(interesse) {
    if (!interesse.length) return criar('p', { classe: 'sem-dado', texto: SEM_DADO });

    // Foto e link vêm do catálogo. Se não carregar, os produtos aparecem só com o nome.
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
      interesse.map(({ slug, nome }) => {
        const produto = porNome.get(chave(slug)) || porNome.get(chave(nome));
        if (!produto) {
          // Sem link, texto simples (sem a caixa, para não parecer clicável).
          return criar('li', {}, [criar('span', { classe: 'produto-interesse produto-interesse-texto', texto: nome })]);
        }
        const foto = produto.fotos[0];
        return criar('li', {}, [
          criar(
            'a',
            {
              classe: 'produto-interesse produto-interesse-link',
              // Abre o site em outra aba, sem tirar o funcionário do painel.
              atributos: {
                href: `${PAGINAS.produto}?produto=${encodeURIComponent(produto.slug)}`,
                target: '_blank',
                rel: 'noopener',
              },
            },
            [
              foto ? criar('img', { atributos: { src: foto, alt: '', width: 56, height: 42, loading: 'lazy' } }) : null,
              criar('span', { texto: produto.nome }),
              criar('span', { classe: 'visualmente-oculto', texto: ' (abre em outra aba)' }),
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
    mostrarWhatsapp(nome);
  }

  function mostrarWhatsapp(nome) {
    const alvo = elementos.whatsapp;
    const texto = 'Abrir conversa no WhatsApp';

    // Link montado pelo back: abre em outra aba.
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

    // Modo de exemplo: os telefones são fictícios, então o botão não abre o WhatsApp.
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

    // O back manda o link vazio quando o telefone não é válido: o botão fica desativado e explica o motivo.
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
    mostrarResponsavel();
  }

  // O detalhe traz só o número do responsável. O nome do próprio usuário já é conhecido;
  // o de outra pessoa vem da lista.
  async function mostrarResponsavel() {
    const { responsavelId } = solicitacao;
    const souEu = responsavelId === usuario.id;
    definirTexto(elementos.assumir, souEu ? 'Deixar o atendimento' : 'Assumir atendimento');

    if (responsavelId === null || souEu) {
      definirTexto(elementos.responsavel, souEu ? `${usuario.nome} (você)` : 'Ninguém assumiu ainda');
      return;
    }
    definirTexto(elementos.responsavel, 'Outra pessoa da equipe');
    try {
      const naLista = (await listarSolicitacoes()).find((item) => item.id === solicitacao.id);
      // A pessoa pode ter assumido enquanto a lista carregava.
      if (naLista?.responsavel && solicitacao.responsavelId === responsavelId) {
        definirTexto(elementos.responsavel, naLista.responsavel);
      }
    } catch {
      // sem o nome
    }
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

  // Com as setas do teclado, só grava no Enter ou ao sair da caixa.
  confirmarEscolha(elementos.status, async (novo) => {
    const escolha = elementos.status;
    const anterior = escolha.dataset.anterior;

    escolha.disabled = true;
    try {
      // O relatório já está na tela: da resposta, interessa o status confirmado.
      ({ status: solicitacao.status } = await mudarStatus(solicitacao.id, novo));
    } catch (erro) {
      escolha.value = anterior;
      escolha.disabled = false;
      escolha.focus();
      mostrarAviso(erro?.mensagem || 'Não foi possível mudar o status. Tente de novo.');
      return;
    }

    escolha.value = solicitacao.status;
    escolha.dataset.anterior = escolha.value;
    escolha.disabled = false;
    escolha.focus();
    atualizarSeloStatus();

    carregarNovas();
    // Mesmo aviso da lista.
    mostrarAviso(`Status de ${solicitacao.cliente || 'cliente sem nome'} alterado para ${descreverStatus(solicitacao.status).texto}.`);
  }, () => elementos.status.dataset.anterior);

  elementos.sobMedida.addEventListener('change', async () => {
    const caixa = elementos.sobMedida;
    const marcado = caixa.checked;

    caixa.disabled = true;
    try {
      ({ sobMedida: solicitacao.sobMedida } = await mudarSobMedida(solicitacao.id, marcado));
    } catch (erro) {
      caixa.checked = !marcado;
      caixa.disabled = false;
      caixa.focus();
      mostrarAviso(erro?.mensagem || 'Não foi possível salvar. Tente de novo.');
      return;
    }

    caixa.checked = solicitacao.sobMedida === true;
    caixa.disabled = false;
    caixa.focus();
    mostrarAviso(caixa.checked ? 'Solicitação marcada como sob medida.' : 'Solicitação desmarcada como sob medida.');
  });

  elementos.assumir.addEventListener('click', async () => {
    const botao = elementos.assumir;
    const assumir = solicitacao.responsavelId !== usuario.id;

    botao.disabled = true;
    try {
      ({ responsavelId: solicitacao.responsavelId } = await mudarResponsavel(solicitacao.id, assumir ? usuario.id : null));
    } catch (erro) {
      botao.disabled = false;
      botao.focus();
      mostrarAviso(erro?.mensagem || 'Não foi possível salvar. Tente de novo.');
      return;
    }

    mostrarResponsavel();
    botao.disabled = false;
    botao.focus();
    mostrarAviso(assumir ? 'Você assumiu este atendimento.' : 'O atendimento ficou sem responsável.');
  });

  // ---------------------------------------------------------------------------
  // Ícones (traço, 16 px). SVG montado com createElementNS.
  // ---------------------------------------------------------------------------

  const ICONES = {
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
