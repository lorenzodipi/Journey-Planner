// Fogli dei documenti (#52): «Nuovo documento» (file, nome, categoria, costo, chi lo vede) e dettaglio
// (anteprima, apri, offline, chi lo vede, cambio di visibilità solo per chi l'ha caricato, elimina).
import { describeError } from '../../lib/db'
import { useEffect, useRef, useState } from 'react'
import { Campo, Chip, Interruttore, Pulsante, PulsanteIcona, Segmenti } from '../../faraway/base'
import { Foglio, useConferma } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { checkFile, imageUrl, nomeDalPercorso, openBookingFile } from '../../lib/bookingFiles'
import { allarga, anteprimaImmagine, controllaVisibilita, dimensione, puoCambiare, VIS_LABEL } from '../../lib/documenti'
import { usePremium } from '../../lib/premium'
import { ModalePremium } from '../../faraway/ModalePremium'
import { useAuth } from '../../lib/auth'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import { useMe } from '../../state/me'
import { parseAmount, rateFor, tripCurrencies } from '../../lib/money'
import { catKey } from '../../lib/ricevuta'
import { tripToday } from '../../lib/today'
import type { ExpenseInput } from '../../lib/moneyData'
import { perChiIniziale, sceglibili } from '../../lib/presenti'
import { beneficiari } from '../../lib/spese'
import type { DocKind, Documento, Expense, Trip, Visibilita } from '../../types'
import { CampoCategoria, iconaDaSalvare, sceltaCategoria, type SceltaCategoria } from '../../faraway/CampoCategoria'
import { categoriaDocumento, CATEGORIE_DOCUMENTO } from '../../lib/filtriDocumenti'
import { LOCALE, t as tt } from '../../i18n'

/** Costo (facoltativo) di un documento: diventa una spesa collegata, nella categoria del documento. */
export interface CostoDoc {
  importo: string
  valuta: string
  paidBy: string
}

export const costoVuoto = (trip: Trip, me?: string): CostoDoc => ({
  importo: '',
  valuta: trip.baseCurrency,
  paidBy: me ?? trip.travelers[0]?.id ?? '',
})

export const costoDi = (e: Expense, base: string): CostoDoc => ({
  importo: String(e.amount).replace('.', ','),
  valuta: e.currency ?? base,
  paidBy: e.paidBy ?? '',
})

export const spesaDelDocumento = (trip: Trip, docId: string) => trip.expenses.find((e) => e.source?.kind === 'document' && e.source.id === docId)

/** Spesa pronta da salvare, oppure il messaggio che dice cosa manca. `null` = nessun costo scritto. */
export function spesaDaCosto(trip: Trip, c: CostoDoc, nome: string, docId: string, categoria: { label: string; icon?: string }, esistente?: Expense): { input: ExpenseInput } | { errore: string } | null {
  if (!c.importo.trim()) return null
  const amount = parseAmount(c.importo)
  if (amount === null || !(amount > 0)) return { errore: tt('L\'importo non è chiaro: scrivi per esempio 45,90.') }
  if (!c.paidBy) return { errore: tt('Manca chi ha pagato. Scegli una persona.') }
  const rate = c.valuta === trip.baseCurrency ? 1 : rateFor(trip, c.valuta)
  if (!rate)
    return {
      errore: tt('Manca il cambio di {valuta}: impostalo in Altro › Cambio valuta.', { valuta: c.valuta }),
    }
  // una spesa già scritta tiene le sue persone; una nuova è di chi è ancora nel viaggio
  const chi = perChiIniziale(trip.travelers, esistente && beneficiari(esistente, trip.travelers), !!esistente)
  return {
    input: {
      ...(esistente ? {} : { id: crypto.randomUUID() }),
      label: nome,
      category: categoria.label,
      ...(categoria.icon ? { categoryIcon: categoria.icon } : {}),
      amount,
      currency: c.valuta,
      fxRate: c.valuta !== trip.baseCurrency ? rate : null,
      paidBy: c.paidBy,
      splitMode: 'equal',
      shares: chi.map((travelerId) => ({ travelerId, weight: 1 })),
      spentDate: esistente ? esistente.spentAt.slice(0, 10) : tripToday(trip),
      notes: '',
      travelerIds: chi,
      source: { kind: 'document', id: docId },
    },
  }
}

