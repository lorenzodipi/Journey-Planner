// Impostazioni: cinque sezioni di voci che si allungano sul posto, una alla volta (VoceImpostazioni.tsx). In fondo la versione.
import { faBell, faCircleHalfStroke, faClock, faFileExport, faHourglassHalf, faLanguage, faMap, faMobileScreenButton, faPalette, faScaleBalanced, faUserPen, faUserShield } from '@fortawesome/free-solid-svg-icons'
import { NOTIFICHE_TESTI, useNotifichePrefs } from '../../lib/prefs'
import { useFormati } from '../../lib/formati'
import { useThemePref, type ThemePref } from '../../lib/theme'
import { Chip, Interruttore, Segmenti } from '../../faraway/base'
import { MARGINI_RAPIDI } from '../../lib/fattibilita'
import { useTrip, useTrips } from '../../state/trip'
import { Sv } from '../../faraway/icons'
import { Riga } from '../../faraway/Righe'
import { Affianca, BarraIndietro, Schermata } from '../../faraway/shell'
import { attivaNotifica, statoPermesso } from '../../lib/notificheDevice'
import { useConferma } from '../../faraway/Foglio'
import { showToast } from '../../state/toast'
import { DiscoGlifo } from '../../faraway/DiscoSprite'
import { missingPosition } from '../../state/positionJob'
import { CopieEFile, DatiSulTelefono, GoogleMapsLuoghi, useAggiornati } from './DatiTelefono'
import { IconaScelta, SceltaIconaApp, useIconaApp } from './IconaApp'
import { useVoci, VoceApribile } from './VoceImpostazioni'
import { useLocation } from 'wouter'
import { soloLettura } from '../../lib/ruolo'
import { cambiaLingua, LINGUA, LINGUE, LOCALE, risolviLingua, type SceltaLingua, sceltaLingua, t } from '../../i18n'

const TEMI: { value: ThemePref; label: string }[] = [
  { value: 'light', label: t('Chiaro') },
  { value: 'system', label: t('Automatico') },
  { value: 'dark', label: t('Scuro') },
]

type Voce = 'aspetto' | 'icona' | 'lingua' | 'unita' | 'notifiche' | 'margine' | 'maps' | 'dati' | 'file'

