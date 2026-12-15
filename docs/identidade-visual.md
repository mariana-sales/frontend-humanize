# Identidade visual

O visual parte do material da empresa: concreto, cimento e o verde da marca. O fio condutor é a frase **"Nossos rios agradecem"**, que liga as peças ao caminho da água, da obra até o rio.

Os valores abaixo são variáveis de `css/base.css`. Use a variável, não o código da cor.

## Cores

| Variável | Cor | Uso |
|---|---|---|
| `--concreto` | `#E9E6DF` | Fundo principal |
| `--papel` | `#F6F4EF` | Cabeçalho, rodapé e áreas claras |
| `--branco` | `#FFFFFF` | Cartões e fundo das fotos |
| `--cimento` | `#2B2F28` | Texto principal e faixas escuras |
| `--cimento2` | `#565B52` | Texto secundário |
| `--linha` | `#D6D1C6` | Bordas e divisórias |
| `--verde` | `#24533B` | Ação principal e links |
| `--verde-esc` | `#1B402D` | Botão com o mouse em cima e seção dos rios |
| `--verde-cl` | `#E3ECDF` | Destaques suaves e item ativo |
| `--erro` | `#A6351A` | Erros em formulários e alertas |

O verde-limão `#8DB63C` é exclusivo da logo.

### Aplicações

| Aplicação | Fundo | Texto |
|---|---|---|
| Esgoto | `#F6E3DA` | `#7A3418` |
| Água pluvial e drenagem | `#DCEAF3` | `#1F4E6B` |
| Muros e acabamento | `#E2EBDF` | `#3C5A3B` |
| Pavimentação | `#F7EBCB` | `#6B4E00` |

### Status do painel

| Status | Fundo | Texto |
|---|---|---|
| Nova | `#E3ECDF` | `#1B402D` |
| Em atendimento | `#F7EBCB` | `#6B4E00` |
| Concluída | `#EEECE6` | `#4A4F45` |
| Cancelada | `#F6E3DA` | `#7A3418` |

O status sempre traz o nome escrito. A cor é só um apoio.

## Tipografia

- **Archivo** (600 a 800): títulos e nomes de produto.
- **Inter** (400 a 700): textos, botões e formulários.

## Formas e medidas

- Largura máxima do conteúdo: 1240 px.
- Cantos: 4 px em selos, 6 px em botões e campos, 8 px em cartões. Filtros e status são arredondados.
- A textura de concreto aparece só em seções escuras.
- O destaque é feito com fundo, nunca com borda colorida de um lado só.

## Componentes

Os componentes comuns estão em `css/componentes.css`:

| Componente | Classes principais |
|---|---|
| Botões | `.botao` com `.botao-primario`, `.botao-secundario`, `.botao-claro` ou `.botao-texto` |
| Aplicação do produto | `.chip` com `.chip-<slug da aplicação>` |
| Filtros | `.filtros` e `.filtro` |
| Selos | `.selo-status`, `.selo-sob-medida`, `.selo-ia` e `.selo-categoria` |
| Cartões | `.cartao` e `.cartao-produto` |
| Formulários | `.campo`, `.campo-rotulo`, `.campo-entrada` e `.campo-erro` |
| Mensagens e estados | `.alerta`, `.aviso`, `.esqueleto` e `.estado` |

Alertas, avisos e estados são criados por `js/componentes/alerta.js`.

## Imagens

- Use fotos reais dos produtos, inteiras e em fundo branco.
- Sem foto, o espaço mostra "Foto: nome do produto". Não use a foto de outro produto.

## Movimento

- As seções entram com uma subida curta e suave.
- O carrossel da página inicial troca a cada 5 segundos, para com o mouse ou o foco e tem botão de pausa.
- Com "movimento reduzido" ativado no sistema, o conteúdo aparece pronto e o carrossel começa parado.

## Acessibilidade

Regras seguidas no projeto:

- Contraste mínimo de 4,5:1 nos textos e 3:1 nos textos grandes e na borda dos campos.
- Foco visível em todos os elementos que recebem teclado.
- Áreas de toque de pelo menos 44 px.
- Link "Pular para o conteúdo" no começo da página.
- Campos com rótulo e mensagem de erro ligada ao campo.
- Botões só com ícone têm nome para leitores de tela.
- Tabelas largas rolam dentro da própria área no celular.

## Textos

- Frases diretas e próximas, sem jargão: "Não sabe o nome técnico? Conte do seu jeito."
- Deixe claro que a IA não substitui a avaliação técnica.
- Não publique medida, norma ou prazo que a empresa não tenha confirmado. Sem o dado, o campo fica de fora.
