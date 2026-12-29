// «Icona dell'app» (Impostazioni, solo nell'app Android/iOS): sceglie tra le icone dichiarate nei progetti nativi.
import { Radio as AriaRadio, RadioGroup as AriaRadioGroup } from 'react-aria-components'
import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { cx } from '../../faraway/cx'
import { cambiaIcona, ICONE, iconaCorrente, iconaDisponibile, type IconaId } from '../../lib/iconaApp'
import { showToast } from '../../state/toast'
import chiara from '../../assets/art/faraway-app-icon-anello-mongolfiera-light.svg'
import scura from '../../assets/art/faraway-app-icon-anello-mongolfiera-dark.svg'
import blu from '../../assets/art/faraway-app-icon-anello-mongolfiera-blu.svg'
import { t } from '../../i18n'

const IMMAGINI: Record<IconaId, string> = { chiara, scura, blu }

/** Disponibilità e scelta corrente: `disponibile` è vero solo nell'app nativa. */
export function useIconaApp() {
  const [disponibile, setDisponibile] = useState(false)
  const [corrente, setCorrente] = useState<IconaId>('chiara')
  useEffect(() => {
    let vivo = true
    void iconaDisponibile().then(async (ok) => {
      if (!ok || !vivo) return
      const c = await iconaCorrente()
      if (!vivo) return
      setCorrente(c)
      setDisponibile(true)
    })
    return () => {
      vivo = false
    }
  }, [])
  async function scegli(id: IconaId) {
    const prima = corrente
    setCorrente(id)
    try {
      await cambiaIcona(id)
    } catch {
      setCorrente(prima)
      showToast(t('Non sono riuscito a cambiare l’icona.'))
    }
  }
  return { disponibile, corrente, scegli }
}

/** Icona e nome scelti, a destra della voce. */
export function IconaScelta({ corrente }: { corrente: IconaId }) {
  return (
    <>
      <img src={IMMAGINI[corrente]} alt="" width={28} height={28} />
      {ICONE.find((i) => i.id === corrente)?.nome}
    </>
  )
}

/** Contenuto della voce «Icona dell'app». */
export function SceltaIconaApp({ corrente, scegli }: { corrente: IconaId; scegli: (id: IconaId) => void }) {
  const ios = Capacitor.getPlatform() === 'ios'
  return (
    <>
      <AriaRadioGroup className="fa-iconeapp" aria-label={t('Icona dell’app')} orientation="horizontal" value={corrente} onChange={(v) => scegli(v as IconaId)}>
        {ICONE.map((i) => (
          <AriaRadio key={i.id} value={i.id} className={({ isSelected }) => cx('fa-iconaapp', isSelected && 'on')}>
            <img src={IMMAGINI[i.id]} alt="" width={56} height={56} />
            <span>{i.nome}</span>
          </AriaRadio>
        ))}
      </AriaRadioGroup>
      <p className="fa-m">
        {ios ? t('iOS mostra un avviso di conferma quando cambi l’icona.') : t('L’app si riavvia per applicare la nuova icona. Alcuni launcher la aggiornano dopo qualche secondo.')}
      </p>
    </>
  )
}
