// Errore di un invio (accesso, iscrizione, password): un modale al centro con il messaggio e «Va bene», non un riquadro
// rosso in cima alla pagina che resta fuori vista. Gli errori dei singoli campi restano sotto il campo (useVaiAllErrore).
import type { ReactNode } from 'react'
import { Pulsante } from './base'
import { Modale } from './Modale'
import { t } from '../i18n'

export function ModaleErrore({ errore, titolo, onClose }: { errore: ReactNode | null; titolo?: string; onClose: () => void }) {
  return (
    <Modale open={errore !== null} alert title={titolo ?? t('Qualcosa non è andato')} icon={{ name: 'err', tone: 'danger' }} onClose={onClose} actions={<Pulsante className="err" onPress={onClose}>{t('Va bene')}</Pulsante>}>
      {errore}
    </Modale>
  )
}