export function ImpostazioniPage() {
  const trip = useTrip()
  const trips = useTrips()
  const margine = trip.defaultMarginMin ?? 0
  async function setMargine(min: number) {
    const m = await trips.setDayPlan(trip.id, trip.days[0]?.id ?? '', { tripMarginMin: min })
    showToast(m ?? (min === 0 ? t('Margine tolto') : t('Margine tra tappe: {min} min', { min })))
  }
  const [tema, setTema] = useThemePref()
  const [fmt, setFmt] = useFormati()
  const [notif, setNotif] = useNotifichePrefs()
  const build = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : ''
  const scelta = sceltaLingua()
  // «Come il telefono» dice anche quale lingua ne viene fuori
  const delTelefono = LINGUE.find((l) => l.code === risolviLingua('auto', navigator.languages?.length ? navigator.languages : [navigator.language]).lingua)?.nome ?? ''
  const [, navigate] = useLocation()
  const icona = useIconaApp()
  const [ask, confirmNode] = useConferma()
  const { aperta, tocca } = useVoci<Voce>()
  const voce = (id: Voce) => ({ aperta: aperta === id, onTocca: (riga: HTMLElement) => tocca(id, riga) })
  const aggiornati = useAggiornati()
  const legge = soloLettura(trip)
  const avvisi = NOTIFICHE_TESTI.filter((n) => !legge || (n.tipo !== 'checklist' && n.tipo !== 'budget'))
  const attive = avvisi.filter((n) => notif[n.tipo]).length
  const senzaPosizione = missingPosition(trip.places).length
  const lingue: { value: SceltaLingua; label: string }[] = [{ value: 'auto', label: t('Come il telefono ({lingua})', { lingua: delTelefono }) }, ...LINGUE.map((l) => ({ value: l.code, label: l.nome }))]

  async function cambia(tipo: (typeof NOTIFICHE_TESTI)[number]['tipo'], on: boolean) {
    if (!on) return setNotif(tipo, false)
    // il permesso si chiede solo la prima volta, dopo aver spiegato perché
    if ((await statoPermesso()) === 'prompt') {
      const ok = await ask({ title: t('Vuoi ricevere gli avvisi?'), message: t('Per mandarti gli avvisi che attivi, il telefono ti chiede il permesso di mostrare le notifiche. Gli avvisi restano su questo telefono.'), confirm: t('Continua'), cancel: t('Non ora'), destructive: false })
      if (!ok) return
    }
    const r = await attivaNotifica()
    if (r.ok) setNotif(tipo, true)
    else showToast(r.motivo)
  }

  return (
    <Schermata bar={<BarraIndietro title={t('Impostazioni')} back="/altro" />} overlay={confirmNode} gap={24}>
      {/* sul pieghevole e sul computer: aspetto e preferenze a sinistra, viaggio, dati e termini a destra */}
      <Affianca className="fa-voci" pesi={legge ? [icona.disponibile ? 3 : 2, 3, 2, 2] : [icona.disponibile ? 3 : 2, 3, 3, 2, 2]}>
        <section className="fa-gruppo">
          <h2 className="fa-h3">{t('Aspetto e lingua')}</h2>
          <div className="fa-list">
            <VoceApribile icona={faCircleHalfStroke} colore="glicine" titolo={t('Aspetto')} valore={TEMI.find((x) => x.value === tema)?.label} {...voce('aspetto')}>
              <Segmenti label={t('Aspetto dell\'app')} value={tema} options={TEMI} onChange={setTema} />
              <p className="fa-m">{t('Con Automatico segue il tema del telefono.')}</p>
            </VoceApribile>
            {icona.disponibile ? (
              <VoceApribile icona={faPalette} colore="rosa" titolo={t('Icona dell’app')} valore={<IconaScelta corrente={icona.corrente} />} {...voce('icona')}>
                <SceltaIconaApp corrente={icona.corrente} scegli={(id) => void icona.scegli(id)} />
              </VoceApribile>
            ) : null}
            <VoceApribile icona={faLanguage} colore="ciano" titolo={t('Lingua')} valore={LINGUE.find((l) => l.code === LINGUA)?.nome} {...voce('lingua')}>
              {/* pulsanti e non radio: con i radio le frecce della tastiera cambierebbero lingua, e l'app si riaprirebbe a ogni tasto */}
              <div className="fa-list fa-lingue" role="group" aria-label={t('Lingua dell’app')}>
                {lingue.map((l) => (
                  <button key={l.value} type="button" aria-pressed={scelta === l.value} onClick={() => (scelta === l.value ? undefined : cambiaLingua(l.value))}>
                    {l.label}
                    <Sv name="check" size={20} />
                  </button>
                ))}
              </div>
              <p className="fa-m">{t('Cambiando lingua l’app si riapre. I nomi scritti da voi, come viaggi, luoghi e categorie, restano come li avete scritti.')}</p>
            </VoceApribile>
          </div>
        </section>

        <section className="fa-gruppo">
          <h2 className="fa-h3">{t('Preferenze')}</h2>
          <div className="fa-list">
            <VoceApribile icona={faClock} colore="cobalto" titolo={t('Ora e unità')} valore={`${fmt.ore === 12 ? t('12 ore') : t('24 ore')} · ${fmt.distanza} · °${fmt.temperatura}`} {...voce('unita')}>
              <div className="fa-imp-t">
                <span className="lb">{t('Formato dell\'ora')}</span>
                <Segmenti label={t('Formato dell\'ora')} value={String(fmt.ore)} options={[{ value: '24', label: t('24 ore') }, { value: '12', label: t('12 ore (AM/PM)') }]} onChange={(v) => setFmt({ ore: v === '12' ? 12 : 24 })} />
              </div>
              <div className="fa-imp-t">
                <span className="lb">{t('Distanze')}</span>
                <Segmenti label={t('Distanze')} value={fmt.distanza} options={[{ value: 'km', label: t('Chilometri') }, { value: 'mi', label: t('Miglia') }]} onChange={(v) => setFmt({ distanza: v })} />
              </div>
              <div className="fa-imp-t">
                <span className="lb">{t('Temperatura')}</span>
                <Segmenti label={t('Temperatura')} value={fmt.temperatura} options={[{ value: 'C', label: '°C' }, { value: 'F', label: '°F' }]} onChange={(v) => setFmt({ temperatura: v })} />
              </div>
              <p className="fa-m">{t('Valgono per tutta l’app, su questo telefono.')}</p>
            </VoceApribile>
            <VoceApribile icona={faBell} colore="corallo" titolo={t('Notifiche')} valore={attive === 0 ? t('Nessuna attiva') : attive === 1 ? t('1 attiva') : t('{n} attive', { n: attive })} {...voce('notifiche')}>
              {avvisi.map((n) => (
                <Interruttore key={n.tipo} label={n.titolo} hint={n.testo} isSelected={notif[n.tipo]} onChange={(on) => void cambia(n.tipo, on)} />
              ))}
              <p className="fa-m">{t('Gli avvisi restano su questo telefono: non servono server né email.')}</p>
            </VoceApribile>
          </div>
        </section>

        {/* margine, luoghi e registro sono di chi partecipa: chi segue il viaggio non apre né Luoghi né Registro */}
        {legge ? null : (
        <section className="fa-gruppo">
          <h2 className="fa-h3">{t('Il viaggio')}</h2>
          <div className="fa-list">
            <VoceApribile icona={faHourglassHalf} colore="menta" titolo={t('Margine tra tappe')} valore={margine === 0 ? t('Nessuno') : `${margine} min`} {...voce('margine')}>
                <div className="fa-margine" role="group" aria-label={t('Margine tra tappe')}>
                  {[0, ...MARGINI_RAPIDI].map((m) => (
                    <Chip key={m} on={margine === m} onPress={() => void setMargine(m)}>{m === 0 ? t('Nessuno') : `${m} min`}</Chip>
                  ))}
                </div>
                <p className="fa-m">{t('Per tutto il viaggio: si somma agli spostamenti quando l’app controlla che gli orari reggano.')}</p>
                <p className="fa-m">{t('Per esempio, con 15 min e 20 minuti di strada, tra la fine di una tappa e l’inizio della prossima ne devono restare almeno 35; se sono meno, il giorno lo segnala.')}</p>
            </VoceApribile>
            <VoceApribile
              icona={faMap}
              colore="turchese"
              titolo="Google Maps"
              sotto={senzaPosizione === 1 ? t('1 luogo senza posizione') : senzaPosizione > 1 ? t('{n} luoghi senza posizione', { n: senzaPosizione }) : t('Importa o esporta i luoghi')}
              {...voce('maps')}
            >
              <GoogleMapsLuoghi />
            </VoceApribile>
            <Riga icon={<DiscoGlifo icona={faUserPen} colore="var(--disco-orchidea)" />} title={t('Registro modifiche')} sub={t('Chi ha cambiato cosa')} onPress={() => navigate('/altro/registro')} />
          </div>
        </section>
        )}

        <section className="fa-gruppo">
          <h2 className="fa-h3">{t('Dati e copie')}</h2>
          <div className="fa-list">
            <VoceApribile icona={faMobileScreenButton} colore="azzurro" titolo={t('Dati sul telefono')} sotto={aggiornati} {...voce('dati')}>
              <DatiSulTelefono ask={ask} />
            </VoceApribile>
            <VoceApribile icona={faFileExport} colore="prato" titolo={t('Copie e file')} sotto={t('Esporta o ripristina')} {...voce('file')}>
              <CopieEFile />
            </VoceApribile>
          </div>
        </section>

        <section className="fa-gruppo">
          <h2 className="fa-h3">{t('Privacy e termini')}</h2>
          <div className="fa-list">
            <Riga icon={<DiscoGlifo icona={faUserShield} colore="var(--disco-pervinca)" />} title={t('Informativa sulla privacy')} sub={t('Quali dati usiamo e perché')} onPress={() => navigate('/privacy')} />
            <Riga icon={<DiscoGlifo icona={faScaleBalanced} colore="var(--disco-pietra)" />} title={t('Termini d’uso')} sub={t('Le regole del servizio')} onPress={() => navigate('/termini')} />
          </div>
        </section>
      </Affianca>

      <p className="fa-c" style={{ margin: 0, textAlign: 'center', color: 'var(--ink-muted)' }}>
        {t('Faraway 1.0{v0}', { v0: build ? ` · ${new Date(Date.parse(build)).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })}` : '' })}
      </p>
    </Schermata>
  )
}
