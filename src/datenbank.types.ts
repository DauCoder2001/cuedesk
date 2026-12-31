// Typen zum Datenbankschema (Stufe 1). Sie sind von Hand gepflegt und muessen
// zu supabase/migrations passen. Zum Abgleich laesst sich jederzeit
//   npx supabase gen types typescript --project-id <id>
// aufrufen und vergleichen.

export type Rolle = 'vereinsadmin' | 'sportwart' | 'turnierleiter' | 'mitglied';
export type PersonenStatus = 'mitglied' | 'gast' | 'ausgetreten';

export type Verein = {
  id: string;
  name: string;
  kurzname: string;
  slug: string;
  logo_url: string | null;
  farbe: string | null;
  aktiv: boolean;
  erstellt_am: string;
  einstellungen: unknown; // gelesen ueber vereinsEinstellungen()
  ist_test: boolean;
  gesperrt_am: string | null;
  sperrgrund: string | null;
  export_am: string | null; // letzter Export (Phase 3)
  loeschen_ab: string | null; // vorgemerkt zum Loeschen ab diesem Tag
  // Spiellokal und Kontakt (Stufe 14)
  strasse: string | null;
  plz: string | null;
  ort: string | null;
  homepage: string | null;
  kontakt_email: string | null;
};

// Ein eigener Verein aus meine_vereine(), auch wenn er gesperrt ist
export type MeinVerein = {
  id: string;
  name: string;
  kurzname: string;
  logo_url: string | null;
  aktiv: boolean;
  sperrgrund: string | null;
  rollen: Rolle[];
};

// Ohne Anmeldung lesbar, geaendert nur ueber offline_training_setzen
export type OeffentlicherSchalter = { name: string; an: boolean };

export type SystemProtokoll = {
  id: number;
  zeit: string;
  benutzer_id: string | null;
  aktion: string;
  verein_id: string | null;
  details: Record<string, unknown>;
};

// Zahlen je Verein fuer die Konsole (konsole_vereine), ohne Namen und Ergebnisse
export type KonsoleVerein = {
  verein_id: string;
  konten: number;
  letzte_anmeldung: string | null;
  mitglieder: number;
  gaeste: number;
  turniere_30: number;
  partien_30: number;
  partien_gesamt: number;
  tablets: number;
  tablets_online: number;
  datensaetze: number;
};

export type KonsoleDatenbank = {
  groesse_bytes: number;
  verbindungen: number;
  tabellen: { name: string; bytes: number; zeilen: number }[];
  rating_laeufe: { status: string; start: string; ende: string | null; meldung: string | null }[];
};

export type SystemEreignis = {
  id: number;
  zeit: string;
  art: string;
  erfolg: boolean;
  groesse_bytes: number | null;
  text: string | null;
};

export type SupportFreigabe = {
  id: number;
  verein_id: string;
  bis: string;
  erteilt_von: string | null;
  erteilt_am: string;
  beendet_am: string | null;
};

export type Benutzer = {
  id: string;
  email: string | null;
  anzeigename: string | null;
  systemadmin: boolean;
  aktiv: boolean;
  erstellt_am: string;
  angemeldet_am: string | null;
};

export type BenutzerRecht = {
  benutzer_id: string;
  verein_id: string;
  darf_einladen: boolean;
};

export type BenutzerRolle = {
  benutzer_id: string;
  verein_id: string;
  rolle: Rolle;
};

// Weg, auf dem ein Gast angelegt wurde (src/gast.ts)
export type GastWeg =
  | 'mannschaftspass'
  | 'spielbericht'
  | 'ligaspieltag'
  | 'turnier'
  | 'teamvergleich'
  | 'turnier_datei'
  | 'excel'
  | 'tablet'
  | 'von_hand';

export type Person = {
  id: string;
  verein_id: string;
  vorname: string;
  nachname: string;
  anzeigename: string | null;
  kuerzel: string | null;
  status: PersonenStatus;
  name_oeffentlich: boolean;
  rating_ausgeblendet: boolean;
  anonymisiert_am: string | null; // Stufe 20: Name ist ein Platzhalter, nicht mehr bearbeitbar
  gast_verein: string | null; // Herkunft eines Gastes, freier Text
  gast_weg: GastWeg | null; // null: von vor 0.40.0 oder kein Gast
  erstellt_am: string;
  geaendert_am: string;
};

