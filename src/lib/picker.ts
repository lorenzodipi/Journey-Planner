// Apre il selettore del browser (rotellina dell'ora, calendario della data) al clic sul campo, ovunque: nell'app, sul telefono
// e da computer. Da computer, per scrivere l'ora con la tastiera si chiude la rotellina con Esc (con la rotellina aperta i tasti
// vanno a lei, non al campo).
export function apriSelettore(el: HTMLInputElement): void {
  try {
    el.showPicker?.()
  } catch {
    // il browser non lo permette (es. fuori da un gesto dell'utente): resta il campo normale
  }
}
