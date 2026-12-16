# Humanize – front-end

Site e painel de atendimento da **ECOCAIXAS Pré-Moldados Ltda.**, fabricante de pré-moldados de concreto em Sabará (MG) desde 2008.

O cliente encontra e compara produtos no catálogo ou conta ao assistente **Humanize** o que a obra precisa. O assistente usa inteligência artificial para organizar o pedido em um resumo, e a equipe continua o atendimento pelo WhatsApp.

> A IA só apoia: quem confirma as informações e decide é o funcionário.

Projeto final do SAGA SENAI – Aprendizagem Industrial em Desenvolvimento de Sistemas Web.

## Funcionalidades

**Site**

- Catálogo com busca e filtros por categoria e aplicação.
- Detalhe do produto com fotos, tamanhos e imagem de medidas.
- Comparação de 2 ou 3 produtos da mesma categoria.
- Assistente Humanize, com conversa, análise e envio para a equipe.

**Painel da equipe**

- Login com dois perfis: funcionário e administrador.
- Lista de solicitações com filtros e mudança de status.
- Detalhe com o relatório do Humanize, o contato, o responsável e o acesso ao WhatsApp.
- Gestão de produtos (só administrador).

## Tecnologias

- HTML, CSS e JavaScript (módulos ES), sem framework e sem etapa de build.
- Fontes Archivo e Inter, pelo Google Fonts.
- API própria em Python (FastAPI) com PostgreSQL, no repositório `backend-humanize`.
- Configuração para publicação na Vercel.

## Como rodar

Você precisa do [VS Code](https://code.visualstudio.com/) com a extensão Live Server.

1. Clone o repositório e abra a pasta no VS Code:

   ```bash
   git clone https://github.com/mariana-sales/frontend-humanize.git
   ```

2. Inicie o back-end em `http://localhost:8000`, seguindo o README do repositório `backend-humanize`.
3. Abra o `index.html` com o Live Server em `http://localhost:5500`. Esse endereço precisa estar no `CORS_ORIGINS` do back-end.

Abrir o arquivo direto no navegador (`file://`) não funciona, porque o site usa módulos JavaScript.

### Sem o back-end

Para ver o site com dados de exemplo, troque `DADOS_DE_EXEMPLO` para `true` em [`js/config.js`](js/config.js). Não envie essa troca ao repositório: com ela, o site publicado deixaria de usar os dados reais.

## Estrutura

```
index.html       Página inicial
pages/           Demais páginas do site
pages/painel/    Páginas da equipe
css/             Estilos gerais, componentes e estilos por página
js/              Configuração, chamadas à API, componentes e scripts por página
assets/          Imagens e dados de exemplo
docs/            Documentação
```

## Documentação

| Documento | Conteúdo |
|---|---|
| [Projeto](docs/projeto.md) | A demanda da empresa, a proposta e o escopo |
| [Arquitetura](docs/arquitetura.md) | Organização do código, ligação com a API, publicação e segurança |
| [Integração com o back-end](docs/INTEGRACAO_BACKEND.md) | Rotas usadas, conversa do Humanize, login e erros |
| [Relatório de correções](docs/RELATORIO_CORRECOES_FRONTEND.md) | O que mudou na integração, testes e pendências |
| [Funcionalidades](docs/funcionalidades.md) | O que cada tela faz e as regras do sistema |
| [Identidade visual](docs/identidade-visual.md) | Cores, fontes, componentes e acessibilidade |

As rotas da API e o banco de dados estão documentados no repositório `backend-humanize`.

## Licença

Distribuído sob a licença MIT. Veja [LICENSE](LICENSE).
