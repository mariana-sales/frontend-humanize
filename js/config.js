// Configuração do front: endereço da API, rotas da API e caminhos das páginas.
// Nada de senha, token ou chave aqui.

// Back-end (FastAPI) rodando localmente na porta 8000.
export const API_URL = 'http://localhost:8000/api';

// Tempo máximo de espera de uma resposta da API (em milissegundos).
export const TEMPO_LIMITE_MS = 30000;

// O chat espera mais: o back pode tentar a IA duas vezes, com até 20 s cada.
export const TEMPO_LIMITE_CHAT_MS = 50000;

// Rotas da API (docs/CONTRATO_API.md do back).
export const ROTAS_API = {
  catalogo: {
    aplicacoes: '/catalogo/aplicacoes',
    categorias: '/catalogo/categorias',
    produtos: '/catalogo/produtos',
    comparar: '/catalogo/comparar',
  },
  chat: {
    sessoes: '/chat/sessoes',
    contato: (id) => `/chat/sessoes/${encodeURIComponent(id)}/contato`,
    mensagens: (id) => `/chat/sessoes/${encodeURIComponent(id)}/mensagens`,
    encaminhar: (id) => `/chat/sessoes/${encodeURIComponent(id)}/encaminhar`,
  },
  solicitacoes: {
    criar: '/solicitacoes',
    lista: '/solicitacoes',
    detalhe: (id) => `/solicitacoes/${encodeURIComponent(id)}`,
  },
  auth: {
    login: '/auth/login',
  },
  admin: {
    produtos: '/admin/produtos',
    produto: (id) => `/admin/produtos/${encodeURIComponent(id)}`,
    categorias: '/admin/categorias',
    usuarios: '/admin/usuarios',
  },
};

// Raiz do site (a pasta do index.html), calculada a partir deste arquivo (js/config.js).
// Assim os links funcionam igual em index.html, em pages/ e em pages/painel/.
const RAIZ = new URL('../', import.meta.url);
const pagina = (caminho) => new URL(caminho, RAIZ).href;

/**
 * Endereço completo de um arquivo do site a partir da raiz (ex.: 'assets/img/produtos/x.png').
 * Usado para os caminhos que vêm nos dados do catálogo.
 * @param {string} caminho
 * @returns {string}
 */
export const enderecoDoSite = pagina;

export const PAGINAS = {
  inicio: pagina('index.html'),
  produtos: pagina('pages/produtos.html'),
  produto: pagina('pages/produto.html'),
  comparar: pagina('pages/comparar.html'),
  assistente: pagina('pages/assistente.html'),
  sobre: pagina('pages/sobre.html'),
  painelLogin: pagina('pages/painel/login.html'),
  painelSolicitacoes: pagina('pages/painel/solicitacoes.html'),
  painelSolicitacao: pagina('pages/painel/solicitacao.html'),
  painelGestaoProdutos: pagina('pages/painel/gestao-produtos.html'),
};

// Arquivos de imagem do site.
export const IMAGENS = {
  logo: pagina('assets/img/logo-ecocaixas.png'),
};

// Dados de exemplo guardados no próprio site. Só são lidos com DADOS_DE_EXEMPLO = true (ver abaixo).
export const DADOS = {
  // Produtos do site e da gestão. São os produtos reais da empresa, usados quando o back não está ligado.
  catalogo: pagina('assets/dados/catalogo.json'),
  // Solicitações do painel (pessoas e telefones fictícios).
  exemploSolicitacoes: pagina('assets/dados/exemplo-solicitacoes.json'),
  // Respostas prontas do Humanize, no lugar da IA.
  exemploChat: pagina('assets/dados/exemplo-chat.json'),
};

// Modo de exemplo: um lugar só para escolher de onde vêm TODOS os dados do site.
// true  → nada vai ao back. Produtos, solicitações e conversa vêm de assets/dados/; o login mostra
//         "Entrar com dados de exemplo", o painel mostra a faixa "Dados de exemplo" e as mudanças são simuladas;
// false → tudo vem do back (catálogo, Humanize, login, solicitações e gestão de produtos).
// No repositório fica false. Para ver o site sem o back, troque para true
// no seu computador e NÃO commite essa troca.
export const DADOS_DE_EXEMPLO = false;
