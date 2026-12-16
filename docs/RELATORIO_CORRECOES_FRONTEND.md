# Relatório de correções do front-end

Integração com o `backend-humanize`, concluída em 15/12/2026. O contrato usado está em [Integração com o back-end](INTEGRACAO_BACKEND.md).

Nenhum arquivo do back-end, do banco ou das migrations foi alterado.

## Correções

Resultado "Aprovado" significa teste executado no navegador, com o ambiente descrito em [Como foi testado](#como-foi-testado).

| Problema | Arquivo | Correção | Rota | Teste | Resultado | Pendência |
|---|---|---|---|---|---|---|
| A tela contava as mensagens e deduzia a etapa sozinha | `js/api/chat.js`, `js/paginas/assistente.js` | Etapa, fim da conversa e mensagens restantes vêm da resposta | Rotas de `/chat/sessoes` | 8 mensagens; fim antecipado | Aprovado | – |
| Só funcionava com o contato no começo | `js/paginas/assistente.js` | Contato pedido no começo ou no envio, conforme a etapa | `/contato`, `/encaminhar` | `before_ai` e `after_ai` | Aprovado | – |
| Resposta perdida ao enviar o contato travava a conversa | `js/api/chat.js` | Repete com `PUT` na mesma sessão | `/contato` | Resposta interrompida | Aprovado | – |
| Conversa vencida não deixava recomeçar | `js/paginas/assistente.js` | Opções de enviar o contato ou começar nova conversa | `/mensagens`, `/solicitacoes` | Sessão vencida no banco | Aprovado | – |
| Com o chat fora do ar, o cliente não chegava à equipe | `js/paginas/assistente.js` | Envio direto do contato, sem sessão | `/solicitacoes` | Rotas do chat bloqueadas | Aprovado | – |
| Só um produto sugerido aparecia | `js/api/chat.js`, `js/paginas/assistente.js`, `pages/assistente.html` | Lista `produto_slugs`, sem repetidos nem inexistentes | `/mensagens` | 2 válidos, 1 repetido, 1 inexistente | Aprovado | – |
| A análise omitia parte do que foi entendido | `js/paginas/assistente.js` | Mostra resumo, necessidade, aplicação, medidas, local e circulação | `/mensagens` | Triagem completa | Aprovado | – |
| A tela final não mostrava o número da solicitação | `js/paginas/assistente.js`, `pages/assistente.html` | Mostra o `id` devolvido | `/solicitacoes` | Número comparado com o banco | Aprovado | – |
| Erros `409`, `410` e `413` com mensagem genérica | `js/api/cliente.js` | Mensagens próprias por código | Todas | Sessão vencida, `409`, `410`, `413`, `429`, `500` | Aprovado | – |
| O perfil vinha só do token guardado | `js/componentes/acesso-painel.js` (novo), `js/api/auth.js`, `js/utils/sessao.js` | Pessoa e perfil confirmados na API em cada página | `/auth/eu` | Token vencido, adulterado e conta desativada | Aprovado | – |
| O número de novas era contado pela lista | `js/api/solicitacoes.js`, scripts do painel | Usa a contagem da API | `/solicitacoes/contagem` | Número do menu conferido com o banco | Aprovado | – |
| O detalhe não lia `contato`, `atendimento` e `relatorio` | `js/api/solicitacoes.js`, `js/paginas/painel-solicitacao.js` | Lê os blocos novos e aceita relatório nulo | `GET /solicitacoes/{id}` | Com e sem relatório | Aprovado | – |
| A tela supunha que a mudança tinha sido gravada | `js/paginas/painel-solicitacao.js`, `js/paginas/painel-solicitacoes.js` | Mostra o valor devolvido; em falha, volta ao anterior | `PATCH /solicitacoes/{id}` | 4 status, sob medida e falha de rede | Aprovado | – |
| Não havia como assumir um atendimento | `pages/painel/solicitacao.html`, `js/paginas/painel-solicitacao.js` | Assumir e deixar o atendimento | `PATCH /solicitacoes/{id}` | Dois usuários | Aprovado | Nome do responsável no detalhe |
| "Gerado por IA" aparecia em qualquer relatório | `js/paginas/painel-solicitacao.js` | Segue `gerado_por_ia` | `GET /solicitacoes/{id}` | Relatório da IA e relatório que não é da IA | Aprovado | – |
| Aplicação sem número conhecido era descartada ao salvar | `js/api/admin.js`, `js/paginas/painel-produtos.js` | O salvamento para, com aviso | `PUT /admin/produtos/{id}` | Aplicação retirada da lista de opções | Aprovado | Aplicações inativas na listagem |
| Editar um produto podia mudar campos não alterados, como a foto principal vazia | `js/api/admin.js`, `js/paginas/painel-produtos.js` | Campo não mexido volta como veio | `PUT /admin/produtos/{id}` | Só o nome mudou em 4 produtos; registro inteiro comparado no banco | Aprovado | – |
| Catálogo sem produtos falava em filtro | `js/paginas/produtos.js` | Mensagem própria e acesso ao Humanize | `GET /catalogo/produtos` | Lista vazia | Aprovado | – |

## Consentimento no chat

O back-end voltou a exigir o consentimento depois das correções acima. O front criava a sessão e ia direto para o contato, e em produção o `POST /contato` respondia `500`.

| Problema | Arquivo | Correção | Teste | Resultado |
|---|---|---|---|---|
| A etapa de consentimento era pulada | `js/config.js`, `js/api/chat.js`, `js/paginas/assistente.js`, `pages/assistente.html`, `css/paginas/assistente.css` | Aviso e botões no chat; campo bloqueado até a resposta | Aceite, recusa, teclado, clique repetido | Aprovado |
| A solicitação ia sem `consentimento_dados` | `js/api/solicitacoes.js`, `js/paginas/assistente.js` | Vai `true` só para quem aceitou, com ou sem sessão | Corpo enviado e registro no banco | Aprovado |
| A mesma mensagem servia para qualquer falha no começo | `js/api/cliente.js`, `js/paginas/assistente.js` | Mensagens próprias para sessão, aceite, contato e conversa | `500` simulado em cada etapa | Aprovado |
| Faltava diagnóstico das falhas | `js/api/cliente.js` | Registro técnico no console, só no computador e sem dados pessoais | Conteúdo do registro | Aprovado |

Sequência conferida no navegador, com uma mensagem:

```
POST /api/chat/sessoes
POST /api/chat/sessoes/{id}/consentimento
POST /api/chat/sessoes/{id}/contato
POST /api/chat/sessoes/{id}/mensagens
POST /api/chat/sessoes/{id}/encaminhar
POST /api/solicitacoes
```

O `/encaminhar` aparece quando o cliente encerra antes do limite: o back-end só aceita a solicitação de uma conversa encerrada.

### Erro 500 no contato

O erro não foi reproduzido. Nas versões do back-end a que o front teve acesso, um contato enviado na etapa errada responde `409 ETAPA_INVALIDA`, não `500`. Portanto há uma falha interna a investigar no back-end, mesmo que ela deixe de aparecer com a sequência correta.

Requisição observada em produção, sem os dados:

```
POST /api/chat/sessoes/{id}/contato
X-Session-Token: (oculto)
{ "nome_cliente": "(oculto)", "telefone": "(11 dígitos)" }
Etapa da sessão: aviso_privacidade
Resposta: 500
```

Se o erro continuar, o cliente ainda pode enviar o contato direto para a equipe.

## Como foi testado

Os testes rodaram no Chrome, com telas de 1366 px e de celular.

| Ambiente | O que era real | O que era simulado |
|---|---|---|
| Local, com consentimento | Uma versão do back-end do mesmo dia com a etapa de consentimento e o mesmo formato de envio da API publicada, PostgreSQL isolado | Respostas da IA, quedas de rede e erros `500` |
| Local | Código do back-end, PostgreSQL com as migrations e o catálogo do repositório | Respostas da IA, quedas de rede e alguns erros da API; limites por hora aumentados |
| Publicado, só leitura | API e banco de produção | Nada |

Nenhum dado real de cliente foi usado e nada foi gravado em produção.

| Grupo | Verificações | Aprovadas |
|---|---|---|
| Humanize: contato, correção, limite, IA fora, sessão vencida, resposta perdida, duplicação, os dois modos de contato | 62 | 62 |
| Login, perfis, painel, gestão de produtos, catálogo, tela de 320, 390 e 768 px | 91 | 91 |
| Busca, filtros, galeria, comparação, limite `429`, teclado e modo de exemplo | 13 | 13 |
| Erros do chat (`409`, `410`, `413`, `500`), selo da IA e aplicação desconhecida | 7 | 7 |
| Catálogo publicado, computador e celular | 8 | 8 |
| **Total** | **181** | **181** |

Depois do consentimento, o chat foi testado de novo: 95 verificações, todas aprovadas. O painel e o catálogo não mudaram e não foram repetidos.

Nos primeiros testes, algumas páginas passaram de 9 segundos para abrir porque o Google Fonts não respondeu. Nas rodadas finais, as fontes externas foram bloqueadas para medir só a integração.

## Não testado

- Respostas da IA de verdade.
- Login, painel e envio de solicitação na API publicada, porque gravariam dados em produção.
- Outros navegadores além do Chrome e aparelhos físicos.
- O fluxo com consentimento na API publicada. O código que está no ar não estava disponível; a comparação foi feita pelo OpenAPI.

## Pendências que dependem do back-end

| Ponto | Efeito no front |
|---|---|
| `500` no `POST /contato` em produção | O cliente não chega à conversa com a IA; pode enviar o contato direto |
| A listagem de produtos omite as aplicações inativas, e o `PUT` troca todas as ligações | Editar o produto apaga a ligação com a aplicação inativa, sem o front ter como saber |
| O detalhe da solicitação traz só o número do responsável | O front busca o nome na lista, com uma chamada a mais |
| Não há rota para listar a equipe | Cada pessoa só assume o atendimento para si |
| `sob_medida: null` é recusado | Depois de marcar, só dá para voltar a "não", não a "sem decisão" |
