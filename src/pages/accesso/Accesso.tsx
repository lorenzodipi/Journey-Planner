// Fuori dall'account: Accedi, Crea account, Conferma la tua email, recupero della password in tre passi, Privacy e Termini.
// L'email scritta in una pagina passa alle altre (da «Accedi» a «Password dimenticata?», dall'iscrizione alla conferma).
import { useState } from 'react'
import { Route, Switch } from 'wouter'
import { Accedi } from './Accedi'
import { ConfermaEmail } from './ConfermaEmail'
import { Iscrizione } from './Iscrizione'
import { RecuperoCodice, RecuperoEmail, RecuperoNuova } from './Recupero'
import { PaginaLegale } from '../legale/PaginaLegale'

export function Accesso() {
  const [email, setEmail] = useState('')
  return (
    <Switch>
      <Route path="/iscrizione">
        <Iscrizione email={email} setEmail={setEmail} />
      </Route>
      <Route path="/iscrizione/conferma">
        <ConfermaEmail email={email} />
      </Route>
      <Route path="/recupero">
        <RecuperoEmail email={email} setEmail={setEmail} />
      </Route>
      <Route path="/recupero/codice">
        <RecuperoCodice email={email} />
      </Route>
      <Route path="/recupero/nuova">
        <RecuperoNuova />
      </Route>
      <Route path="/privacy">
        <PaginaLegale tipo="privacy" />
      </Route>
      <Route path="/termini">
        <PaginaLegale tipo="termini" />
      </Route>
      <Route>
        <Accedi email={email} setEmail={setEmail} />
      </Route>
    </Switch>
  )
}
