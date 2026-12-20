// Apre il selettore del browser (rotellina dell'ora, calendario della data) al clic sul campo, ovunque: nell'app, sul telefono e
// da computer. Da computer il campo resta scrivibile: con la rotellina aperta i numeri digitati vanno nel campo.
export function apriSelettore(el: HTMLInputElement): void {
  try {
    el.showPicker?.()
  } catch {
    // il browser non lo permette (es. fuori da un gesto dell'utente): resta il campo normale
  }
}
