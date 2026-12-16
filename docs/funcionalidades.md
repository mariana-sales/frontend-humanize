# Funcionalidades

## Perfis

| Perfil | O que pode fazer |
|---|---|
| Visitante | Ver o catálogo, comparar produtos e conversar com o Humanize, sem login |
| Funcionário | Ver solicitações, assumir o atendimento, mudar o status, marcar como sob medida e abrir o WhatsApp do cliente |
| Administrador | Tudo o que o funcionário faz, mais a gestão de produtos |

## Do pedido ao atendimento

```mermaid
flowchart TD
    A[Cliente abre o Humanize] --> P{Aceita o aviso de privacidade?}
    P -->|Não| Q[Vê os contatos da empresa]
    P -->|Sim| B[Informa nome e telefone]
    B --> C[Conta o que a obra precisa]
    C --> D[Confere a análise]
    D -->|Continuar conversando| C
    D --> E[Envia para a equipe]
    C -->|IA indisponível ou conversa vencida| E
    E --> F[Solicitação aparece no painel]
    F --> G[Funcionário confere e continua pelo WhatsApp]
```

## Site

### Início

Apresenta a empresa, as categorias de produtos, o pedido sob encomenda e as formas de contato. Os textos e a seleção de produtos são fixos na página. O nome e a foto dos produtos acompanham o catálogo, e um produto ocultado no painel deixa de aparecer.

### Catálogo

- **Categorias:** caixas de passagem e inspeção, caixas sifonadas gordura/sabão e produtos diversos.
- **Aplicações:** esgoto, água pluvial e drenagem, muros e acabamento, e pavimentação.
- A busca ignora acentos e funciona junto com os filtros.
- Os filtros ficam na URL, então a página filtrada pode ser compartilhada.

### Detalhe do produto

Mostra fotos, descrição, aplicações, medidas, tamanhos e opções, conforme os dados de cada produto. "Ver medidas" abre a imagem com as cotas.

### Comparação

- De 2 a 3 produtos, sempre **da mesma categoria**.
- Produtos diversos não entram na comparação.
- As linhas com diferença ficam destacadas, e uma informação ausente aparece como "—".

### Assistente Humanize

1. **Conversa:** o assistente apresenta o aviso de privacidade. Com o aceite, pede nome e telefone no próprio chat e o cliente descreve o que precisa. O contato é pedido depois do aceite ou no envio, conforme a configuração do back-end. É possível corrigir os dados durante a conversa.
2. **Análise:** mostra o que foi entendido, o que precisa de confirmação e, quando houver correspondência no catálogo, os produtos sugeridos.
3. **Enviado:** confirma que a solicitação chegou à equipe e mostra o número dela.

Regras:

- Sem o aceite, nenhum dado é pedido nem enviado.
- Cada conversa tem até **8 mensagens** do cliente. Nome e telefone não entram na conta.
- O cliente pode encerrar antes, assim que houver um resumo.
- Se a IA falhar, o limite for atingido sem resumo ou a conversa vencer, o cliente ainda pode enviar o contato para a equipe. Com a conversa vencida, também pode começar outra.
- O histórico da conversa não fica guardado depois do envio. A equipe recebe o contato e o resumo.
- A IA não marca um pedido como sob medida. Essa decisão é do funcionário.

### Sobre

Apresenta a empresa, os valores, as etapas de um pedido sob encomenda e o contato com mapa.

## Painel da equipe

### Login

Entrada com e-mail e senha. Quando a sessão vence, o painel volta ao login e, depois de entrar, retorna à página em que a pessoa estava.

### Solicitações

- Filtros por status, com contagem, e por "Só sob medida".
- Ordem por data e 10 solicitações por página.
- O status pode ser alterado na própria lista.
- O telefone do cliente **não aparece na lista**, só ao abrir a solicitação.
- A lista é atualizada pelo botão "Atualizar lista".

| Status | Significado |
|---|---|
| Nova | Recebida; a equipe ainda não mudou o status |
| Em atendimento | Um funcionário está cuidando do pedido |
| Concluída | Atendimento encerrado |
| Cancelada | Pedido que não seguiu |

Abrir uma solicitação não muda o status. Quem muda é o funcionário.

### Detalhe da solicitação

- **Relatório do Humanize**, com o selo "Gerado por IA · conferir" quando vier da IA: resumo, necessidade, aplicação, medidas, local, circulação, informações pendentes e produtos de interesse.
- **Contato**, com botão para abrir a conversa no WhatsApp.
- **Atendimento**, com o status, o responsável e a marcação de sob medida. Cada pessoa assume ou deixa o atendimento para si.

Quando não há relatório da IA, aparece o texto que chegou com a solicitação.

### Gestão de produtos

O administrador cadastra, edita, oculta e reativa produtos. Um produto oculto sai do site, mas continua no painel. As imagens são informadas por link `https://` ou por um caminho do site; não há envio de arquivo.

## Fora desta versão

- Login de cliente e histórico de pedidos para o cliente.
- Mensagem de WhatsApp já preenchida com o resumo, enviada pelo cliente.
- Envio de arquivos de imagem na gestão de produtos.
- Atualização automática da lista de solicitações.