// Einwilligungen mit Nachweis (Stufe 22); gesetzt nur ueber einwilligung_setzen
export type EinwilligungArt = 'name_oeffentlich' | 'konto_minderjaehrig';
export type EinwilligungWeg = 'selbst' | 'schriftlich' | 'erziehungsberechtigte' | 'uebernommen';
export type Einwilligung = {
  id: string;
  verein_id: string;
  person_id: string;
  art: EinwilligungArt;
  vorgang: 'erteilt' | 'widerrufen';
  weg: EinwilligungWeg;
  fassung: string | null;
  am: string;
  erfasst_von: string | null;
};

// Zustimmung eines Vereins zu Nutzungsbedingungen und AVV (Stufe 23);
// gesetzt nur ueber vertrag_zustimmen, Fassung siehe src/vertraege.ts
export type Vertragszustimmung = {
  id: string;
  verein_id: string;
  fassung: string;
  zugestimmt_am: string;
  benutzer_id: string | null;
};

// Chat je Turnier (Stufe 24); geschrieben nur ueber chat_schreiben
export type ChatBeitrag = {
  id: string;
  verein_id: string;
  turnier_id: string;
  benutzer_id: string | null;
  name: string;
  text: string;
  erstellt_am: string;
};

export type PersonIntern = {
  person_id: string;
  verein_id: string;
  eintritt: string | null;
  austritt: string | null;
  minderjaehrig: boolean;
  rating_startwert: number | null;
  notiz: string | null;
  passnummer: string | null;   // Pass-Nr. des Landesverbands
  dbu_nummer: string | null;   // Nummer der Deutschen Billard-Union
};

export type Mannschaft = {
  id: string;
  verein_id: string;
  name: string;
  saison: string;
  liga: string | null;
  staffel: string | null;
  rang: number;
  aktiv: boolean;
  notiz: string | null;
  erstellt_am: string;
  geaendert_am: string;
};

export type MannschaftSpieler = {
  id: string;
  verein_id: string;
  mannschaft_id: string;
  person_id: string;
  stammspieler: boolean;
  kapitaen: boolean;
  berechtigt_ab: string | null;
  position: number | null;
  erstellt_am: string;
};

export type BenutzerPerson = {
  benutzer_id: string;
  verein_id: string;
  person_id: string;
};

export type Einladung = {
  id: string;
  verein_id: string;
  email: string;
  rollen: Rolle[];
  person_id: string | null;
  eingeladen_von: string | null;
  erstellt_am: string;
  angenommen_am: string | null;
};

export type Tisch = {
  id: string;
  verein_id: string;
  nummer: number;
  bezeichnung: string | null;
  aktiv: boolean;
};

export type Geraet = {
  id: string;
  verein_id: string;
  auth_id: string;
  name: string;
  tisch_id: string | null;
  aktiv: boolean;
  zuletzt_gesehen: string | null;
  neu_laden_am: string | null;   // von der Live-Uebersicht gesetzt
  herunterfahren_am: string | null;   // Bitte an den Agenten auf dem TV-Geraet
  erstellt_am: string;
};

// Laufender Trainings-Durchgang am Tablet, fuer die Seite "Live"
export type GeraetTraining = {
  geraet_id: string;
  verein_id: string;
  seit: string;
  gemeldet_am: string;
};

export type Aenderung = {
  id: number;
  zeitpunkt: string;
  benutzer_id: string | null;
  verein_id: string | null;
  tabelle: string;
  datensatz_id: string | null;
  aktion: string;
  vorher: unknown;
  nachher: unknown;
};


