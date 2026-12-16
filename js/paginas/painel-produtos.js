// Gestão de produtos do painel (pages/painel/gestao-produtos.html). Só admin (funcionário vai para a lista).
//   - lê e grava no back; no modo de exemplo as mudanças são simuladas e aparecem só no painel;
//   - campos que o formulário não mostra (peso, resumo do cartão, ordem…) ficam como estão, e um campo técnico
//     que a pessoa não mexeu é gravado como veio do back, mesmo num formato que o formulário não sabe mostrar;
//   - imagem por link https:// ou caminho do site (assets/img/…), com miniatura;
//   - produto novo ganha o endereço (slug) a partir do nome e vai para o fim do catálogo; o endereço de um
//     produto existente não muda;
//   - o formulário só aparece depois de "Editar" ou "+ Novo produto";
//   - ocultar e reativar acontecem na hora, com aviso;
//   - antes de descartar mudanças não salvas, pergunta.
// Texto vindo dos dados entra só com textContent (criar/definirTexto); valores de campo com .value.

import { abrirPainel } from '../componentes/acesso-painel.js';
import { contarSolicitacoes } from '../api/solicitacoes.js';
import { listarProdutosAdmin, salvarProduto, mudarVisibilidade, enderecoDaImagem } from '../api/admin.js';
import { criar, definirTexto } from '../utils/dom.js';
import { marcarErro, limparErro } from '../utils/validar.js';
import { mostrarCarregando, mostrarVazio, mostrarErro, limparEstado, mostrarAviso } from '../componentes/alerta.js';

const SEM_DADO = '—';
const APLICACOES_COM_COR = ['esgoto', 'agua-pluvial-drenagem', 'muros-acabamento', 'pavimentacao'];

// Campos que voltam ao back como vieram quando a pessoa não mexe neles (o PUT troca o produto inteiro).
const CAMPOS_TECNICOS = [
  'aplicacoes', 'descricao', 'fotos', 'imagem_medidas', 'medidas', 'volume_l', 'capacidade', 'tamanhos', 'opcoes',
];

const acesso = await abrirPainel({ area: document.querySelector('[data-lista]'), perfil: 'admin' });

