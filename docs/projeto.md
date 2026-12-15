# Projeto

O Humanize é um site com catálogo, assistente com inteligência artificial e painel de atendimento para a ECOCAIXAS Pré-Moldados Ltda. Foi desenvolvido como MVP (produto mínimo viável) no SAGA SENAI de Inovação, a partir de uma demanda da empresa.

## A empresa

A ECOCAIXAS fabrica pré-moldados de concreto em Sabará (MG) desde 2008. A linha tem caixas de passagem e inspeção, caixas sifonadas e produtos diversos, como canaletas e chapéus de muro. A empresa também fabrica sob encomenda.

## A demanda

**"Comunicação do portfólio e do valor da empresa ao mercado".** A empresa quer apresentar melhor os produtos e os diferenciais a construtoras e profissionais da área.

Os desafios são organizar o catálogo por aplicação, facilitar o contato e a decisão do cliente e permitir que o site cresça com novos módulos.

## A proposta

Um site novo em que o cliente consulta e compara produtos ou descreve a necessidade com as próprias palavras. O assistente faz perguntas, organiza as respostas em um relatório e o entrega ao funcionário, que continua o atendimento pelo WhatsApp.

**Diferencial:** o cliente não precisa saber o nome técnico do produto, e o funcionário já começa a conversa com as informações organizadas, inclusive em pedidos sob medida.

## Quem usa

| Público | Necessidade |
|---|---|
| Construtoras e profissionais da área | Conhecer os produtos, escolher e falar com a empresa |
| Equipe comercial e de atendimento | Receber pedidos organizados e acompanhar cada um |
| Administrador | Manter o catálogo atualizado sem mexer no código |

## Como a solução responde à demanda

| Pedido ou restrição | Resposta |
|---|---|
| Organizar o catálogo por aplicação | Filtros por aplicação e por categoria |
| Facilitar o contato e a decisão | Comparação de produtos, assistente e continuação pelo WhatsApp |
| Crescer com novos módulos | Código separado por assunto, com front-end e back-end independentes |
| Atualizar sem conhecimento técnico | Gestão de produtos por formulário, no painel |
| Navegação simples | Poucas páginas, menu curto e nenhum cadastro para o cliente |
| Proteger os dados dos clientes | Pede só nome e telefone, explica para que servem e os mostra apenas à equipe |
| Evitar mensalidades elevadas | Site sem build nem bibliotecas pagas, e IA usada por API, sem desenvolver uma própria |

## O papel da IA

| A IA | O funcionário |
|---|---|
| Recebe o primeiro contato | Confere o relatório |
| Interpreta o que o cliente descreveu | Confirma as informações com o cliente |
| Faz perguntas para completar o pedido | Orienta sobre os produtos e negocia |
| Organiza o relatório | Decide se o pedido é sob medida |

A IA pode errar. Por isso o relatório traz o selo "Gerado por IA · conferir", e o site avisa que ela não substitui a avaliação técnica.

## Escopo

**Nesta versão:** site institucional, catálogo, detalhe e comparação de produtos, assistente, painel de solicitações, gestão de produtos, login com dois perfis e encaminhamento para o WhatsApp.

**Fora do escopo:** desenvolver uma IA própria, permitir que a IA tome decisões comerciais ou técnicas, orçamento e venda pelo site, e login de cliente.

## Benefícios esperados

São expectativas do projeto, ainda não medidas com a empresa:

- mais facilidade para o cliente conhecer e escolher produtos;
- mais um canal de contato;
- apoio ao trabalho da equipe comercial;
- maior reconhecimento da marca e dos diferenciais.

O funcionamento de cada parte está em [Funcionalidades](funcionalidades.md), e a construção, em [Arquitetura](arquitetura.md).
