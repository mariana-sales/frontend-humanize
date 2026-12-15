// Caixa de escolha (<select>) que só grava quando a pessoa confirma.
//
// No Chrome e no Edge (Windows), as setas do teclado numa caixa fechada disparam "change" a cada toque:
// ir de "Nova" a "Concluída" passaria por "Em atendimento" e gravaria as duas.
// Aqui, a escolha feita com o mouse (ou na lista aberta) grava na hora; a feita com as setas
// espera o Enter ou a saída da caixa.

const TECLAS_DE_NAVEGAR = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'];

/**
 * @param {HTMLSelectElement} caixa
 * @param {(valor: string) => void} aoConfirmar  chamado com o valor escolhido, só quando ele mudou
 * @param {() => string} valorAtual              valor já gravado (para não gravar de novo o mesmo)
 */
export function confirmarEscolha(caixa, aoConfirmar, valorAtual) {
  let pelasSetas = false; // a última mudança veio das setas, com a caixa fechada
  let pendente = false;   // há uma escolha esperando o Enter ou a saída da caixa

  function confirmar() {
    pendente = false;
    if (caixa.value !== valorAtual()) aoConfirmar(caixa.value);
  }

  caixa.addEventListener('keydown', (evento) => {
    if (TECLAS_DE_NAVEGAR.includes(evento.key) && !evento.altKey) {
      pelasSetas = true;
      return;
    }
    if (evento.key === 'Enter' && pendente) {
      evento.preventDefault();
      confirmar();
    }
  });

  caixa.addEventListener('change', () => {
    if (pelasSetas) {
      pelasSetas = false;
      pendente = true;
      return;
    }
    confirmar();
  });

  caixa.addEventListener('blur', () => {
    pelasSetas = false;
    if (pendente) confirmar();
  });
}
