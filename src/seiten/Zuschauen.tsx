import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { CHAT_EMOJIS, emojiEinsetzen } from '../chat-emojis';
import { useSitzung } from '../sitzung';
import { vereinsEinstellungen } from '../vereinseinstellungen';
import { anzeigeWaehlen, chatAn, gelesenNach, lesestandAus, lesestandMerken, neueBeitraege } from '../zuschauen';
import { TischeTeil, TurnierTeil } from './ZuschauenTeile';
import type { Stand } from './ZuschauenTeile';
import type { ChatBeitrag, Partie, Person, Tisch, Turnier, TurnierTeilnehmer } from '../datenbank.types';

// Zuschauerseite fuer die Mitglieder des Vereins, fuers Handy gebaut: Tische
// live, das laufende Turnier und der Chat dazu (Stufe 24). Die Rechnung steht
// in src/zuschauen.ts.

type Ansicht = 'tische' | 'turnier' | 'chat';

const CHAT_LAENGE = 300;
const schreibmarke = (feld: HTMLInputElement): [number, number] => [
  feld.selectionStart ?? feld.value.length,
  feld.selectionEnd ?? feld.value.length
];
const CHAT_ANZAHL = 300; // so viele Beitraege werden geladen, die juengsten
const LESESTAND = 'cuedesk-chat-gelesen';
const uhrzeit = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

function lesestandLesen(schluessel: string): number {
  try {
    return lesestandAus(localStorage.getItem(LESESTAND), schluessel);
  } catch {
    return 0;
  }
}

function lesestandSchreiben(schluessel: string, bis: number) {
  try {
    localStorage.setItem(LESESTAND, lesestandMerken(localStorage.getItem(LESESTAND), schluessel, bis, Date.now()));
  } catch {
    // ohne Speicher gilt der Lesestand nur, solange die Seite offen ist
  }
}

// Die juengsten Beitraege, aelteste zuerst; null = nicht geladen
async function chatLaden(chatId: string): Promise<ChatBeitrag[] | null> {
  const { data } = await supabase
    .from('chat_beitraege')
    .select('*')
    .eq('turnier_id', chatId)
    .order('erstellt_am', { ascending: false })
    .limit(CHAT_ANZAHL);
  return data ? [...data].reverse() : null;
}