export type Disziplin = '8-ball' | '9-ball' | '10-ball' | 'multi-ball' | '14-1';
export type TurnierModus = 'einzelgruppe' | 'zwei-gruppen' | 'gruppen-ko' | 'doppel-ko' | 'einzelspiel' | 'liga' | 'sonstiges' | 'teamvergleich';
export type TurnierStatus = 'geplant' | 'laeuft' | 'beendet' | 'abgebrochen';
export type PartieStatus = 'geplant' | 'laeuft' | 'beendet' | 'abgebrochen';
export type RatingQuelle =
  | 'eigene-daten' | 'vorlaeufig' | 'andere-disziplin'
  | 'startwert' | 'vereinsschnitt' | 'von-hand' | 'gast';

export type Serie = {
  id: string;
  verein_id: string;
  name: string;
  saison: string | null;
  disziplin: Disziplin | null; // null: wird je Spieltag festgelegt (Stufe 27)
  streicher: number;
  bonus: number;
  aktiv: boolean;
  alt_id: string | null;
  erstellt_am: string;
};

export type Turnier = {
  id: string;
  verein_id: string;
  name: string;
  datum: string;
  disziplin: Disziplin;
  modus: TurnierModus;
  teilnehmerzahl: number | null;
  serie_id: string | null;
  status: TurnierStatus;
  rating_werten: boolean;
  eingefroren_am: string | null;
  beendet_am?: string | null; // Stufe 24: gesetzt beim Wechsel auf beendet/abgebrochen
  einstellungen: Record<string, unknown>;
  quelle: string;
  alt_id: string | null;
  importiert_am: string | null;
  erstellt_am: string;
};

export type TurnierTeilnehmer = {
  turnier_id: string;
  person_id: string;
  verein_id: string;
  startnummer: number | null;
  gruppe: string | null;
  gesetzt: boolean;
  endplatz: number | null;
  rating_eingefroren: number | null;
  rating_quelle: RatingQuelle | null;
};

// Anmeldung zu einem ausgeschriebenen Turnier (Stufe 16); Abmelden setzt abgemeldet_am
export type TurnierAnmeldung = {
  turnier_id: string;
  person_id: string;
  verein_id: string;
  angemeldet_am: string;
  abgemeldet_am: string | null;
  angemeldet_von: string | null;
};

export type Partie = {
  id: string;
  verein_id: string;
  turnier_id: string | null;
  disziplin: Disziplin;
  datum: string;
  phase: string | null;
  gruppe: string | null;
  runde: number | null;
  paarung: number | null;
  tisch_id: string | null;
  // Leer nur beim Team-Match eines Teamvergleichs (phase 'team', nie fuers
  // Rating, Regel partien_team_match); sonst immer gesetzt
  spieler_a: string | null;
  spieler_b: string | null;
  // Doppel (Stufe 30/31): zweiter Spieler je Seite; im Doppel leer = Geist
  doppel: boolean;
  partner_a: string | null;
  partner_b: string | null;
  race_to: number | null;
  vorgabe_a: number;
  vorgabe_b: number;
  ergebnis_a: number | null;
  ergebnis_b: number | null;
  status: PartieStatus;
  rating_werten: boolean;
  rating_grund: string | null;
  begonnen: string | null;
  beendet: string | null;
  eingetragen_von: string | null;
  erstellt_am: string;
};

export type LiveStand = {
  tisch_id: string;
  verein_id: string;
  zustand: unknown; // Stand, wie das Scoreboard ihn schreibt
  besitzer: string | null;
  aktualisiert: string;
};

export type TrainingsspielArt = 'bowlliard' | 'equal_offense' | 'x_ball' | 'one_pocket' | 'rotation';

// Durchgang eines Trainingsspiels vom Tablet; geschrieben nur ueber
// training_speichern (siehe scoreboards/js/anbindung.ts)
export type Trainingsspiel = {
  id: string;
  kennung: string;
  verein_id: string;
  person_id: string;
  spiel: TrainingsspielArt;
  art: 'allein' | 'zu_zweit';
  gegner_id: string | null;
  gegner_gast: boolean;
  gewonnen: boolean | null;
  wert: number;
  daten: unknown; // je Spiel verschieden, siehe Ergebnis in scoreboards/js/training-regeln.ts
  tisch_id: string | null;
  gespielt_am: string;
  erstellt_am: string;
};