if (acesso) {
  const { menu } = acesso;

  const elementos = {
    novo: document.querySelector('[data-novo]'),
    gestao: document.querySelector('[data-gestao]'),
    lista: document.querySelector('[data-lista]'),
    painelFormulario: document.querySelector('[data-painel-formulario]'),
    tituloFormulario: document.querySelector('[data-titulo-formulario]'),
    formulario: document.querySelector('[data-formulario]'),
    nome: document.querySelector('[data-campo-nome]'),
    endereco: document.querySelector('[data-endereco]'),
    categoria: document.querySelector('[data-campo-categoria]'),
    aplicacoes: document.querySelector('[data-campo-aplicacoes]'),
    descricao: document.querySelector('[data-campo-descricao]'),
    medidas: document.querySelector('[data-campo-medidas]'),
    volume: document.querySelector('[data-campo-volume]'),
    capacidade: document.querySelector('[data-campo-capacidade]'),
    camposSifonada: [...document.querySelectorAll('[data-so-sifonada]')],
    fotos: document.querySelector('[data-lista-fotos]'),
    imagemMedidas: document.querySelector('[data-campo-imagem-medidas]'),
    miniaturaMedidas: document.querySelector('[data-miniatura-medidas]'),
    tamanhos: document.querySelector('[data-lista-tamanhos]'),
    opcoes: document.querySelector('[data-lista-opcoes]'),
    ativo: document.querySelector('[data-campo-ativo]'),
    salvar: document.querySelector('[data-salvar]'),
    cancelar: document.querySelector('[data-cancelar]'),
    confirmar: document.querySelector('[data-confirmar]'),
  };

  let dados = null;          // { produtos, categorias, aplicacoes }
  let editando = null;       // produto aberto no formulário (null = nenhum)
  let ehNovo = false;
  let camposAoAbrir = {};    // campos técnicos como o formulário mostrou ao abrir
  let retrato = '';          // formulário ao abrir, para saber se mudou
  let contador = 0;          // ids únicos dos campos das listas
  const extrasDoTamanho = new WeakMap(); // linha → campos do tamanho que o formulário não mostra

  // ---------------------------------------------------------------------------
  // Carregar
  // ---------------------------------------------------------------------------

  async function carregar() {
    mostrarCarregando(elementos.lista, { formato: 'linhas', quantidade: 6, mensagem: 'Carregando produtos…' });
    try {
      dados = await listarProdutosAdmin();
    } catch (erro) {
      dados = null;
      if (erro?.status === 401) return;
      mostrarErro(elementos.lista, {
        titulo: 'Não foi possível carregar os produtos',
        mensagem: erro?.mensagem || 'Verifique a sua conexão e tente de novo.',
        aoTentarDeNovo: carregar,
      });
      return;
    }
    montarOpcoesDoFormulario();
    mostrarTabela();
  }

  async function carregarNovas() {
    try {
      menu.atualizarNovas((await contarSolicitacoes()).novas);
    } catch {
      // sem o contador
    }
  }

  // ---------------------------------------------------------------------------
  // Tabela
  // ---------------------------------------------------------------------------

  function nomeDaCategoria(slug) {
    return dados.categorias.find((categoria) => categoria.slug === slug)?.nome || SEM_DADO;
  }

  function nomeDaAplicacao(slug) {
    return dados.aplicacoes.find((aplicacao) => aplicacao.slug === slug)?.nome || slug;
  }

  function mostrarTabela() {
    if (!dados) return;
    if (!dados.produtos.length) {
      mostrarVazio(elementos.lista, {
        titulo: 'Nenhum produto cadastrado',
        mensagem: 'Use "+ Novo produto" para cadastrar o primeiro.',
      });
      return;
    }

    // "Aplicações" some quando o formulário fica ao lado (painel.css): elas já aparecem no formulário.
    // "Ações" logo depois de "Produto", para aparecer no celular sem arrastar a tabela.
    const cabecalhos = [
      criar('th', { texto: 'Produto', atributos: { scope: 'col' } }),
      criar('th', { texto: 'Ações', atributos: { scope: 'col' } }),
      criar('th', { texto: 'Situação', atributos: { scope: 'col' } }),
      criar('th', { classe: 'coluna-aplicacoes', texto: 'Aplicações', atributos: { scope: 'col' } }),
    ];

    const tabela = criar('table', { classe: 'tabela tabela-produtos' }, [
      criar('caption', { classe: 'visualmente-oculto', texto: 'Produtos do catálogo' }),
      criar('thead', {}, [criar('tr', {}, cabecalhos)]),
      criar('tbody', {}, dados.produtos.map(linha)),
    ]);

    const ocultos = dados.produtos.filter((produto) => !produto.ativo).length;
    const total = dados.produtos.length === 1 ? '1 produto' : `${dados.produtos.length} produtos`;
    const resumo = ocultos ? `${total} · ${ocultos === 1 ? '1 oculto' : `${ocultos} ocultos`}` : total;

    limparEstado(elementos.lista);
    elementos.lista.append(
      criar('div', { classe: 'tabela-caixa', atributos: { role: 'region', 'aria-label': 'Produtos do catálogo', tabindex: '0' } }, [tabela]),
      criar('p', { classe: 'painel-pe-texto gestao-resumo', texto: resumo }),
    );
  }

  function linha(produto) {
    const aberto = editando && !ehNovo && editando.slug === produto.slug;
    const foto = enderecoDaImagem(produto.fotos[0]);

    const editar = criar('button', { classe: 'acao-texto', atributos: { type: 'button', 'data-editar': produto.slug } }, [
      'Editar',
      criar('span', { classe: 'visualmente-oculto', texto: ` ${produto.nome}` }),
    ]);
    editar.addEventListener('click', () => pedirParaAbrir(produto, editar));

    const alternar = criar('button', { classe: 'acao-texto', atributos: { type: 'button', 'data-alternar': produto.slug } }, [
      produto.ativo ? 'Ocultar' : 'Reativar',
      criar('span', { classe: 'visualmente-oculto', texto: ` ${produto.nome}` }),
    ]);
    alternar.addEventListener('click', () => alternarVisibilidade(produto, alternar));

    return criar('tr', { classe: aberto ? 'linha-editando' : '' }, [
      criar('td', {}, [
        criar('div', { classe: 'produto-celula' }, [
          foto
            ? criar('img', { classe: 'produto-miniatura', atributos: { src: foto, alt: '', width: 56, height: 42, loading: 'lazy' } })
            : criar('span', { classe: 'produto-miniatura produto-miniatura-vazia', atributos: { 'aria-hidden': 'true' } }),
          criar('div', {}, [
            criar('p', { classe: 'produto-celula-nome', texto: produto.nome }),
            criar('p', { classe: 'produto-celula-categoria', texto: nomeDaCategoria(produto.categoria) + (aberto ? ' · editando' : '') }),
          ]),
        ]),
      ]),
      criar('td', {}, [criar('div', { classe: 'produto-acoes' }, [editar, alternar])]),
      criar('td', {}, [
        criar('span', {
          classe: `selo selo-status ${produto.ativo ? 'selo-ativo' : 'selo-oculto'}`,
          texto: produto.ativo ? 'Ativo' : 'Oculto',
        }),
      ]),
      criar('td', { classe: 'coluna-aplicacoes' }, [celulaAplicacoes(produto.aplicacoes)]),
    ]);
  }

  function celulaAplicacoes(slugs) {
    if (!slugs.length) return criar('span', { classe: 'tabela-sem-dado', texto: SEM_DADO });
    return criar(
      'ul',
      { classe: 'chips chips-coluna' },
      slugs.map((slug) => {
        const cor = APLICACOES_COM_COR.includes(slug) ? `chip-${slug}` : 'chip-neutro';
        return criar('li', {}, [criar('span', { classe: `chip ${cor}`, texto: nomeDaAplicacao(slug) })]);
      }),
    );
  }

  // ---------------------------------------------------------------------------
  // Ocultar / reativar
  // ---------------------------------------------------------------------------

  async function alternarVisibilidade(produto, botao) {
    const ativo = !produto.ativo;
    botao.disabled = true;
    let atualizado;
    try {
      atualizado = await mudarVisibilidade(produto, ativo);
    } catch (erro) {
      botao.disabled = false;
      botao.focus();
      mostrarAviso(erro?.mensagem || 'Não foi possível mudar a situação. Tente de novo.');
      return;
    }

    substituir(atualizado);
    // Se o produto está aberto no formulário, a caixa "Visível" acompanha (sem marcar o formulário como mudado).
    if (editando && !ehNovo && editando.slug === produto.slug) {
      const mudou = formularioMudou();
      editando = { ...editando, ativo };
      elementos.ativo.checked = ativo;
      if (!mudou) retrato = JSON.stringify(lerFormulario());
    }
    mostrarTabela();
    elementos.lista.querySelector(`[data-alternar="${CSS.escape(produto.slug)}"]`)?.focus();
    mostrarAviso(ativo ? `${produto.nome} reativado no catálogo.` : `${produto.nome} oculto do catálogo.`);
  }

  function substituir(produto) {
    const indice = dados.produtos.findIndex((item) => item.slug === produto.slug);
    if (indice >= 0) dados.produtos[indice] = produto;
    else dados.produtos.push(produto); // novo vai para o fim
  }

  // ---------------------------------------------------------------------------
  // Formulário: abrir e fechar
  // ---------------------------------------------------------------------------

  let origem = null; // botão que abriu o formulário (o foco volta para ele)

  async function pedirParaAbrir(produto, botao) {
    if (editando && !ehNovo && produto && editando.slug === produto.slug) {
      elementos.nome.focus();
      return;
    }
    if (formularioMudou() && !(await confirmarDescarte())) return;
    abrir(produto, botao);
  }

  function abrir(produto, botao) {
    origem = botao;
    ehNovo = !produto;
    editando = produto
      ? structuredClone(produto)
      : { slug: '', nome: '', categoria: '', aplicacoes: [], fotos: [], tamanhos: [], opcoes: {}, ativo: true, chaveMedidas: 'medidas' };

    definirTexto(elementos.tituloFormulario, ehNovo ? 'Novo produto' : 'Editar produto');
    definirTexto(elementos.salvar, ehNovo ? 'Criar produto' : 'Salvar alterações');
    preencher(editando);
    limparTodosOsErros();
    camposAoAbrir = lerCampos();
    retrato = JSON.stringify(lerFormulario());

    elementos.painelFormulario.hidden = false;
    elementos.gestao.classList.add('gestao-com-formulario');
    mostrarTabela();
    elementos.nome.focus();
  }

  function fechar() {
    const slug = !ehNovo && editando ? editando.slug : null;
    editando = null;
    ehNovo = false;
    retrato = '';
    elementos.painelFormulario.hidden = true;
    elementos.gestao.classList.remove('gestao-com-formulario');
    mostrarTabela();

    // O foco volta para quem abriu (a tabela foi refeita: procura o botão de novo).
    const destino = slug ? elementos.lista.querySelector(`[data-editar="${CSS.escape(slug)}"]`) : null;
    (destino || (origem && origem.isConnected ? origem : elementos.novo)).focus();
    origem = null;
  }

  function formularioMudou() {
    return Boolean(editando) && JSON.stringify(lerFormulario()) !== retrato;
  }

  /** Pergunta se pode descartar. Devolve true para descartar. */
  function confirmarDescarte() {
    const dialogo = elementos.confirmar;
    if (typeof dialogo.showModal !== 'function') {
      return Promise.resolve(window.confirm('Descartar as alterações? As mudanças deste produto ainda não foram salvas.'));
    }
    return new Promise((resolver) => {
      const descartar = dialogo.querySelector('[data-descartar]');
      const continuar = dialogo.querySelector('[data-continuar]');
      const quemTinhaFoco = document.activeElement;

      function terminar(resposta) {
        descartar.removeEventListener('click', aoDescartar);
        continuar.removeEventListener('click', aoContinuar);
        dialogo.removeEventListener('close', aoFechar);
        if (dialogo.open) dialogo.close();
        if (!resposta && quemTinhaFoco instanceof HTMLElement) quemTinhaFoco.focus();
        resolver(resposta);
      }
      const aoDescartar = () => terminar(true);
      const aoContinuar = () => terminar(false);
      const aoFechar = () => terminar(false); // Esc

      descartar.addEventListener('click', aoDescartar);
      continuar.addEventListener('click', aoContinuar);
      dialogo.addEventListener('close', aoFechar);
      dialogo.showModal();
      continuar.focus();
    });
  }

  elementos.novo.addEventListener('click', () => {
    if (editando && ehNovo) {
      elementos.nome.focus();
      return;
    }
    pedirParaAbrir(null, elementos.novo);
  });

  elementos.cancelar.addEventListener('click', async () => {
    if (formularioMudou() && !(await confirmarDescarte())) return;
    fechar();
  });

  // Aviso do navegador ao sair da página com mudanças não salvas.
  window.addEventListener('beforeunload', (evento) => {
    if (formularioMudou()) evento.preventDefault();
  });

  // ---------------------------------------------------------------------------
  // Formulário: campos
  // ---------------------------------------------------------------------------

  function montarOpcoesDoFormulario() {
    elementos.categoria.replaceChildren(
      criar('option', { texto: 'Escolha a categoria', atributos: { value: '' } }),
      ...dados.categorias.map((categoria) => criar('option', { texto: categoria.nome, atributos: { value: categoria.slug } })),
    );
    elementos.aplicacoes.replaceChildren(
      ...dados.aplicacoes.map((aplicacao) =>
        criar('label', { classe: 'marcar' }, [
          criar('input', { atributos: { type: 'checkbox', value: aplicacao.slug, name: 'aplicacoes' } }),
          aplicacao.nome,
        ]),
      ),
    );
  }

  function preencher(produto) {
    elementos.nome.value = produto.nome || '';
    elementos.categoria.value = produto.categoria || '';
    for (const caixa of elementos.aplicacoes.querySelectorAll('input')) {
      caixa.checked = produto.aplicacoes.includes(caixa.value);
    }
    elementos.descricao.value = produto.descricao || '';
    // As medidas podem ser texto, número ou uma estrutura; a estrutura não cabe no campo.
    elementos.medidas.value = ['string', 'number'].includes(typeof produto.medidas) ? String(produto.medidas) : '';
    elementos.volume.value = typeof produto.volume_l === 'number' ? String(produto.volume_l) : '';
    elementos.capacidade.value = typeof produto.capacidade === 'object' ? '' : produto.capacidade ?? '';
    mostrarCamposSifonada();
    elementos.imagemMedidas.value = produto.imagem_medidas || '';
    atualizarMiniatura(elementos.miniaturaMedidas, elementos.imagemMedidas.value);
    elementos.ativo.checked = produto.ativo !== false;

    elementos.fotos.replaceChildren(...produto.fotos.map((foto) => linhaFoto(foto)));
    elementos.tamanhos.replaceChildren(...produto.tamanhos.map((tamanho) => linhaTamanho(tamanho)));
    const opcoes = Object.entries(produto.opcoes || {}).flatMap(([tipo, lista]) =>
      (Array.isArray(lista) ? lista : []).map((texto) => linhaOpcao(tipo, texto)),
    );
    elementos.opcoes.replaceChildren(...opcoes);
    renumerar();
    mostrarEndereco();
  }

  // Endereço do produto no site (slug). Novo: criado do nome; existente: fixo.
  function mostrarEndereco() {
    const slug = ehNovo ? slugNovo(elementos.nome.value) : editando?.slug;
    definirTexto(
      elementos.endereco,
      slug ? `Endereço no site: produto.html?produto=${slug}` : 'O endereço no site é criado a partir do nome.',
    );
  }

  // Volume e capacidade só aparecem com a categoria "Caixas sifonadas".
  const CATEGORIA_SIFONADAS = 'caixas-sifonadas';
  function mostrarCamposSifonada() {
    const visivel = elementos.categoria.value === CATEGORIA_SIFONADAS;
    for (const campo of elementos.camposSifonada) campo.hidden = !visivel;
    if (!visivel) {
      limparErro(elementos.volume);
    }
  }
  elementos.categoria.addEventListener('change', mostrarCamposSifonada);

  elementos.nome.addEventListener('input', () => {
    if (ehNovo) mostrarEndereco();
  });

  function gerarSlug(texto) {
    return String(texto)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function slugNovo(nome) {
    const base = gerarSlug(nome);
    if (!base) return '';
    const usados = new Set(dados.produtos.map((produto) => produto.slug));
    let slug = base;
    for (let numero = 2; usados.has(slug); numero += 1) slug = `${base}-${numero}`;
    return slug;
  }

  // ---------- Listas editáveis (fotos, tamanhos, opções) ----------

  function novoId(prefixo) {
    contador += 1;
    return `${prefixo}-${contador}`;
  }

  function campoPequeno(rotulo, valor, { prefixo, tipo = 'text', modo, dado }) {
    const id = novoId(prefixo);
    const entrada = criar('input', {
      classe: 'campo-entrada',
      atributos: { id, type: tipo, autocomplete: 'off', inputmode: modo, [`data-${dado}`]: '' },
    });
    entrada.value = valor ?? '';
    return criar('div', { classe: 'campo' }, [
      criar('label', { classe: 'campo-rotulo', texto: rotulo, atributos: { for: id } }),
      entrada,
      criar('p', { classe: 'campo-erro', atributos: { id: `${id}-erro`, hidden: true } }),
    ]);
  }

  function botaoRemover(rotuloOculto, aoRemover) {
    const botao = criar('button', { classe: 'acao-texto botao-remover', atributos: { type: 'button' } }, [
      'Remover',
      criar('span', { classe: 'visualmente-oculto', texto: ` ${rotuloOculto}` }),
    ]);
    botao.addEventListener('click', aoRemover);
    return botao;
  }

  // Remove uma linha e leva o foco para algo que continua na tela.
  function removerLinha(item, botaoAdicionar) {
    const proxima = item.nextElementSibling || item.previousElementSibling;
    item.remove();
    renumerar();
    (proxima?.querySelector('input') || botaoAdicionar).focus();
  }

  function linhaFoto(valor = '') {
    const item = criar('li', { classe: 'linha-editavel linha-foto' });
    const campo = campoPequeno('Foto', valor, { prefixo: 'foto', dado: 'foto' });
    const entrada = campo.querySelector('input');
    entrada.setAttribute('aria-describedby', 'ajuda-imagem');
    const miniatura = criar('span', { classe: 'miniatura' });
    atualizarMiniatura(miniatura, valor);
    ligarMiniatura(entrada, miniatura);

    item.append(
      criar('div', { classe: 'link-imagem' }, [campo, miniatura]),
      botaoRemover('foto', () => removerLinha(item, document.querySelector('[data-adicionar-foto]'))),
    );
    return item;
  }

  function linhaTamanho(tamanho = {}) {
    const item = criar('li', { classe: 'linha-editavel linha-tamanho' });
    const { nome, medida_interna_cm: interna, medida_externa_cm: externa, peso_aprox_kg: peso, ...extras } = tamanho;
    extrasDoTamanho.set(item, extras);
    item.append(
      criar('div', { classe: 'linha-campos' }, [
        campoPequeno('Nome', nome, { prefixo: 'tamanho-nome', dado: 'tamanho-nome' }),
        campoPequeno('Medida interna (cm)', interna, { prefixo: 'tamanho-interna', dado: 'tamanho-interna' }),
        campoPequeno('Medida externa (cm)', externa, { prefixo: 'tamanho-externa', dado: 'tamanho-externa' }),
        campoPequeno('Peso aprox. (kg)', peso === undefined ? '' : String(peso).replace('.', ','), {
          prefixo: 'tamanho-peso', dado: 'tamanho-peso', modo: 'decimal',
        }),
      ]),
      botaoRemover('tamanho', () => removerLinha(item, document.querySelector('[data-adicionar-tamanho]'))),
    );
    return item;
  }

  function linhaOpcao(tipo = '', texto = '') {
    const item = criar('li', { classe: 'linha-editavel linha-opcao' });
    item.append(
      criar('div', { classe: 'linha-campos' }, [
        campoPequeno('Tipo', tipo, { prefixo: 'opcao-tipo', dado: 'opcao-tipo' }),
        campoPequeno('Opção', texto, { prefixo: 'opcao-texto', dado: 'opcao-texto' }),
      ]),
      botaoRemover('opção', () => removerLinha(item, document.querySelector('[data-adicionar-opcao]'))),
    );
    return item;
  }

  // Rótulos numerados ("Foto 1", "Tamanho 2 – nome"…) para cada linha se distinguir no leitor de tela.
  function renumerar() {
    elementos.fotos.querySelectorAll('.linha-foto').forEach((item, indice) => {
      definirTexto(item.querySelector('label'), `Foto ${indice + 1}`);
      definirTexto(item.querySelector('.botao-remover .visualmente-oculto'), ` foto ${indice + 1}`);
    });
    for (const [lista, nome] of [[elementos.tamanhos, 'tamanho'], [elementos.opcoes, 'opção']]) {
      [...lista.children].forEach((item, indice) => {
        // O grupo fica nos campos (não no <li>): um <li> com role="group" deixa de ser item da lista.
        const grupo = item.querySelector('.linha-campos');
        grupo.setAttribute('aria-label', `${nome.charAt(0).toUpperCase() + nome.slice(1)} ${indice + 1}`);
        grupo.setAttribute('role', 'group');
        definirTexto(item.querySelector('.botao-remover .visualmente-oculto'), ` ${nome} ${indice + 1}`);
      });
    }
  }

  function adicionarLinha(lista, novaLinha) {
    const item = novaLinha();
    lista.append(item);
    renumerar();
    item.querySelector('input')?.focus();
  }

  document.querySelector('[data-adicionar-foto]').addEventListener('click', () => adicionarLinha(elementos.fotos, () => linhaFoto()));
  document.querySelector('[data-adicionar-tamanho]').addEventListener('click', () => adicionarLinha(elementos.tamanhos, () => linhaTamanho()));
  document.querySelector('[data-adicionar-opcao]').addEventListener('click', () => adicionarLinha(elementos.opcoes, () => linhaOpcao()));

  // ---------- Miniatura da imagem ----------

  function atualizarMiniatura(alvo, valor) {
    const texto = String(valor ?? '').trim();
    const endereco = texto && linkValido(texto) ? enderecoDaImagem(texto) : null;
    alvo.classList.remove('miniatura-erro');
    if (!endereco) {
      alvo.replaceChildren();
      return;
    }
    const imagem = criar('img', { atributos: { src: endereco, alt: '', width: 56, height: 42 } });
    imagem.addEventListener('error', () => {
      imagem.remove();
      alvo.classList.add('miniatura-erro');
    });
    alvo.replaceChildren(imagem);
  }

  function ligarMiniatura(entrada, alvo) {
    let espera = null;
    entrada.addEventListener('input', () => {
      clearTimeout(espera);
      espera = setTimeout(() => atualizarMiniatura(alvo, entrada.value), 400);
    });
  }

  ligarMiniatura(elementos.imagemMedidas, elementos.miniaturaMedidas);

  // https://… ou caminho do site (assets/img/…), sem "..", sem "//" e sem outro protocolo.
  function linkValido(valor) {
    if (/^https:\/\//i.test(valor)) {
      try {
        return Boolean(new URL(valor).hostname);
      } catch {
        return false;
      }
    }
    return /^[a-z0-9_-][a-z0-9_\-./]*$/i.test(valor) && !valor.includes('..') && !valor.includes('//');
  }

  // ---------------------------------------------------------------------------
  // Ler, validar e salvar
  // ---------------------------------------------------------------------------

  const texto = (campo) => campo.value.trim();

  /** Produto do formulário. Campo técnico igual ao que abriu fica com o valor original, não com o lido da tela. */
  function lerFormulario() {
    if (!editando) return null;
    const produto = lerCampos();
    for (const campo of CAMPOS_TECNICOS) {
      if (JSON.stringify(produto[campo]) === JSON.stringify(camposAoAbrir[campo])) produto[campo] = editando[campo];
      else if (campo === 'fotos') produto.imagem_url = undefined; // passa a valer a primeira foto da lista nova
    }
    // Nas sifonadas o catálogo guarda as medidas em "medida_cm": mantém a mesma chave.
    if (produto.chaveMedidas === 'medida_cm') produto.medida_cm = produto.medidas;
    return produto;
  }

  function lerCampos() {
    const medidas = texto(elementos.medidas);
    const ehSifonada = elementos.categoria.value === CATEGORIA_SIFONADAS;

    const tamanhos = [...elementos.tamanhos.children]
      .map((item) => {
        const valor = (dado) => item.querySelector(`[data-${dado}]`).value.trim();
        const tamanho = { ...(extrasDoTamanho.get(item) || {}) };
        const campos = {
          nome: valor('tamanho-nome'),
          medida_interna_cm: valor('tamanho-interna'),
          medida_externa_cm: valor('tamanho-externa'),
        };
        for (const [chave, conteudo] of Object.entries(campos)) if (conteudo) tamanho[chave] = conteudo;
        const peso = valor('tamanho-peso');
        if (peso) tamanho.peso_aprox_kg = /^\d+([.,]\d+)?$/.test(peso) ? Number(peso.replace(',', '.')) : peso;
        return tamanho;
      })
      .filter((tamanho) => Object.keys(tamanho).length);

    const opcoes = {};
    for (const item of elementos.opcoes.children) {
      const tipo = item.querySelector('[data-opcao-tipo]').value.trim().toLowerCase();
      const conteudo = item.querySelector('[data-opcao-texto]').value.trim();
      if (!tipo && !conteudo) continue;
      (opcoes[tipo] ||= []).push(conteudo);
    }

    // Aplicação do produto que não está entre as opções (saiu do catálogo): continua na lista,
    // para o salvamento avisar em vez de apagar a ligação em silêncio.
    const foraDasOpcoes = editando.aplicacoes.filter((slug) => !dados.aplicacoes.some((aplicacao) => aplicacao.slug === slug));

    return {
      ...editando,
      slug: ehNovo ? slugNovo(elementos.nome.value) : editando.slug,
      nome: texto(elementos.nome),
      categoria: elementos.categoria.value,
      aplicacoes: [...[...elementos.aplicacoes.querySelectorAll('input:checked')].map((caixa) => caixa.value), ...foraDasOpcoes],
      descricao: texto(elementos.descricao) || undefined,
      fotos: [...elementos.fotos.querySelectorAll('[data-foto]')].map((campo) => campo.value.trim()).filter(Boolean),
      imagem_medidas: texto(elementos.imagemMedidas) || undefined,
      medidas: medidas || undefined,
      // Volume em número (o cartão e a ficha leem "volume_l" como número); texto inválido é barrado em validar().
      // Fora das caixas sifonadas, volume e capacidade não são salvos (os campos ficam escondidos).
      volume_l: ehSifonada && /^\d+$/.test(texto(elementos.volume)) ? Number(texto(elementos.volume)) : undefined,
      capacidade: (ehSifonada && texto(elementos.capacidade)) || undefined,
      tamanhos,
      opcoes,
      ativo: elementos.ativo.checked,
    };
  }

  function limparTodosOsErros() {
    for (const campo of elementos.formulario.querySelectorAll('[aria-invalid]')) limparErro(campo);
  }

  // Erros por campo; o foco vai para o primeiro. Devolve true se está tudo certo.
  function validar() {
    limparTodosOsErros();
    const erros = [];
    const erro = (campo, mensagem) => erros.push([campo, mensagem]);

    const nome = texto(elementos.nome);
    if (nome.length < 2 || nome.length > 150) erro(elementos.nome, 'Informe o nome do produto (de 2 a 150 caracteres).');
    if (!elementos.categoria.value) erro(elementos.categoria, 'Escolha a categoria.');

    const mensagemLink = 'Use um link que comece com https:// ou um caminho do site (assets/img/…).';
    for (const campo of elementos.fotos.querySelectorAll('[data-foto]')) {
      if (texto(campo) && !linkValido(texto(campo))) erro(campo, mensagemLink);
    }
    if (texto(elementos.imagemMedidas) && !linkValido(texto(elementos.imagemMedidas))) erro(elementos.imagemMedidas, mensagemLink);
    if (elementos.categoria.value === CATEGORIA_SIFONADAS && texto(elementos.volume) && !/^\d+$/.test(texto(elementos.volume))) erro(elementos.volume, 'Use só números inteiros (ex.: 63).');

    for (const item of elementos.tamanhos.children) {
      const [campoNome, interna, externa, peso] = ['tamanho-nome', 'tamanho-interna', 'tamanho-externa', 'tamanho-peso'].map((dado) =>
        item.querySelector(`[data-${dado}]`),
      );
      const algumDado = [interna, externa, peso].some((campo) => texto(campo));
      if (!texto(campoNome) && algumDado) erro(campoNome, 'Informe o nome do tamanho (ex.: Caixa de 40).');
      if (texto(peso) && !/^\d+([.,]\d+)?$/.test(texto(peso))) erro(peso, 'Use só números (ex.: 14 ou 14,5).');
    }

    for (const item of elementos.opcoes.children) {
      const tipo = item.querySelector('[data-opcao-tipo]');
      const conteudo = item.querySelector('[data-opcao-texto]');
      if (texto(conteudo) && !texto(tipo)) erro(tipo, 'Informe o tipo (ex.: tampa).');
      if (texto(tipo) && !texto(conteudo)) erro(conteudo, 'Escreva a opção ou remova a linha.');
    }

    for (const [campo, mensagem] of erros) marcarErro(campo, mensagem);
    if (erros.length) erros[0][0].focus();
    return !erros.length;
  }

  // O erro some assim que a pessoa corrige o campo.
  elementos.formulario.addEventListener('input', (evento) => {
    const campo = evento.target;
    if (campo instanceof HTMLElement && campo.getAttribute('aria-invalid') === 'true') limparErro(campo);
  });

  elementos.formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (!editando || !validar()) return;

    const produto = lerFormulario();
    const textoBotao = elementos.salvar.textContent;
    elementos.salvar.disabled = true;
    definirTexto(elementos.salvar, 'Salvando…');

    let salvo;
    try {
      salvo = await salvarProduto(produto, { novo: ehNovo });
    } catch (erro) {
      elementos.salvar.disabled = false;
      definirTexto(elementos.salvar, textoBotao);
      mostrarAviso(erro?.mensagem || 'Não foi possível salvar. Tente de novo.');
      return;
    }

    elementos.salvar.disabled = false;
    definirTexto(elementos.salvar, textoBotao);
    const novo = ehNovo;
    substituir(salvo);
    editando = salvo;
    ehNovo = false;
    fechar();
    mostrarAviso(novo ? `${salvo.nome} criado.` : `Alterações de ${salvo.nome} salvas.`);
  });

  // ---------------------------------------------------------------------------
  // Início
  // ---------------------------------------------------------------------------

  carregar();
  carregarNovas();
}