export function CostoDocumento({ trip, value, onChange }: { trip: Trip; value: CostoDoc; onChange: (c: CostoDoc) => void }) {
  const set = (p: Partial<CostoDoc>) => onChange({ ...value, ...p })
  return (
    <div className="fa-fld" role="group" aria-label={tt('Costo del documento')} style={{ gap: 16 }}>
      <Campo label={tt('Costo (facoltativo)')} value={value.importo} onChange={(v) => set({ importo: v })} importo placeholder={tt('es. 45,90')} hint={tt('Se lo scrivi, diventa una spesa del viaggio.')} />
      {value.importo.trim() ? (
        <>
          <div className="fa-fld" role="group" aria-label={tt('Valuta')}>
            {tt('Valuta')}
            <div className="fa-chips">
              {tripCurrencies(trip, value.valuta).map((c) => (
                <Chip key={c} on={value.valuta === c} onPress={() => set({ valuta: c })}>
                  {c}
                </Chip>
              ))}
            </div>
          </div>
          <div className="fa-fld" role="group" aria-label={tt('Pagato da')}>
            {tt('Pagato da')}
            <div className="fa-chips wrap">
              {trip.travelers.map((p) => (
                <Chip key={p.id} on={value.paidBy === p.id} onPress={() => set({ paidBy: p.id })}>
                  {first(trip, p.id)}
                </Chip>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}

/** Categoria da salvare; `null` = nessuna. */
const daSalvare = (trip: Trip, s: SceltaCategoria) => {
  const icon = iconaDaSalvare(trip, s)
  return s.label.trim() ? { label: s.label.trim(), ...(icon ? { icon } : {}) } : null
}
const mancaCategoria = (s: SceltaCategoria) => (s.nuova ? tt('Scrivi il nome della nuova categoria, o scegline un’altra.') : tt('Scegli una categoria: se nessuna va bene, usa «Altro».'))
/** Porta il messaggio sotto gli occhi: i riquadri possono essere fuori dalla parte visibile del foglio. */
const mostraErrore = () =>
  requestAnimationFrame(() => {
    const campo = document.querySelector<HTMLInputElement>('dialog[open] .k-ChecklistNuova input:not([type=radio])')
    campo?.focus()
    ;(campo ?? document.querySelector('dialog[open] .k-ChecklistNuova .fa-help.bad'))?.scrollIntoView({ block: 'center' })
  })
/** Obbligatoria (0084). La categoria del documento è quella della sua spesa: una sola scelta, la stessa lista di «Nuova spesa». */
const Categoria = ({ trip, value, onChange, errore }: { trip: Trip; value: SceltaCategoria; onChange: (s: SceltaCategoria) => void; errore: string }) => (
  <CampoCategoria trip={trip} value={value} onChange={onChange} suggerite={CATEGORIE_DOCUMENTO} errore={errore || undefined} />
)

const first = (trip: Trip, id: string) => trip.travelers.find((p) => p.id === id)?.name.split(/\s+/)[0] ?? '—'
const VIS: Visibilita[] = ['all', 'selected', 'private']

/** Scelta della visibilità: tre segmenti e, per «selezionati», le persone. */
export function ScegliVisibilita({ trip, vis, access, onChange }: { trip: Trip; vis: Visibilita; access: string[]; onChange: (v: Visibilita, a: string[]) => void }) {
  const errore = controllaVisibilita(vis, access)
  return (
    <div className="fa-fld">
      {tt('Chi lo può vedere')}
      <Segmenti<Visibilita>
        label={tt('Chi lo può vedere')}
        value={vis}
        onChange={(v) => onChange(v, v === 'selected' ? access : [])}
        options={VIS.map((v) => ({
          value: v,
          label: v === 'selected' ? tt('Selezionati') : VIS_LABEL[v],
        }))}
      />
      {vis === 'selected' ? (
        <div className="fa-chips wrap" role="group" aria-label={tt('Persone')}>
          {sceglibili(trip.travelers, access).map((p) => (
            <Chip key={p.id} on={access.includes(p.id)} onPress={() => onChange(vis, access.includes(p.id) ? access.filter((x) => x !== p.id) : [...access, p.id])}>
              {first(trip, p.id)}
            </Chip>
          ))}
        </div>
      ) : null}
      {vis === 'selected' && errore ? (
        <span className="fa-help bad" role="alert">
          <Sv name="err" size={16} />
          {errore}
        </span>
      ) : (
        <span className="fa-help">
          {vis === 'all' ? tt('Tutti i partecipanti del viaggio.') : vis === 'private' ? tt('Solo tu: gli altri non lo vedono né negli elenchi né nei download.') : tt('Chi lo ha caricato lo vede sempre.')}
        </span>
      )}
    </div>
  )
}

export function NuovoDocumentoSheet({ trip, link, onClose }: { trip: Trip; link?: { kind: DocKind; refId: string }; onClose: () => void }) {
  const t = useTrips()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [nome, setNome] = useState('')
  const [cat, setCat] = useState(() => sceltaCategoria())
  const [catErr, setCatErr] = useState('')
  const [vis, setVis] = useState<Visibilita>('all')
  const [access, setAccess] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const me = useMe(trip)
  const [costo, setCosto] = useState<CostoDoc>(() => costoVuoto(trip, me?.id))
  const online = navigator.onLine
  async function submit(e: { preventDefault(): void }) {
    e.preventDefault()
    if (!file) return setError(tt('Scegli un file: una foto o un PDF.'))
    const bad = checkFile(file) || controllaVisibilita(vis, access)
    if (bad) return setError(bad)
    const categoria = daSalvare(trip, cat)
    if (!categoria) return setError(''), setCatErr(mancaCategoria(cat)), void mostraErrore()
    const docId = crypto.randomUUID()
    const nomeDoc = nome.trim() || file.name.replace(/\.[^.]+$/, '')
    const spesa = spesaDaCosto(trip, costo, nomeDoc, docId, categoria)
    if (spesa && 'errore' in spesa) return setError(spesa.errore)
    setBusy(true)
    let categoryId: string | undefined
    const m = await t.createDocument(trip.id, {
      id: docId,
      file,
      name: nomeDoc,
      visibility: vis,
      access,
      category: categoria,
      onCategoria: (id) => (categoryId = id),
      ...(link ? { link } : {}),
    })
    if (m) {
      setBusy(false)
      return setError(m)
    }
    const ms = spesa && 'input' in spesa ? await t.createExpense(trip.id, { ...spesa.input, ...(categoryId ? { categoryId } : {}) }) : null
    setBusy(false)
    showToast(ms ? tt('Documento caricato, ma il costo no: {v0}', { v0: /source_kind|check/i.test(ms) ? tt('serve la migrazione 0040 del database.') : ms }) : spesa ? tt('Documento e spesa salvati') : tt('Documento caricato'))
    onClose()
  }
  return (
    <Foglio
      open
      full
      title={tt('Nuovo documento')}
      onClose={onClose}
      footer={
        <Pulsante type="submit" form="doc-form" isLoading={busy} isDisabled={!online}>
          {tt('Salva il documento')}
        </Pulsante>
      }
    >
      <form id="doc-form" className="frm" onSubmit={submit} noValidate>
        <input
          ref={input}
          type="file"
          accept="image/*,application/pdf"
          hidden
          onChange={(e) => {
            const f = e.currentTarget.files?.[0] ?? null
            setFile(f)
            setError('')
            if (f && !nome) setNome(f.name.replace(/\.[^.]+$/, ''))
          }}
        />
        <div className="fa-fld">
          {tt('File')}
          <Pulsante color="secondary" iconLeading="file" onPress={() => input.current?.click()}>
            {file ? <span className="ell">{file.name}</span> : tt('Scegli foto o PDF')}
          </Pulsante>
        </div>
        <Campo label={tt('Nome')} value={nome} onChange={setNome} placeholder={tt('es. Assicurazione di viaggio')} maxLength={120} />
        <Categoria trip={trip} value={cat} onChange={(c) => (setCat(c), setCatErr(''))} errore={catErr} />
        <CostoDocumento trip={trip} value={costo} onChange={setCosto} />
        <ScegliVisibilita trip={trip} vis={vis} access={access} onChange={(v, a) => (setVis(v), setAccess(a))} />
        {!online ? <span className="fa-help">{tt('Sei offline: carica il documento quando c’è rete.')}</span> : null}
        {error ? (
          <span className="fa-help bad" role="alert">
            <Sv name="err" size={16} />
            {error}
          </span>
        ) : null}
      </form>
    </Foglio>
  )
}

export function DocumentoDettaglio({ trip, doc, onClose }: { trip: Trip; doc: Documento; onClose: () => void }) {
  const t = useTrips()
  const { session } = useAuth()
  const uid = session?.user.id
  const mio = puoCambiare(doc, uid)
  const [ask, confirmNode] = useConferma()
  const [vis, setVis] = useState<Visibilita>(doc.visibility)
  const [access, setAccess] = useState<string[]>(doc.access)
  const premium = usePremium()
  const [premiumAperto, setPremiumAperto] = useState(false)
  const [img, setImg] = useState<string | null>(null)
  const [imgFallita, setImgFallita] = useState(false)
  const [busy, setBusy] = useState(false)
  const me = useMe(trip)
  const spesa = spesaDelDocumento(trip, doc.id)
  const [costo, setCosto] = useState<CostoDoc>(() => (spesa ? costoDi(spesa, trip.baseCurrency) : costoVuoto(trip, me?.id)))
  const costoIniziale = spesa ? costoDi(spesa, trip.baseCurrency) : costoVuoto(trip, me?.id)
  const costoCambiato = spesa ? JSON.stringify(costo) !== JSON.stringify(costoIniziale) : costo.importo.trim() !== ''
  const cambiata = vis !== doc.visibility || access.slice().sort().join() !== doc.access.slice().sort().join()
  // file: si può togliere e sostituire; senza un file (né quello di prima né uno nuovo) non si salva
  const inputFile = useRef<HTMLInputElement>(null)
  const [nome, setNome] = useState(doc.name)
  const nomeNuovo = nome.trim()
  const nomeCambiato = mio && nomeNuovo !== '' && nomeNuovo !== doc.name
  const [cat, setCat] = useState(() => sceltaCategoria(categoriaDocumento(trip, doc)))
  const [catErr, setCatErr] = useState('')
  const catNuova = daSalvare(trip, cat)
  const catCambiata = catKey(catNuova?.label ?? '') !== catKey(categoriaDocumento(trip, doc) ?? '')
  const conCosto = costo.importo.trim() !== ''
  // con un costo la categoria sta sulla spesa (e il server la riporta sul documento); senza, sul documento
  const catDoc = mio && !conCosto && catKey(catNuova?.label ?? '') !== catKey(doc.category ?? '')
  const [fileTolto, setFileTolto] = useState(false)
  const [fileNuovo, setFileNuovo] = useState<File | null>(null)
  const senzaFile = fileTolto && !fileNuovo
  const fileCambiato = !!fileNuovo
  useEffect(() => {
    if (!anteprimaImmagine(doc)) return
    let off = false
    void imageUrl(doc.path)
      .then((u) => !off && setImg(u))
      .catch(() => !off && setImgFallita(true))
    return () => {
      off = true
    }
  }, [doc])
  /** Un solo «Salva»: visibilità (solo per chi ha caricato il file) e costo, poi il foglio si chiude. */
  async function salva() {
    if (senzaFile) return showToast(tt('Il documento ha bisogno di un file: scegline uno.'))
    if (mio && nome.trim() === '') return showToast(tt('Scrivi un nome per il documento.'))
    if ((mio || conCosto) && !catNuova) return setCatErr(mancaCategoria(cat)), void mostraErrore()
    if (fileNuovo) {
      const bad = checkFile(fileNuovo)
      if (bad) return showToast(bad)
    }
    if (mio && cambiata) {
      const err = controllaVisibilita(vis, access)
      if (err) return showToast(err)
      if (allarga(doc, { visibility: vis, access })) {
        const ok = await ask({
          title: tt('Allargare la visibilità?'),
          message: tt('«{name}» lo vedranno anche {v1}. Puoi restringere di nuovo in qualsiasi momento.', { name: doc.name, v1: vis === 'all' ? tt('tutti i partecipanti') : tt('le persone aggiunte') }),
          confirm: tt('Sì, allarga'),
          cancel: tt('Lascia com’è'),
          destructive: false,
        })
        if (!ok) return
      }
    }
    const r = conCosto && catNuova ? spesaDaCosto(trip, costo, mio && nomeNuovo ? nomeNuovo : doc.name, doc.id, catNuova, spesa) : null
    if (r && 'errore' in r) return showToast(r.errore)
    setBusy(true)
    let m: string | null = null
    if (nomeCambiato || catDoc) m = await t.updateDocumentInfo(doc.id, trip.id, { ...(nomeCambiato ? { name: nomeNuovo } : {}), ...(catDoc ? { category: catNuova } : {}) })
    if (!m && mio && fileNuovo) m = await t.replaceDocumentFile(doc.id, trip.id, doc.path, fileNuovo)
    if (!m && mio && cambiata) m = await t.updateDocumentVisibility(doc.id, vis, access)
    if (!m && (costoCambiato || (catCambiata && conCosto))) {
      if (r && 'input' in r) m = spesa ? await t.updateExpense(trip.id, spesa, r.input) : await t.createExpense(trip.id, r.input)
      else if (spesa) m = await t.setExpenseDeleted(spesa.id, true)
    }
    setBusy(false)
    if (m) return showToast(/source_kind|check/i.test(m) ? tt('Serve la migrazione 0040 del database.') : m)
    showToast(tt('Documento salvato'))
    onClose()
  }
  async function elimina() {
    const ok = await ask({
      title: tt('Eliminare il documento?'),
      message: tt('«{name}» sparisce per tutti, anche dai punti a cui è collegato.', { name: doc.name }),
      confirm: tt('Elimina'),
      cancel: tt('Tienilo'),
      destructive: true,
    })
    if (!ok) return
    if (spesa) await t.setExpenseDeleted(spesa.id, true)
    const m = await t.deleteDocument(doc.id, doc.path)
    if (m) return showToast(m)
    showToast(tt('Documento eliminato'))
    onClose()
  }
  return (
    <Foglio
      open
      title={doc.name}
      onClose={onClose}
      footer={
        <Pulsante isDisabled={senzaFile || (mio && nome.trim() === '') || (!cambiata && !costoCambiato && !fileCambiato && !nomeCambiato && !catCambiata)} isLoading={busy} onPress={() => void salva()}>
          {tt('Salva')}
        </Pulsante>
      }
    >
      <div style={{ display: 'grid', gap: 'var(--gap-campi)' }}>
        {!img && !imgFallita && anteprimaImmagine(doc) ? <span className="fa-sk" role="status" aria-busy="true" aria-label={tt('Anteprima in caricamento')} style={{ height: 200, borderRadius: 12 }} /> : null}
        {img ? (
          <img
            src={img}
            alt={tt('Anteprima di {name}', { name: doc.name })}
            style={{
              width: '100%',
              maxHeight: 240,
              objectFit: 'contain',
              borderRadius: 12,
            }}
          />
        ) : null}
        <p className="fa-m" style={{ margin: 0 }}>
          {[doc.mime?.split('/')[1]?.toUpperCase(), dimensione(doc.size), tt('caricato il {v0}', { v0: new Date(doc.createdAt).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' }).replace(/\./g, '') })]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {fileTolto ? null : (
          <Pulsante iconLeading="file" onPress={() => void openBookingFile(doc.path).catch((e: Error) => showToast(describeError(e)))}>
            {tt('Apri')}
          </Pulsante>
        )}
        {mio ? <Campo label={tt('Nome')} value={nome} onChange={setNome} placeholder={tt('es. Assicurazione di viaggio')} maxLength={120} /> : null}
        {mio ? (
          <div className="fa-fld">
            {tt('File')}
            <input
              ref={inputFile}
              type="file"
              accept="image/*,application/pdf"
              hidden
              onChange={(e) => {
                const f = e.currentTarget.files?.[0] ?? null
                e.currentTarget.value = ''
                if (f) setFileNuovo(f)
              }}
            />
            {fileTolto || fileNuovo ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span className="ell" style={{ flex: 1, minWidth: 0 }}>{fileNuovo ? fileNuovo.name : tt('Nessun file')}</span>
                {fileNuovo ? <PulsanteIcona icon="trash" label={tt('Togli il file scelto')} onPress={() => setFileNuovo(null)} /> : null}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span className="ell" style={{ flex: 1, minWidth: 0 }}>{nomeDalPercorso(doc.path)}</span>
                <PulsanteIcona icon="trash" label={tt('Togli il file dal documento')} onPress={() => setFileTolto(true)} />
              </div>
            )}
            <Pulsante color="secondary" iconLeading="file" onPress={() => inputFile.current?.click()}>
              {fileTolto || fileNuovo ? tt('Scegli un altro file') : tt('Sostituisci il file')}
            </Pulsante>
            {senzaFile ? (
              <span className="fa-help bad" role="alert">
                {tt('Il documento ha bisogno di un file: scegline uno per poter salvare.')}
              </span>
            ) : fileNuovo ? (
              <span className="fa-help">{tt('Il file di prima viene tolto quando salvi.')}</span>
            ) : null}
          </div>
        ) : null}
        {/* col premium ogni documento è già sul telefono, senza spunta; senza premium il tasto spiega perché no */}
        {premium ? (
          <span className="fa-help">{tt('Disponibile anche senza rete: il file è già salvato sul telefono.')}</span>
        ) : (
          <Interruttore label={tt('Disponibile offline')} hint={tt('Solo con il premium.')} isSelected={false} onChange={() => setPremiumAperto(true)} />
        )}
        {mio || conCosto ? <Categoria trip={trip} value={cat} onChange={(c) => (setCat(c), setCatErr(''))} errore={catErr} /> : null}
        <CostoDocumento trip={trip} value={costo} onChange={setCosto} />
        {mio ? (
          <>
            <ScegliVisibilita trip={trip} vis={vis} access={access} onChange={(v, a) => (setVis(v), setAccess(a))} />
            <Pulsante color="tertiary-destructive" iconLeading="trash" onPress={() => void elimina()}>
              {tt('Elimina il documento')}
            </Pulsante>
          </>
        ) : (
          <span className="fa-help">{tt('Solo chi l’ha caricato può cambiarne la visibilità.')}</span>
        )}
      </div>
      {confirmNode}
      <ModalePremium open={premiumAperto} onClose={() => setPremiumAperto(false)} titolo={tt('Serve il premium')}>
        {tt('I documenti sul telefono, da aprire anche senza rete, sono solo per chi ha il premium.')}
      </ModalePremium>
    </Foglio>
  )
}
