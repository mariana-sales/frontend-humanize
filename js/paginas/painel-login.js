// Login do painel (pages/painel/login.html).
//   - o front confere e-mail e senha (8 a 128) antes de enviar, com erro em cada campo;
//   - senha errada: a mensagem é do front, não a do back;
//   - depois de entrar, vai para a lista de solicitações; se a sessão tinha vencido, volta para a página
//     do painel em que a pessoa estava (?voltar=);
//   - quem já tem sessão válida vai direto para a lista;
//   - ?sessao=expirada mostra o aviso de sessão terminada;
//   - ?sair=1 (botão "Sair" do menu) apaga a sessão;
//   - com DADOS_DE_EXEMPLO (config.js), aparece "Entrar com dados de exemplo".

import { DADOS_DE_EXEMPLO } from '../config.js';
import { entrar } from '../api/auth.js';
import { obterSessao, obterToken, apagarSessao, salvarToken, entrarComExemplo, paginaDepoisDoLogin } from '../utils/sessao.js';
import { criar } from '../utils/dom.js';
import { emailValido, marcarErro, limparErro } from '../utils/validar.js';
import { mostrarAlerta, limparAlerta } from '../componentes/alerta.js';

const MENSAGENS = {
  emailVazio: 'Informe o e-mail.',
  emailInvalido: 'Informe um e-mail válido.',
  senhaVazia: 'Informe a senha.',
  senhaCurta: 'A senha tem pelo menos 8 caracteres.',
  senhaLonga: 'A senha tem no máximo 128 caracteres.',
  credenciais: 'E-mail ou senha inválidos. Confira os dados e tente de novo.',
  sessaoExpirada: 'Sua sessão terminou. Entre de novo para continuar.',
  semArmazenamento: 'O navegador bloqueou o armazenamento da sessão. Permita o armazenamento do site e tente de novo.',
};

// Página para onde ir depois de entrar (lida antes de a URL ser limpa).
const DESTINO = paginaDepoisDoLogin(new URLSearchParams(window.location.search).get('voltar'));

// Veio do "Sair" do menu: apaga a sessão aqui, depois que a página do painel foi deixada.
if (new URLSearchParams(window.location.search).get('sair') === '1') {
  apagarSessao();
  window.history.replaceState(null, '', window.location.pathname);
}

// Já tem sessão válida: não precisa entrar de novo.
if (obterSessao()) {
  window.location.replace(DESTINO);
} else {
  if (obterToken()) apagarSessao(); // token vencido ou estranho
  iniciar();
}

function iniciar() {
  const formulario = document.querySelector('[data-login]');
  const alerta = document.querySelector('[data-alerta]');
  const campoEmail = document.getElementById('email');
  const campoSenha = document.getElementById('senha');
  const botaoEntrar = document.querySelector('[data-entrar]');
  if (!formulario || !alerta || !campoEmail || !campoSenha || !botaoEntrar) return;

  // Veio de uma sessão que terminou (cliente.js ou sessao.js mandaram para cá).
  const parametros = new URLSearchParams(window.location.search);
  if (parametros.get('sessao') === 'expirada') {
    mostrarAlerta(alerta, { tipo: 'info', mensagem: MENSAGENS.sessaoExpirada });
    // Tira o parâmetro da URL: recarregar a página não repete o aviso.
    window.history.replaceState(null, '', window.location.pathname);
  }

  prepararMostrarSenha(campoSenha);
  if (DADOS_DE_EXEMPLO) mostrarEntradaDeExemplo(formulario);

  // Ao corrigir um campo, o erro dele some.
  for (const campo of [campoEmail, campoSenha]) {
    campo.addEventListener('input', () => {
      if (campo.getAttribute('aria-invalid') === 'true') limparErro(campo);
    });
  }

  let enviando = false;

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (enviando) return;

    limparAlerta(alerta);
    const email = campoEmail.value.trim();
    const senha = campoSenha.value;

    const primeiroErro = conferir(campoEmail, email, campoSenha, senha);
    if (primeiroErro) {
      primeiroErro.focus();
      return;
    }

    enviando = true;
    mudarBotao(botaoEntrar, true);

    try {
      const token = await entrar(email, senha);
      salvarToken(token);
      window.location.replace(DESTINO);
      return; // a página vai mudar: o botão fica em "Entrando…"
    } catch (erro) {
      tratarErro(erro, { alerta, campoEmail, campoSenha });
    }

    enviando = false;
    mudarBotao(botaoEntrar, false);
    // O botão desativado perde o foco: devolve a ele (quem usa teclado não volta ao topo).
    if (document.activeElement === document.body || !document.activeElement) botaoEntrar.focus();
  });
}