export type Partie141 = {
  partie_id: string;
  verein_id: string;
  ziel_punkte: number;
  ziel_aufnahmen: number;
  aufnahmen_a: number;
  aufnahmen_b: number;
  hoechstserie_a: number;
  hoechstserie_b: number;
  dauer_sek: number | null;
};

export type Aufnahme141 = {
  id: number;
  partie_id: string;
  verein_id: string;
  lfd_nr: number;
  spieler: string;
  baelle: number;
  punkte: number;
  gesamt: number;
  art: 'serie' | 'sicherheit' | 'foul' | 'foul3' | 'eroeffnungsfoul' | 'ende';
  markierung: '' | '/' | '//' | '3F' | '-2';
  rack_segmente: number[];
  rack_nr: number;
  zeitpunkt: string | null;
};

export type RatingEinstellungen = {
  verein_id: string;
  zeitraum_monate: number;
  mindest_racks: number;
  rueckgriff_monate: number;
  gewicht: number;
  staerke_prozent: number;
  vereinsschnitt: number;
  neustart: string | null; // Rating neu begonnen ab diesem Tag, aeltere Partien zaehlen nicht
};

export type RatingStand = {
  verein_id: string;
  stichtag: string;
  disziplin: string;
  person_id: string;
  wert: number;
  racks: number;
  quelle: RatingQuelle;
};

export type RatingPartie = {
  id: string;
  verein_id: string;
  turnier_id: string | null;
  disziplin: Disziplin;
  datum: string;
  spieler_a: string;
  spieler_b: string;
  racks_a: number;
  racks_b: number;
};

// Oeffentlicher Live-Link eines Turniers (Stufe 32)
export type OeffentlicherLink = {
  turnier_id: string;
  verein_id: string;
  schluessel: string;
  gueltig_bis: string;
  erstellt_von: string | null;
  erstellt_am: string;
};

// Antwort von oeffentliche_ansicht: Personen-IDs sind je Link pseudonymisiert,
// Turniere und Partien nur mit den Feldern fuer die Zuschauerseite
export type OeffentlicheAnsicht = {
  verein: string;
  gueltig_bis: string;
  turniere: Pick<Turnier, 'id' | 'name' | 'datum' | 'disziplin' | 'modus' | 'status' | 'erstellt_am' | 'beendet_am' | 'einstellungen'>[];
  partien: Omit<Partie, 'verein_id' | 'datum' | 'rating_werten' | 'rating_grund' | 'eingetragen_von'>[];
  teilnehmer: Pick<TurnierTeilnehmer, 'turnier_id' | 'person_id' | 'startnummer' | 'gruppe'>[];
  namen: Record<string, string>;
  tische: Pick<Tisch, 'id' | 'nummer' | 'bezeichnung'>[];
  staende: { tisch_id: string; aktualisiert: string; zustand: unknown }[];
};

