// «Condividi il riepilogo»: l'immagine di tutto il riepilogo (intestazione, card e spille) con il testo.
// Nell'app (Android/iOS) c'è il foglio di condivisione del telefono (@capacitor/share): la Web Share API e il download
// con <a download> dentro la WebView non fanno niente. Sul web: dal telefono (tocco) il foglio di condivisione con il file;
// dal computer il file si scarica da solo (Chrome e Safari da computer rispondono «sì» a canShare e aprirebbero il foglio del sistema).
import { t as tt } from '../i18n'
import { showToast } from '../state/toast'
import { nodeToPng } from './condividiImmagine'

/** Browser col tocco come input principale (telefono, tablet): lì il foglio di condivisione è il gesto naturale. */
const conTocco = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

const annullata = (e: unknown) => /cancel|abort|annull/i.test(String((e as { message?: string })?.message ?? e)) || (e as { name?: string })?.name === 'AbortError'

/** `parti`: gli elementi da mettere nell'immagine, uno sotto l'altro (intestazione, tutte le card, le spille). */
export async function condividiRiepilogo(parti: (HTMLElement | null)[], text: string): Promise<void> {
  // se l'immagine non viene (WebView che non disegna il riquadro), si condivide almeno il testo
  const blob = await nodeToPng(parti).catch(() => null)
  try {
    if (__NATIVE__) {
      await (await import('../lib/nativeFiles')).shareImage('faraway-viaggio.png', blob, text)
      return
    }
    const file = blob ? new File([blob], 'faraway-viaggio.png', { type: 'image/png' }) : null
    if (file && conTocco() && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text })
    } else if (file) {
      const url = URL.createObjectURL(file)
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      showToast(tt('Immagine scaricata'))
    } else if (navigator.share) await navigator.share({ text })
    else showToast(tt('Non riesco a condividere il riepilogo'))
  } catch (e) {
    if (!annullata(e)) showToast(tt('Non riesco a condividere il riepilogo'))
  }
}
