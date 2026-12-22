// Foglio «Nome e username» (Profilo e Amici). Il nome è quello proposto nei viaggi nuovi; lo username è unico (0080) e serve
// agli amici per trovarti: chi si è iscritto prima lo sceglie da qui.
import { useState } from 'react'
import { useAuth } from '../../lib/auth'
import { attendi } from '../../lib/attesa'
import { erroreUsername, normalizzaUsername, USERNAME_MAX, USERNAME_MIN } from '../../lib/accesso'
import { erroreAmici, pulisciUsername } from '../../lib/amici'
import { impostaUsername } from '../../lib/amiciApi'
import { ricaricaAmici } from '../../state/amici'
import { showToast } from '../../state/toast'
import { Campo, Pulsante } from '../../faraway/base'
import { Foglio } from '../../faraway/Foglio'
import { t } from '../../i18n'

/** `username`: quello di adesso, `null` se manca; assente quando non si può cambiare (demo, o non ancora letto). */
export function NomeUsername({ open, onClose, nome, username }: { open: boolean; onClose: () => void; nome: string; username?: string | null }) {
  return open ? <Dentro onClose={onClose} nomeOra={nome} usernameOra={username} /> : <Foglio open={false} title={t('Nome e username')} onClose={onClose}>{null}</Foglio>
}

function Dentro({ onClose, nomeOra, usernameOra }: { onClose: () => void; nomeOra: string; usernameOra?: string | null }) {
  const auth = useAuth()
  const [nome, setNome] = useState(nomeOra)
  const conUsername = usernameOra !== undefined
  // iscrizione con uno username già preso alla conferma (0080): si riparte da quello che aveva scritto
  const scritto = (auth.session?.user.user_metadata as { username?: string } | undefined)?.username
  const [username, setUsername] = useState(usernameOra ?? '')
  const [errNome, setErrNome] = useState<string | null>(null)
  const [errUser, setErrUser] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function salva(e: React.FormEvent) {
    e.preventDefault()
    setErrNome(null)
    setErrUser(null)
    const u = normalizzaUsername(pulisciUsername(username))
    const cambiaUser = conUsername && u !== (usernameOra ?? '')
    if (cambiaUser) {
      const m = u ? erroreUsername(u) : t('Scegli uno username.')
      if (m) return setErrUser(m)
    }
    setBusy(true)
    if (cambiaUser) {
      try {
        await attendi(() => impostaUsername(u))
        await ricaricaAmici()
      } catch (err) {
        setBusy(false)
        return setErrUser(erroreAmici(err))
      }
    }
    // il nome si scrive solo se cambia
    const m = nome.trim() !== nomeOra.trim() ? await auth.setProfileName(nome) : null
    setBusy(false)
    if (m) return setErrNome(m)
    onClose()
    showToast(t('Profilo salvato'))
  }

  return (
    <Foglio open title={conUsername ? t('Nome e username') : t('Nome del profilo')} onClose={onClose}>
      <form onSubmit={salva} noValidate style={{ display: 'grid', gap: 24 }}>
        <Campo label={t('Il tuo nome')} value={nome} onChange={setNome} maxLength={40} autoComplete="off" placeholder={t('Come vuoi essere chiamato')} error={errNome} autoFocus={!conUsername} hint={t('È il nome che trovi già scritto quando crei un viaggio. In ogni viaggio puoi cambiarlo.')} />
        {conUsername ? (
          <Campo
            label={t('Username')}
            value={username}
            onChange={(v) => (setUsername(v), setErrUser(null))}
            maxLength={USERNAME_MAX + 1}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={t('Scegli uno username')}
            error={errUser}
            hint={
              usernameOra === null && scritto
                ? t('«{username}» non è stato assegnato: era già di un’altra persona. Scegline un altro.', { username: scritto })
                : t('Da {min} a {max} caratteri: lettere, numeri, punto e trattini. Gli amici ti trovano con questo.', { min: USERNAME_MIN, max: USERNAME_MAX })
            }
          />
        ) : null}
        <Pulsante type="submit" isLoading={busy}>{t('Salva')}</Pulsante>
      </form>
    </Foglio>
  )
}
