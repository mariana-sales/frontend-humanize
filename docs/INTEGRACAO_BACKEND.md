# Integração com o back-end

Como o front conversa com a API do `backend-humanize`. O contrato completo está em `docs/CONTRATO_API.md`, no repositório do back-end. Aqui fica o que o front usa e como usa.

Conferido em 15/12/2026 com o OpenAPI publicado.

## Endereço da API

O `js/config.js` escolhe a API pelo endereço em que o site foi aberto.

| Ambiente | Site | API |
|---|---|---|
| Local | `http://localhost:5500` ou `http://127.0.0.1:5500` | `http://localhost:8000/api` |
| Produção | `https://humanize-ecocaixas.vercel.app` | `https://backend-humanize.vercel.app/api` |

- O endereço do site precisa estar no `CORS_ORIGINS` do back-end.
- `DADOS_DE_EXEMPLO` fica em `false`. Com `true`, nada vai à API.
- O front não usa variáveis de ambiente e não guarda chaves.

Para rodar localmente, siga o [README](../README.md#como-rodar).

## Cabeçalhos

| Cabeçalho | Quando vai |
|---|---|
| `Content-Type: application/json` | Chamadas com corpo |
| `Authorization: Bearer <token>` | Rotas do painel |
| `X-Session-Token` | Rotas de uma sessão do chat |
| `Idempotency-Key` | Envio de mensagem e criação de solicitação |

Tokens nunca vão na URL nem aparecem no console.

## Rotas usadas

Todos os caminhos começam com `/api`.

| Método e rota | Acesso | Corpo | Resposta usada | Arquivo |
|---|---|---|---|---|
| `GET /catalogo/categorias` | Público | – | Lista com `id`, `slug`, `nome`, `descricao`, `selo`, `ordem` | `catalogo.js`, `admin.js` |
| `GET /catalogo/aplicacoes` | Público | – | Lista com `id`, `slug`, `nome` | `catalogo.js`, `admin.js` |
| `GET /catalogo/produtos` | Público | – | Lista de produtos visíveis | `catalogo.js` |
| `POST /chat/sessoes` | Público | – | `sessao_id`, `sessao_token` e [estado](#estado-da-conversa) | `chat.js` |
| `POST /chat/sessoes/{id}/consentimento` | Sessão | `consentimento` (`true` ou `false`) | Estado | `chat.js` |
| `POST /chat/sessoes/{id}/contato` | Sessão | `nome_cliente`, `telefone` | Estado | `chat.js` |
| `PUT /chat/sessoes/{id}/contato` | Sessão | `nome_cliente`, `telefone` | Estado | `chat.js` |
| `POST /chat/sessoes/{id}/mensagens` | Sessão | `mensagem` (até 2.000 caracteres) | Estado, `resposta`, `triagem` | `chat.js` |
| `POST /chat/sessoes/{id}/encaminhar` | Sessão | – | Estado | `chat.js` |
| `POST /solicitacoes` | Público | Ver [Envio da solicitação](#envio-da-solicitação) | `id` | `solicitacoes.js` |
| `POST /auth/login` | Público | `email`, `senha` | `access_token` | `auth.js` |
| `GET /auth/eu` | Login | – | `id`, `nome`, `email`, `perfil` | `auth.js` |
| `GET /solicitacoes` | Login | – | Lista, sem telefone | `solicitacoes.js` |
| `GET /solicitacoes/contagem` | Login | – | `total`, `novas`, `em_atendimento`, `concluidas`, `canceladas` | `solicitacoes.js` |
| `GET /solicitacoes/{id}` | Login | – | `contato`, `atendimento`, `relatorio` (pode ser `null`) | `solicitacoes.js` |
| `PATCH /solicitacoes/{id}` | Login | `status`, `sob_medida` ou `responsavel_id` | Detalhe atualizado | `solicitacoes.js` |
| `GET /admin/produtos` | Administrador | – | Todos os produtos, com os ocultos | `admin.js` |
| `POST /admin/produtos` | Administrador | Produto completo | `id` | `admin.js` |
| `PUT /admin/produtos/{id}` | Administrador | Produto completo | `id` | `admin.js` |
| `PATCH /admin/produtos/{id}` | Administrador | `ativo` | – | `admin.js` |

O site usa a lista completa de produtos para montar o detalhe, os filtros e a comparação. Por isso não chama `/catalogo/produtos/{slug}` nem `/catalogo/comparar`.

## Conversa com o Humanize

A sessão é criada ao abrir a página do Humanize, porque a pergunta do aviso de privacidade vem na resposta. Cada abertura conta no limite de sessões por hora do back-end.

### Estado da conversa

Toda resposta do chat traz:

```json
{ "etapa": "conversa", "conversa_finalizada": false, "mensagens_restantes": 7 }
```

A tela segue esses valores. O contador de mensagens é o do back-end, não uma conta do navegador.

```mermaid
stateDiagram-v2
    [*] --> aviso_privacidade: sessão criada
    aviso_privacidade --> coleta_dados: aceite, contato antes da IA
    aviso_privacidade --> conversa: aceite, contato depois da IA
    aviso_privacidade --> expirado: recusa
    expirado --> [*]
    coleta_dados --> conversa: nome e telefone
    conversa --> conversa: mensagem
    conversa --> analise: limite ou fim da coleta
    conversa --> contato: encaminhar
    analise --> contato: encaminhar
    contato --> [*]: solicitação criada
```

O back-end define o momento do contato em `CHAT_CONTACT_STAGE`. O front reconhece os dois modos pela etapa recebida:

| Modo | Quando o nome e o telefone são pedidos |
|---|---|
| `before_ai` (padrão) | Depois do aceite, antes da conversa |
| `after_ai` | Ao enviar para a equipe |

### Contato

- Nome e telefone vão só para a rota de contato, nunca como mensagem para a IA.
- A correção usa `PUT` na mesma sessão.
- Se a resposta do `POST` se perder, o front repete o envio com `PUT`.

### Triagem

O front lê `resumo`, `necessidade`, `aplicacao`, `produto_slugs`, `medidas_informadas`, `local`, `circulacao` e `informacoes_pendentes`.

- Só aparecem produtos que existem no catálogo, sem repetição.
- Sem `produto_slugs`, vale `produto_slug` ou `produto_interesse`.
- `sob_medida` da triagem não aparece para o cliente. Quem decide é o funcionário.

### Consentimento

A sessão começa em `aviso_privacidade`. O campo de mensagem fica bloqueado até a pessoa responder.

| Resposta | O que acontece |
|---|---|
| Aceito | Registra `true`. Só depois da resposta da API o nome e o telefone são pedidos |
| Não aceito | Registra `false`, esquece a sessão, não pede dados e mostra os contatos da empresa |

- O consentimento nunca é registrado sem o clique.
- O aviso tem um texto fixo na página e a pergunta que vem no campo `mensagem` da API.
- Se a sessão venceu ou a resposta do aceite se perdeu, o front abre outra sessão e registra nela o aceite já dado.
- Se o chat estiver fora do ar, quem aceitou ainda pode enviar o contato direto para a equipe.

## Envio da solicitação

Com uma conversa válida, o relatório é montado pelo back-end a partir da sessão:

```json
{ "sessao_id": "…", "sessao_token": "…", "consentimento_dados": true }
```

Se o chat não estiver disponível ou a conversa tiver vencido, o contato segue direto:

```json
{ "nome_cliente": "…", "telefone": "31988880000", "mensagem_inicial": "…", "consentimento_dados": true }
```

`consentimento_dados` só vai como `true` para quem apertou "Aceito".

A tela só mostra "Enviado" depois da resposta da API, com o número da solicitação.

## Repetição sem duplicar

`Idempotency-Key` é um UUID novo para cada mensagem e para cada solicitação. Se a resposta se perder, a nova tentativa usa **a mesma chave e o mesmo corpo**, e o back-end devolve o resultado já gravado.

## Login e perfis

- O token fica no `sessionStorage` e some ao fechar a aba.
- Cada página do painel confirma a pessoa e o perfil em `GET /auth/eu`.
- Token vencido, adulterado ou de conta desativada: `401`, e o painel volta ao login.
- O `401` do chat significa conversa vencida e não mexe no login do painel.

| Perfil | Solicitações | Gestão de produtos |
|---|---|---|
| `funcionario` | Sim | Não: volta para a lista |
| `admin` | Sim | Sim |

O front só decide o que mostrar. Quem autoriza é a API.

## Edição de produtos

O `PUT` troca o produto inteiro. Para não perder dados, o front:

- converte categoria e aplicações em `categoria_id` e `aplicacao_ids`;
- devolve como recebeu todo campo que a pessoa não mudou, inclusive os que o formulário não mostra;
- bloqueia o salvamento, com aviso, se não achar o número de uma categoria ou aplicação.

## Erros

A API responde `{ "erro": { "codigo", "mensagem", "campos" } }`. O `js/api/cliente.js` transforma qualquer falha em `ErroApi`.

| Situação | O que a pessoa vê |
|---|---|
| Sem conexão ou tempo esgotado | Aviso e nova tentativa, sem perder o que foi digitado |
| `401` no painel | Volta ao login |
| `401` no chat (`SESSAO_INVALIDA`) | Enviar o contato ou começar nova conversa |
| `409 ETAPA_INVALIDA` | O front ajusta a etapa ou oferece o envio do contato |
| `409 CHAT_OCUPADO` | Aguardar a resposta anterior |
| `422` | Conferir os dados |
| `429` | Limite atingido; no chat, opção de enviar o contato |
| `503` da IA | A mensagem volta ao campo, com opção de enviar o contato |
| `5xx` no aceite ou no contato | A tela não avança; a pessoa tenta de novo ou envia o contato direto |
| Outros `5xx` | Mensagem própria, sem o texto interno do servidor |

Com o site aberto no computador, cada falha aparece no console com método, rota, status, código e etapa. Nome, telefone, mensagens e tokens nunca são registrados.

Tempo limite: 30 segundos. Na mensagem do chat, 50 segundos.

## Dependências externas

| Dependência | Efeito se falhar |
|---|---|
| Back-end e PostgreSQL | Sem catálogo, conversa ou painel; as telas mostram erro e "Tentar de novo" |
| Serviço de IA (pelo back-end) | O cliente ainda pode enviar o contato |
| `CORS_ORIGINS` do back-end | O navegador bloqueia as chamadas de um endereço não cadastrado |
| Google Fonts | A página pode demorar a aparecer enquanto o navegador espera as fontes |
| WhatsApp | O link vem pronto da API; sem ele, o botão fica desativado |