export default function Zuschauen({
  verlassen,
  verlassenText,
  hilfe
}: {
  verlassen: () => void;
  verlassenText: string;
  hilfe: () => void;
}) {
  const { verein, sitzung, darf } = useSitzung();
  const leitung = darf('vereinsadmin', 'sportwart', 'turnierleiter');
  const [ansicht, setAnsicht] = useState<Ansicht>('tische');
  const [tische, setTische] = useState<Tisch[]>([]);
  const [staende, setStaende] = useState<Record<string, Stand>>({});
  const [turniere, setTurniere] = useState<Turnier[]>([]);
  const [personen, setPersonen] = useState<Person[]>([]);
  const [partien, setPartien] = useState<Partie[]>([]); // der gezeigten Begegnungen bzw. des Turniers
  const [heutige, setHeutige] = useState<Partie[]>([]); // alle heute beendeten Partien des Vereins
  const [teilnehmer, setTeilnehmer] = useState<TurnierTeilnehmer[]>([]);
  const [beitraege, setBeitraege] = useState<ChatBeitrag[]>([]);
  const [text, setText] = useState('');
  const [emojisOffen, setEmojisOffen] = useState(false);
  const chatFeld = useRef<HTMLInputElement>(null);
  const chatMarke = useRef<[number, number]>([0, 0]); // Schreibmarke im Chat, auch wenn das Feld den Fokus verliert
  const [fehler, setFehler] = useState<string | null>(null);
  const [, setTakt] = useState(0);
  const chatEnde = useRef<HTMLDivElement>(null);
  const chatNeuAb = useRef<HTMLDivElement>(null);
  const ebenGeoeffnet = useRef(false);
  const [gelesenBis, setGelesenBis] = useState(0);
  const [markeAb, setMarkeAb] = useState(0); // Lesestand beim Oeffnen: danach gilt im offenen Chat als neu
  const [sichtbar, setSichtbar] = useState(!document.hidden);

  const anzeige = useMemo(() => anzeigeWaehlen(turniere), [turniere]);
  const ids = anzeige ? anzeige.begegnungen.map((t) => t.id) : [];
  const idsText = ids.join(',');
  const chatTurnier = anzeige?.chatTurnier ?? null;
  const mitChat = Boolean(chatTurnier) && vereinsEinstellungen(verein?.einstellungen).chat && chatAn(chatTurnier as Turnier);
  const chatOffen = Boolean(anzeige) && anzeige!.begegnungen.some((t) => t.status === 'laeuft');

  // Tische, Stand, Turniere, Personen; Realtime auf live_stand, turniere, partien
  const turniereLaden = useCallback(async () => {
    if (!verein) return;
    const { data } = await supabase
      .from('turniere')
      .select('*')
      .eq('verein_id', verein.id)
      .or(`status.eq.laeuft,beendet_am.gte.${new Date(Date.now() - 2 * 86400000).toISOString()}`);
    setTurniere(data ?? []);
  }, [verein]);

  const heuteLaden = useCallback(async () => {
    if (!verein) return;
    const morgens = new Date();
    morgens.setHours(0, 0, 0, 0);
    const { data } = await supabase
      .from('partien')
      .select('*')
      .eq('verein_id', verein.id)
      .eq('status', 'beendet')
      .gte('beendet', morgens.toISOString())
      .order('beendet', { ascending: false })
      .limit(30);
    setHeutige(data ?? []);
  }, [verein]);

  useEffect(() => {
    if (!verein) return;
    let vorbei = false;
    // Staende komplett neu lesen, auch wenn die Live-Uebertragung umschaltet
    const staendeLaden = async () => {
      const { data } = await supabase.from('live_stand').select('tisch_id, zustand, aktualisiert').eq('verein_id', verein.id);
      if (vorbei) return;
      const neu: Record<string, Stand> = {};
      (data ?? []).forEach((z) => (neu[z.tisch_id] = { zustand: z.zustand, aktualisiert: z.aktualisiert }));
      setStaende(neu);
    };
    void (async () => {
      const [t, p] = await Promise.all([
        supabase.from('tische').select('*').eq('verein_id', verein.id).eq('aktiv', true).order('nummer'),
        supabase.from('personen').select('*').eq('verein_id', verein.id)
      ]);
      if (vorbei) return;
      setTische(t.data ?? []);
      setPersonen(p.data ?? []);
      await staendeLaden();
    })();
    void turniereLaden();
    void heuteLaden();
    const standUebernehmen = (neu: unknown) => {
      const z = neu as { tisch_id: string; zustand: unknown; aktualisiert: string };
      setStaende((b) => ({ ...b, [z.tisch_id]: { zustand: z.zustand, aktualisiert: z.aktualisiert } }));
    };
    const kanal = supabase
      .channel(`zuschauen-${verein.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_stand', filter: `verein_id=eq.${verein.id}` }, (e) =>
        standUebernehmen(e.new)
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_stand', filter: `verein_id=eq.${verein.id}` }, (e) =>
        standUebernehmen(e.new)
      )
      // Beim Loeschen liefert die Datenbank nur den Schluessel (tisch_id), ein
      // Filter auf verein_id greift dann nie - deshalb ungefiltert. Fremde
      // Tische stehen nicht in der Liste und bleiben wirkungslos.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'live_stand' }, (e) => {
        const alt = (e.old as { tisch_id?: string }).tisch_id;
        if (!alt) return;
        setStaende((b) => {
          if (!(alt in b)) return b;
          const k = { ...b };
          delete k[alt];
          return k;
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'turniere', filter: `verein_id=eq.${verein.id}` }, () => {
        void turniereLaden();
        void staendeLaden();
      })
      // Partien des gezeigten Turniers laedt der Effekt weiter unten
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partien', filter: `verein_id=eq.${verein.id}` }, () =>
        void heuteLaden()
      )
      .subscribe();
    const uhr = window.setInterval(() => setTakt((x) => x + 1), 60000);
    return () => {
      vorbei = true;
      window.clearInterval(uhr);
      void supabase.removeChannel(kanal);
    };
  }, [verein, turniereLaden, heuteLaden]);

  // Partien und Teilnehmer des gezeigten Turniers
  const [partienTakt, setPartienTakt] = useState(0);
  useEffect(() => {
    if (!verein || !idsText) {
      setPartien([]);
      setTeilnehmer([]);
      return;
    }
    let vorbei = false;
    void (async () => {
      const liste = idsText.split(',');
      const [p, t] = await Promise.all([
        supabase.from('partien').select('*').in('turnier_id', liste),
        supabase.from('turnier_teilnehmer').select('*').in('turnier_id', liste)
      ]);
      if (vorbei) return;
      setPartien(p.data ?? []);
      setTeilnehmer(t.data ?? []);
    })();
    return () => {
      vorbei = true;
    };
  }, [verein, idsText, partienTakt]);
  // Aenderung an Partien: kurz gesammelt neu laden
  useEffect(() => {
    if (!verein || !idsText) return;
    let zeitgeber: number | null = null;
    const kanal = supabase
      .channel(`zuschauen-partien-${idsText}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partien', filter: `verein_id=eq.${verein.id}` }, () => {
        if (zeitgeber !== null) window.clearTimeout(zeitgeber);
        zeitgeber = window.setTimeout(() => setPartienTakt((x) => x + 1), 300);
      })
      .subscribe();
    return () => {
      if (zeitgeber !== null) window.clearTimeout(zeitgeber);
      void supabase.removeChannel(kanal);
    };
  }, [verein, idsText]);

  // Chat: Beitraege laden und live mitlesen
  const chatId = mitChat ? chatTurnier?.id ?? null : null;
  useEffect(() => {
    if (!chatId) {
      setBeitraege([]);
      return;
    }
    let vorbei = false;
    const laden = async () => {
      const liste = await chatLaden(chatId);
      if (!vorbei && liste) setBeitraege(liste);
    };
    void laden();
    // Im Hintergrund trennt das Handy die Verbindung: beim Zurueckkommen nachladen
    const wechsel = () => {
      setSichtbar(!document.hidden);
      if (!document.hidden) void laden();
    };
    document.addEventListener('visibilitychange', wechsel);
    const kanal = supabase
      .channel(`chat-${chatId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_beitraege', filter: `turnier_id=eq.${chatId}` }, (e) =>
        setBeitraege((b) => (b.some((x) => x.id === (e.new as ChatBeitrag).id) ? b : [...b, e.new as ChatBeitrag]))
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_beitraege' }, (e) =>
        setBeitraege((b) => b.filter((x) => x.id !== (e.old as { id: string }).id))
      )
      .subscribe();
    return () => {
      vorbei = true;
      document.removeEventListener('visibilitychange', wechsel);
      void supabase.removeChannel(kanal);
    };
  }, [chatId]);

  // Neue Nachrichten: Lesestand je Konto und Chat, nur in diesem Browser
  const benutzer = sitzung?.user.id;
  const lesestandSchluessel = chatId && benutzer ? `${benutzer}:${chatId}` : null;
  useEffect(() => {
    const bis = lesestandSchluessel ? lesestandLesen(lesestandSchluessel) : 0;
    setGelesenBis(bis);
    setMarkeAb(bis);
  }, [lesestandSchluessel]);

  useEffect(() => {
    if (ansicht !== 'chat' || !sichtbar || !chatId || !lesestandSchluessel) return;
    const bis = gelesenNach(beitraege, chatId, gelesenBis);
    if (bis === gelesenBis) return;
    setGelesenBis(bis);
    lesestandSchreiben(lesestandSchluessel, bis);
  }, [ansicht, sichtbar, chatId, lesestandSchluessel, beitraege, gelesenBis]);

  const ungelesen = ansicht === 'chat' ? [] : neueBeitraege(beitraege, gelesenBis, benutzer);
  const neueste = ungelesen[ungelesen.length - 1];
  const markiert = ansicht === 'chat' ? neueBeitraege(beitraege, markeAb, benutzer) : [];

  function chatOeffnen() {
    if (ansicht === 'chat') return;
    setMarkeAb(gelesenBis);
    ebenGeoeffnet.current = true;
    setAnsicht('chat');
  }

  // Beim Oeffnen zur ersten neuen Nachricht, danach immer ans Ende
  useEffect(() => {
    if (ansicht !== 'chat') return;
    if (ebenGeoeffnet.current && chatNeuAb.current) chatNeuAb.current.scrollIntoView({ block: 'start' });
    else chatEnde.current?.scrollIntoView({ block: 'end' });
    ebenGeoeffnet.current = false;
  }, [ansicht, beitraege.length]);

  const name = useCallback(
    (id: string) => {
      const p = personen.find((x) => x.id === id);
      return p ? p.anzeigename || `${p.vorname} ${p.nachname}`.trim() : '?';
    },
    [personen]
  );

  // Emoji an der Schreibmarke einsetzen. Der Fokus bleibt, wo er war: Am Handy
  // soll dafuer keine Tastatur aufgehen.
  function emoji(zeichen: string) {
    const neu = emojiEinsetzen(text, chatMarke.current, zeichen, CHAT_LAENGE);
    if (!neu) return;
    chatMarke.current = [neu.marke, neu.marke];
    setText(neu.text);
    requestAnimationFrame(() => {
      const feld = chatFeld.current;
      if (feld && document.activeElement === feld) feld.setSelectionRange(neu.marke, neu.marke);
    });
  }

  async function senden() {
    if (!chatId || !text.trim()) return;
    setFehler(null);
    const { error } = await supabase.rpc('chat_schreiben', { p_turnier: chatId, p_text: text.trim() });
    if (error) return setFehler(error.message);
    setText('');
    chatMarke.current = [0, 0];
    setEmojisOffen(false);
    // Falls Realtime hakt: neu laden
    const liste = await chatLaden(chatId);
    if (liste) setBeitraege(liste);
  }

  async function loeschen(b: ChatBeitrag) {
    setFehler(null);
    const { error } = await supabase.from('chat_beitraege').delete().eq('id', b.id);
    if (error) return setFehler(error.message);
    setBeitraege((liste) => liste.filter((x) => x.id !== b.id));
  }

  if (!verein) return <p className="hinweis">Kein Verein zugeordnet.</p>;


  return (
    <div className="zuschauen">
      <div className="zuschauenkopf">
        <strong>{verein.name}</strong>
        <span className="knopfpaar">
          <button type="button" className="klein" title="Zu den übrigen Seiten von CueDesk" onClick={verlassen}>
            {verlassenText}
          </button>
          <button type="button" className="hilfeknopf" title="Hilfe zur Zuschauerseite" aria-label="Hilfe" onClick={hilfe}>
            ?
          </button>
        </span>
      </div>
      <span className="umschalter zuschauenwahl">
        <button type="button" className={ansicht === 'tische' ? 'aktiv' : ''} onClick={() => setAnsicht('tische')}>
          Tische
        </button>
        <button type="button" className={ansicht === 'turnier' ? 'aktiv' : ''} onClick={() => setAnsicht('turnier')}>
          Turnier
        </button>
        {mitChat && (
          <button
            type="button"
            className={ansicht === 'chat' ? 'aktiv' : ''}
            title={neueste ? 'Chat zum Turnier; die Zahl zählt die Nachrichten, die du noch nicht gelesen hast' : 'Chat zum Turnier'}
            onClick={chatOeffnen}
          >
            Chat
            {neueste && (
              <span className="chatzaehler" aria-label={`${ungelesen.length} neu`}>
                {ungelesen.length > 99 ? '99+' : ungelesen.length}
              </span>
            )}
          </button>
        )}
      </span>
      {mitChat && neueste && (
        <button type="button" className="chathinweis" title="Chat öffnen und die neuen Nachrichten lesen" onClick={chatOeffnen}>
          <span className="chathinweistext">
            <small>
              Neu im Chat · {neueste.name} · {uhrzeit(neueste.erstellt_am)}
            </small>
            <span>{neueste.text}</span>
          </span>
          <span className="chathinweislesen">Lesen</span>
        </button>
      )}
      {fehler && <p className="fehler">{fehler}</p>}

      {ansicht === 'tische' && <TischeTeil tische={tische} staende={staende} turniere={turniere} />}

      {ansicht === 'turnier' && (
        <TurnierTeil
          anzeige={anzeige}
          partien={partien}
          teilnehmer={teilnehmer}
          tische={tische}
          heutige={heutige}
          vereinName={verein.name}
          name={name}
        />
      )}

      {ansicht === 'chat' && mitChat && chatTurnier && (
        <section className="zuschauenchat">
          <h2>Chat · {chatTurnier.name}</h2>
          {beitraege.length === 0 && <p className="hinweis">Noch keine Beiträge.</p>}
          {beitraege.map((b) => {
            const eigener = b.benutzer_id === benutzer;
            const neu = markiert.includes(b);
            return (
              <Fragment key={b.id}>
                {b === markiert[0] && (
                  <div ref={chatNeuAb} className="chatneulinie">
                    {markiert.length === 1 ? '1 neue Nachricht' : `${markiert.length} neue Nachrichten`}
                  </div>
                )}
                <div className={`chatbeitrag${eigener ? ' eigener' : ''}${neu ? ' neu' : ''}`}>
                  <div className="chatkopf">
                    <span>
                      <strong>{eigener ? 'Du' : b.name}</strong> · {uhrzeit(b.erstellt_am)}
                    </span>
                    {(eigener || leitung) && (
                      <button
                        type="button"
                        className="klein gefahrknopf"
                        title="Diesen Beitrag löschen"
                        aria-label={`Beitrag von ${b.name} löschen`}
                        onClick={() => void loeschen(b)}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  <div className="chattext">{b.text}</div>
                </div>
              </Fragment>
            );
          })}
          <div ref={chatEnde} />
          {chatOffen ? (
            <>
            <form
              className="chateingabe"
              onSubmit={(e) => {
                e.preventDefault();
                void senden();
              }}
            >
              <button
                type="button"
                className="emojiknopf"
                title={emojisOffen ? 'Emoji-Auswahl schließen' : 'Emoji-Auswahl öffnen'}
                aria-label="Emoji-Auswahl"
                aria-expanded={emojisOffen}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setEmojisOffen(!emojisOffen)}
              >
                🎱
              </button>
              <input
                ref={chatFeld}
                value={text}
                maxLength={CHAT_LAENGE}
                placeholder={`Nachricht (höchstens ${CHAT_LAENGE} Zeichen)`}
                aria-label="Nachricht"
                onChange={(e) => {
                  setText(e.target.value);
                  chatMarke.current = schreibmarke(e.target);
                }}
                onSelect={(e) => (chatMarke.current = schreibmarke(e.currentTarget))}
              />
              <button type="submit" title="Nachricht senden" disabled={!text.trim()}>
                Senden
              </button>
            </form>
            {emojisOffen && (
              <div className="emojiwahl" role="group" aria-label="Emojis">
                {CHAT_EMOJIS.map(([zeichen, bedeutung]) => (
                  <button
                    key={zeichen}
                    type="button"
                    title={bedeutung}
                    aria-label={bedeutung}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => emoji(zeichen)}
                  >
                    {zeichen}
                  </button>
                ))}
              </div>
            )}
            </>
          ) : (
            <p className="hinweis">Das Turnier ist beendet; der Chat ist nur noch zu lesen.</p>
          )}
          <p className="hinweis">Beiträge werden 1 Tag nach Turnierende gelöscht.</p>
        </section>
      )}
    </div>
  );
}
