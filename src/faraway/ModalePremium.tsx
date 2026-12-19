// Il modale «serve il premium»: un'unica forma per tutti gli avvisi sul premium (elenco in 01-prodotto, «Modali sul premium»),
// così si rivedono insieme quando ci sarà l'acquisto.
import type { ReactNode } from 'react'
import { Pulsante } from './base'
import { Modale } from './Modale'
import { t as tt } from '../i18n'

export function ModalePremium({ open, onClose, titolo, children }: { open: boolean; onClose: () => void; titolo: string; children: ReactNode }) {
  return (
    <Modale open={open} alert title={titolo} icon={{ name: 'lock', tone: 'danger' }} onClose={onClose} actions={<Pulsante color="primary" onPress={onClose}>{tt('Ho capito')}</Pulsante>}>
      {children}
    </Modale>
  )
}
