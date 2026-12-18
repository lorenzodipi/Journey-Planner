// Termini d'uso e Informativa sulla privacy: pagine pubbliche, si aprono anche senza accesso.
// Sul sito: https://faraway-travel.it/privacy e /termini (link degli store e delle email); nell'app: #/privacy e #/termini.
import { Link } from 'wouter'
import { CONTATTO_PRIVACY, VERSIONE_TESTI_LEGALI } from '../../lib/legale'
import { BarraIndietro, Schermata } from '../../faraway/shell'
import { PulsanteIcona } from '../../faraway/base'
import { testiPrivacy, testiTermini, titoloPrivacy, titoloTermini, type Blocco } from './testi'
import { LINGUA, LOCALE, t } from '../../i18n'

function Corpo({ blocchi }: { blocchi: Blocco[] }) {
  // le voci di elenco di fila stanno nello stesso <ul>
  const gruppi: (Blocco | string[])[] = []
  for (const b of blocchi) {
    if ('li' in b) {
      const ultimo = gruppi[gruppi.length - 1]
      if (Array.isArray(ultimo)) ultimo.push(b.li)
      else gruppi.push([b.li])
    } else gruppi.push(b)
  }
  return (
    <>
      {gruppi.map((g, i) =>
        Array.isArray(g) ? (
          <ul key={i}>
            {g.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        ) : 'h' in g ? (
          <h2 key={i}>{g.h}</h2>
        ) : (
          <p key={i}>{(g as { p: string }).p}</p>
        ),
      )}
    </>
  )
}

/** `fuori`: aperta dall'indirizzo del sito (/privacy), fuori dalla navigazione dell'app: «Indietro» porta alla home del sito. */
export function PaginaLegale({ tipo, fuori }: { tipo: 'privacy' | 'termini'; fuori?: boolean }) {
  const privacy = tipo === 'privacy'
  const titolo = privacy ? titoloPrivacy() : titoloTermini()
  // nella barra un titolo corto (con il testo ingrandito quello intero non ci sta); quello intero è il primo titolo della pagina
  const corto = privacy ? t('Privacy') : titoloTermini()
  const data = new Date(`${VERSIONE_TESTI_LEGALI}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })
  const bar = fuori ? (
    <div className="fa-bar">
      <div className="tp back">
        <PulsanteIcona icon="back" label={t('Vai a Faraway')} onPress={() => location.assign(import.meta.env.BASE_URL)} />
        <h1 className="mid" data-adatta="" data-adatta-min="0.75">{corto}</h1>
        <span style={{ minWidth: 44 }} />
      </div>
    </div>
  ) : (
    <BarraIndietro title={corto} back="/" />
  )
  return (
    <Schermata tabs={false} rete={false} bar={bar}>
      <article className="fa-legale" lang={LINGUA}>
        <h2 className="fa-h2" style={{ margin: 0 }}>{titolo}</h2>
        <Corpo blocchi={privacy ? testiPrivacy() : testiTermini()} />
        <p className="fa-m">{t('Aggiornata il {data}.', { data })}</p>
        <p className="fa-m">
          {t('Leggi anche:')}{' '}
          {fuori ? (
            <a className="fa-lnk" style={{ padding: 0 }} href={`${import.meta.env.BASE_URL}${privacy ? 'termini' : 'privacy'}`}>
              {privacy ? titoloTermini() : titoloPrivacy()}
            </a>
          ) : (
            <Link className="fa-lnk" style={{ padding: 0 }} href={privacy ? '/termini' : '/privacy'}>
              {privacy ? titoloTermini() : titoloPrivacy()}
            </Link>
          )}
          {' · '}
          <span style={{ overflowWrap: 'anywhere' }}>{CONTATTO_PRIVACY}</span>
        </p>
      </article>
    </Schermata>
  )
}
