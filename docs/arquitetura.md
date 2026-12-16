# Arquitetura

O front-end é um site estático: o navegador carrega HTML, CSS e JavaScript e busca os dados na API. Não há framework nem etapa de build.

```mermaid
flowchart LR
    N[Navegador<br>site e painel] -->|JSON| A[API<br>FastAPI]
    A --> B[(PostgreSQL)]
    A --> I[Serviço de IA]
    N -->|link criado pela API| W[WhatsApp]
```

O navegador nunca fala direto com o banco nem com o serviço de IA. As chaves ficam só no back-end.

## Pastas

| Pasta ou arquivo | Responsabilidade |
|---|---|
| `css/base.css` | Variáveis (cores, fontes, medidas), reset e regras gerais |
| `css/layout.css` | Cabeçalho, rodapé, seções e grades |
| `css/componentes.css` | Botões, cartões, filtros, selos, formulários, alertas e estados |
| `css/paginas/` | Estilos próprios de cada página |
| `js/config.js` | Endereço da API, rotas, caminhos das páginas e modo de exemplo |
| `js/api/` | Chamadas à API, um arquivo por assunto |
| `js/componentes/` | Partes reutilizadas: cabeçalho, rodapé, menu e acesso do painel, cartão de produto, mensagens e alertas |
| `js/paginas/` | Comportamento de cada página |
| `js/utils/` | Funções de apoio: DOM, sessão, validação, formatação e comparação |
| `assets/img/` | Logo e fotos dos produtos |
| `assets/dados/` | Dados usados só no modo de exemplo |

## Páginas

| Página | Script | Parâmetros na URL |
|---|---|---|
| `index.html` | `inicio.js` | – |
| `pages/produtos.html` | `produtos.js` | `categoria`, `aplicacao`, `busca` |
| `pages/produto.html` | `produto.js` | `produto` (slug) |
| `pages/comparar.html` | `comparar.js` | `produtos` (slugs separados por vírgula) |
| `pages/assistente.html` | `assistente.js` | – |
| `pages/sobre.html` | só cabeçalho e rodapé | – |
| `pages/painel/login.html` | `painel-login.js` | `sessao`, `voltar` |
| `pages/painel/solicitacoes.html` | `painel-solicitacoes.js` | `status`, `sob_medida`, `ordem`, `pagina` |
| `pages/painel/solicitacao.html` | `painel-solicitacao.js` | `id` |
| `pages/painel/gestao-produtos.html` | `painel-produtos.js` | – |

Slug é o nome do item em formato de endereço, como `caixas-sifonadas`.

## Como uma página busca dados

1. O script da página chama uma função de `js/api/`, como `obterCatalogo()`.
2. Essa função usa `requisitar()`, de `js/api/cliente.js`, o ponto único de chamadas à API.
3. A resposta é convertida para um formato próprio do front. Se a API mudar um campo, a mudança fica em `js/api/`.
4. A página mostra o resultado ou o estado correspondente: carregando, vazio ou erro.

O `cliente.js` cuida do endereço da API, do JSON, do token do painel, do tempo limite e dos erros. Toda falha vira um `ErroApi`, com status, código, mensagem em português e, quando a API informa, os campos recusados.

| Situação | O que o front faz |
|---|---|
| Sem conexão ou tempo esgotado | Mostra uma mensagem e permite tentar de novo |
| 401 em rota do painel | Apaga a sessão e volta ao login |
| 422 | Pede para conferir os dados |
| 429 | Avisa que o limite foi atingido |
| 5xx | Mostra uma mensagem própria, sem o texto interno do servidor |

O tempo limite é de 30 segundos. No chat é de 50 segundos, porque a API pode precisar tentar a IA mais de uma vez.

## Rotas usadas

| Assunto | Rotas | Arquivo |
|---|---|---|
| Catálogo | `GET /catalogo/categorias`, `/catalogo/aplicacoes`, `/catalogo/produtos` | `catalogo.js` |
| Humanize | `POST /chat/sessoes` e, na sessão, `/consentimento`, `/contato`, `/mensagens` e `/encaminhar` | `chat.js` |
| Solicitações | `POST /solicitacoes`; no painel, `GET` da lista, da contagem e do detalhe, e `PATCH` | `solicitacoes.js` |
| Login | `POST /auth/login` e `GET /auth/eu` | `auth.js` |
| Gestão | `GET`, `POST`, `PUT` e `PATCH` em `/admin/produtos` | `admin.js` |

Todas começam com `/api`. Corpos, respostas e estados da conversa estão em [Integração com o back-end](INTEGRACAO_BACKEND.md).

As mensagens do chat e as solicitações levam uma chave de envio (`Idempotency-Key`). Se a pessoa tentar de novo, a mesma chave é usada e o registro não é duplicado.

## Endereço da API e publicação

O `js/config.js` escolhe a API pelo endereço em que o site foi aberto:

| Site aberto em | API usada |
|---|---|
| `localhost` ou `127.0.0.1` | `http://localhost:8000/api` |
| Qualquer outro endereço | O valor de `API_PUBLICADA` |

O front não usa variáveis de ambiente, porque um site sem build não as recebe no navegador. A API só aceita chamadas dos endereços cadastrados no `CORS_ORIGINS` do back-end.

A configuração da Vercel está no `vercel.json`: site sem build, com cabeçalhos básicos de segurança. Não ative `cleanUrls`, porque os links e o menu usam os endereços com `.html`.

## O que fica guardado no navegador

| Dado | Onde | Duração |
|---|---|---|
| Token do painel | `sessionStorage` | Até sair, vencer ou fechar a aba |
| Produtos escolhidos para comparar | `sessionStorage` | Até fechar a aba |
| Conversa e contato do Humanize | Memória da página | Até enviar ou sair da página |

## Segurança

- Nenhuma senha, chave ou token fica no repositório.
- Texto vindo da API ou do usuário entra na página com `textContent`, nunca como HTML.
- As páginas do painel exigem login, e a gestão de produtos exige perfil de administrador. O front só decide o que mostrar: **quem confere a permissão é a API**, em cada chamada. Cada página do painel confirma a pessoa e o perfil na API antes de abrir.
- O link do WhatsApp só é aceito se apontar para um endereço do próprio WhatsApp.
- Depois do login, o retorno só leva a páginas do painel deste site.
- A validação dos campos no front ajuda a pessoa a corrigir erros. A validação definitiva é da API.

## Modo de exemplo

`DADOS_DE_EXEMPLO`, em `js/config.js`, define de onde vêm **todos** os dados:

| Valor | Comportamento |
|---|---|
| `false` (padrão do repositório) | Tudo vem da API |
| `true` | Tudo vem de `assets/dados/`; o painel mostra a faixa "Dados de exemplo" e as mudanças são simuladas |

Os produtos de exemplo são os da empresa. Pessoas, telefones e conversas são fictícios.

## Convenções

- Nomes em português: arquivos em `kebab-case`, variáveis e funções em `camelCase`.
- Toda chamada à API passa por `js/api/cliente.js`.
- Elementos com dados são criados com as funções de `js/utils/dom.js`.
- Links e imagens usam caminhos relativos, nunca começando com `/`.
- As datas chegam em UTC e aparecem no horário de Brasília.
- Cores e medidas vêm das variáveis de `css/base.css`.