type Tabelle<Zeile, Neu = Partial<Zeile>, Aenderung = Partial<Zeile>> = {
  Row: Zeile;
  Insert: Neu;
  Update: Aenderung;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      vereine: Tabelle<Verein>;
      benutzer: Tabelle<Benutzer>;
      benutzer_rollen: Tabelle<BenutzerRolle, BenutzerRolle>;
      benutzer_rechte: Tabelle<BenutzerRecht, BenutzerRecht>;
      benutzer_personen: Tabelle<BenutzerPerson, BenutzerPerson>;
      personen: Tabelle<Person, Partial<Person> & Pick<Person, 'verein_id' | 'vorname' | 'nachname'>>;
      personen_intern: Tabelle<PersonIntern, Partial<PersonIntern> & Pick<PersonIntern, 'person_id' | 'verein_id'>>;
      einwilligungen: Tabelle<Einwilligung>;
      vertragszustimmungen: Tabelle<Vertragszustimmung>;
      chat_beitraege: Tabelle<ChatBeitrag>;
      einladungen: Tabelle<Einladung, Omit<Einladung, 'id' | 'erstellt_am' | 'angenommen_am'>>;
      tische: Tabelle<Tisch, Omit<Tisch, 'id'>>;
      geraete: Tabelle<Geraet>;
      aenderungen: Tabelle<Aenderung>;
      serien: Tabelle<Serie, Partial<Serie> & Pick<Serie, 'verein_id' | 'name'>>;
      turniere: Tabelle<Turnier, Partial<Turnier> & Pick<Turnier, 'verein_id' | 'name' | 'datum'>>;
      turnier_teilnehmer: Tabelle<TurnierTeilnehmer, Partial<TurnierTeilnehmer> & Pick<TurnierTeilnehmer, 'turnier_id' | 'person_id' | 'verein_id'>>;
      turnier_anmeldungen: Tabelle<TurnierAnmeldung, Partial<TurnierAnmeldung> & Pick<TurnierAnmeldung, 'turnier_id' | 'person_id' | 'verein_id'>>;
      partien: Tabelle<Partie, Partial<Partie> & Pick<Partie, 'verein_id' | 'datum' | 'spieler_a' | 'spieler_b'>>;
      live_stand: Tabelle<LiveStand, Partial<LiveStand> & Pick<LiveStand, 'tisch_id' | 'verein_id'>>;
      oeffentliche_links: Tabelle<
        OeffentlicherLink,
        Pick<OeffentlicherLink, 'turnier_id' | 'verein_id' | 'schluessel' | 'gueltig_bis'>
      >;
      partien_141: Tabelle<Partie141, Partial<Partie141> & Pick<Partie141, 'partie_id' | 'verein_id'>>;
      aufnahmen_141: Tabelle<Aufnahme141, Omit<Aufnahme141, 'id'>>;
      rating_einstellungen: Tabelle<RatingEinstellungen, Partial<RatingEinstellungen> & Pick<RatingEinstellungen, 'verein_id'>>;
      rating_stand: Tabelle<RatingStand, RatingStand>;
      trainingsspiele: Tabelle<Trainingsspiel, never, never>;
      geraete_training: Tabelle<GeraetTraining, never, never>;
      mannschaften: Tabelle<Mannschaft, Partial<Mannschaft> & Pick<Mannschaft, 'verein_id' | 'name' | 'saison'>>;
      system_protokoll: Tabelle<SystemProtokoll, never, never>;
      oeffentliche_schalter: Tabelle<OeffentlicherSchalter, never, never>;
      support_freigaben: Tabelle<SupportFreigabe, never, never>;
      system_ereignisse: Tabelle<SystemEreignis, never, never>;
      mannschaft_spieler: Tabelle<
        MannschaftSpieler,
        Partial<MannschaftSpieler> & Pick<MannschaftSpieler, 'verein_id' | 'mannschaft_id' | 'person_id'>
      >;
    };
    Views: { rating_partien: Tabelle<RatingPartie, never, never> };
    Functions: {
      ist_systemadmin: { Args: Record<string, never>; Returns: boolean };
      oeffentliche_ansicht: { Args: { p_schluessel: string }; Returns: OeffentlicheAnsicht | null };
      hat_rolle: { Args: { p_verein: string; p_rollen: Rolle[] }; Returns: boolean };
      ist_im_verein: { Args: { p_verein: string }; Returns: boolean };
      darf_einladen: { Args: { p_verein: string }; Returns: boolean };
      geraet_verein: { Args: Record<string, never>; Returns: string };
      kopplung_anfordern: { Args: Record<string, never>; Returns: string };
      geraet_meldet_sich: { Args: Record<string, never>; Returns: undefined };
      geraet_training: { Args: { p_minuten: number | null }; Returns: undefined };
      geraet_neu_geladen: { Args: Record<string, never>; Returns: undefined };
      geraet_tisch_setzen: { Args: { p_tisch: string | null }; Returns: undefined };
      agent_abfragen: { Args: { p_schluessel: string }; Returns: boolean };
      agent_schluessel_erzeugen: { Args: { p_geraet: string }; Returns: string };
      tv_herunterfahren: { Args: { p_verein: string }; Returns: number };
      tv_agenten: { Args: { p_verein: string }; Returns: { geraet_id: string; zuletzt_gemeldet: string | null }[] };
      schutzwort_stimmt: { Args: { p_verein: string; p_wort: string }; Returns: boolean };
      schutzwort_setzen: { Args: { p_verein: string; p_wort: string }; Returns: undefined };
      rating_neustart: {
        Args: { p_verein: string; p_datum: string | null; p_startwerte_leeren: boolean; p_wort: string };
        Returns: undefined;
      };
      meine_vereine: { Args: Record<string, never>; Returns: MeinVerein[] };
      support_freigeben: { Args: { p_verein: string; p_tage: number }; Returns: string };
      support_beenden: { Args: { p_verein: string }; Returns: undefined };
      offline_training_setzen: { Args: { p_an: boolean }; Returns: undefined };
      systemadmin_setzen: { Args: { p_email: string; p_ja: boolean }; Returns: undefined };
      verein_anlegen: { Args: { p_name: string; p_kurzname: string; p_slug: string; p_test: boolean }; Returns: string };
      verein_sperren: { Args: { p_verein: string; p_grund: string }; Returns: undefined };
      verein_entsperren: { Args: { p_verein: string }; Returns: undefined };
      zweifaktor_stand: { Args: Record<string, never>; Returns: { benutzer_id: string; geraete: number }[] };
      konsole_vereine: { Args: Record<string, never>; Returns: KonsoleVerein[] };
      konsole_datenbank: { Args: Record<string, never>; Returns: KonsoleDatenbank };
      verein_export: { Args: { p_verein: string }; Returns: Record<string, unknown> };
      personen_zusammenfuehren: { Args: { p_behalten: string; p_weg: string }; Returns: { turniere: number; partien: number } };
      gaeste_ohne_spiel: { Args: { p_verein: string; p_von: string; p_bis: string }; Returns: Record<string, unknown> };
      gaeste_bereinigen: { Args: { p_verein: string; p_ids: string[] }; Returns: number };
      verein_loeschen_vormerken: { Args: { p_verein: string }; Returns: string };
      verein_loeschen_abbrechen: { Args: { p_verein: string }; Returns: undefined };
      verein_sofort_loeschen: { Args: { p_verein: string; p_name: string }; Returns: undefined };
      aufraeumen_vorschau: { Args: Record<string, never>; Returns: Record<string, number> };
      aufraeumen: { Args: { p_arten: string[] }; Returns: Record<string, number> };
      demo_zuruecksetzen: { Args: { p_verein: string }; Returns: undefined };
      vereinsadmin_entziehen: { Args: { p_verein: string; p_benutzer: string }; Returns: undefined };
      turnier_anmelden: { Args: { p_turnier: string; p_an: boolean }; Returns: undefined };
      trainings_pin_setzen: { Args: { p_person: string; p_pin: string }; Returns: undefined };
      trainings_pin_loeschen: { Args: { p_person: string }; Returns: undefined };
      trainings_pin_gesetzt: { Args: { p_person: string }; Returns: { gesetzt: boolean; geaendert_am: string | null } | null };
      person_anonymisieren: { Args: { p_person: string }; Returns: string };
      person_auskunft: { Args: { p_person: string }; Returns: unknown }; // Aufbau siehe src/auskunft.ts
      einwilligung_setzen: {
        Args: { p_person: string; p_art: EinwilligungArt; p_erteilen: boolean; p_weg: EinwilligungWeg; p_fassung?: string | null };
        Returns: undefined;
      };
      vertrag_zustimmen: { Args: { p_verein: string; p_fassung: string }; Returns: undefined };
      chat_schreiben: { Args: { p_turnier: string; p_text: string }; Returns: undefined };
      verein_aendern: {
        Args: {
          p_verein: string;
          p_name: string;
          p_kurzname: string;
          p_slug: string;
          p_test: boolean;
          p_strasse: string;
          p_plz: string;
          p_ort: string;
          p_homepage: string;
          p_kontakt_email: string;
        };
        Returns: undefined;
      };
      geraet_koppeln: {
        Args: { p_code: string; p_verein: string; p_name: string; p_tisch?: string };
        Returns: string;
      };
    };
    Enums: { rolle: Rolle; personen_status: PersonenStatus };
    CompositeTypes: Record<string, never>;
  };
};