/**
 * Confere os campos antes de enviar (regras do back: e-mail válido, senha de 8 a 128).
 * @returns {HTMLInputElement|null} o primeiro campo com erro, ou null se estiver tudo certo
 */
function conferir(campoEmail, email, campoSenha, senha) {
  let primeiro = null;

  limparErro(campoEmail);
  if (!email) {
    marcarErro(campoEmail, MENSAGENS.emailVazio);
  } else if (!emailValido(email)) {
    marcarErro(campoEmail, MENSAGENS.emailInvalido);
  }
  if (campoEmail.getAttribute('aria-invalid') === 'true') primeiro = campoEmail;

  limparErro(campoSenha);
  const erroSenha = mensagemSenha(senha);
  if (erroSenha) {
    marcarErro(campoSenha, erroSenha);
    primeiro ??= campoSenha;
  }

  return primeiro;
}

function mensagemSenha(senha) {
  if (!senha) return MENSAGENS.senhaVazia;
  if (senha.length < 8) return MENSAGENS.senhaCurta;
  if (senha.length > 128) return MENSAGENS.senhaLonga;
  return null;
}

function tratarErro(erro, { alerta, campoEmail, campoSenha }) {
  if (erro instanceof Error && erro.message === 'ARMAZENAMENTO_BLOQUEADO') {
    mostrarAlerta(alerta, { mensagem: MENSAGENS.semArmazenamento });
    return;
  }

  // Senha ou e-mail errados.
  if (erro?.status === 401) {
    mostrarAlerta(alerta, { mensagem: MENSAGENS.credenciais });
    campoSenha.focus();
    campoSenha.select();
    return;
  }

  // O back recusou o formato (422): erro no campo, com a mensagem do front.
  if (erro?.codigo === 'VALIDACAO' && erro.campos?.length) {
    let primeiro = null;
    for (const { campo } of erro.campos) {
      if (campo === 'email') {
        marcarErro(campoEmail, MENSAGENS.emailInvalido);
        primeiro ??= campoEmail;
      } else if (campo === 'senha') {
        marcarErro(campoSenha, mensagemSenha(campoSenha.value) || MENSAGENS.senhaCurta);
        primeiro ??= campoSenha;
      }
    }
    if (primeiro) {
      primeiro.focus();
      return;
    }
  }

  // Sem conexão, servidor fora etc.: mensagem padronizada do cliente da API.
  mostrarAlerta(alerta, { mensagem: erro?.mensagem || 'Não foi possível entrar. Tente de novo.' });
}

function mudarBotao(botao, ocupado) {
  botao.disabled = ocupado;
  botao.textContent = ocupado ? 'Entrando…' : 'Entrar';
  if (ocupado) botao.setAttribute('aria-busy', 'true');
  else botao.removeAttribute('aria-busy');
}

/** Botão "Mostrar" / "Ocultar" da senha. */
function prepararMostrarSenha(campoSenha) {
  const botao = document.querySelector('[data-mostrar-senha]');
  const rotulo = botao?.querySelector('[data-mostrar-rotulo]');
  if (!botao || !rotulo) return;

  botao.addEventListener('click', () => {
    const mostrar = campoSenha.type === 'password';
    campoSenha.type = mostrar ? 'text' : 'password';
    rotulo.textContent = mostrar ? 'Ocultar' : 'Mostrar';
  });

  // Ao enviar, a senha volta a ficar escondida (não fica à mostra na tela seguinte nem no histórico).
  campoSenha.form?.addEventListener('submit', () => {
    campoSenha.type = 'password';
    rotulo.textContent = 'Mostrar';
  });
}

/**
 * Modo de exemplo: botões para entrar sem o back, como administrador ou funcionário.
 * Aparece logo depois do formulário.
 */
function mostrarEntradaDeExemplo(formulario) {
  const botao = (rotulo, perfil) => {
    const elemento = criar('button', { classe: 'botao botao-secundario botao-pequeno', texto: rotulo, atributos: { type: 'button' } });
    elemento.addEventListener('click', () => {
      try {
        entrarComExemplo(perfil);
      } catch {
        return; // armazenamento bloqueado: continua no login
      }
      window.location.replace(DESTINO);
    });
    return elemento;
  };

  formulario.after(
    criar('div', { classe: 'login-exemplo' }, [
      criar('p', { classe: 'login-exemplo-titulo', texto: 'Entrar com dados de exemplo' }),
      criar('p', { classe: 'login-exemplo-texto', texto: 'Modo temporário para ver o painel sem o back. Os dados são fictícios.' }),
      criar('div', { classe: 'login-exemplo-botoes' }, [
        botao('Como administrador', 'admin'),
        botao('Como funcionário', 'funcionario'),
      ]),
    ]),
  );
}
