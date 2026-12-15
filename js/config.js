// Configuração do front: endereço da API, rotas da API e caminhos das páginas.
// Nada de senha, token ou chave aqui.

// Back-end (FastAPI) rodando localmente na porta 8000.
export const API_URL = 'http://localhost:8000/api';

// Tempo máximo de espera de uma resposta da API (em milissegundos).
export const TEMPO_LIMITE_MS = 30000;

// Rotas da API (estado atual do back, ver contexto/tecnico.md).
export const ROTAS_API = {
  catalogo: {
    aplicacoes: '/catalogo/aplicacoes',
    categorias: '/catalogo/categorias',
    produtos: '/catalogo/produtos',
    comparar: '/catalogo/comparar',
  },
  chat: {
    mensagens: '/chat/mensagens',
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

// Dados do catálogo guardados no próprio site.
// PROVISÓRIO (decisão de 14/12/2026, opção B): o catálogo lê este arquivo enquanto o back
// não devolve slug, aplicações, fotos e tamanhos (itens 4, 14, 22 e 23 do contexto/backend.md).
// É uma cópia de contexto/catalogo.json: quando aquele arquivo mudar, copie de novo.
export const DADOS = {
  catalogo: pagina('assets/dados/catalogo.json'),
  // Só no modo de exemplo do painel (ver DADOS_DE_EXEMPLO abaixo).
  exemploSolicitacoes: pagina('assets/dados/exemplo-solicitacoes.json'),
  // Só no modo de exemplo do Humanize (respostas prontas da IA, etapa 7).
  exemploChat: pagina('assets/dados/exemplo-chat.json'),
};

// TEMPORÁRIO (decisão de 14/12/2026, etapa 10): modo de exemplo do painel, para ver as telas sem o back.
// true  → o login mostra "Entrar com dados de exemplo", o painel lê assets/dados/exemplo-solicitacoes.json
//         e mostra a faixa "Dados de exemplo"; o Humanize lê assets/dados/exemplo-chat.json no lugar da IA
//         e simula o envio da solicitação (etapa 7);
// false → tudo vai para a API de verdade.
// No repositório fica false (decisão de 14/12/2026, opção B). Para ver o painel sem o back, troque para true
// no seu computador e NÃO commite essa troca.
export const DADOS_DE_EXEMPLO = false;
