// Zwei-Faktor-Anmeldung der Super-Admins: Regeln und Texte ohne Oberflaeche.
//
// Erzwungen wird sie in der Datenbank: ist_systemadmin() verlangt eine Sitzung
// der Stufe "aal2", also mit bestaetigtem Code. Die Oberflaeche fragt nur danach.

export type ZweifaktorGeraet = { id: string; name: string; seit: string };
type Fehler = { message: string; code?: string };

export const GERAETENAME_HOECHSTENS = 30;

export const nurCodeZiffern = (text: string) => text.replace(/\D/g, '').slice(0, 6);

// Schluessel zum Abtippen in Vierergruppen
export const schluesselLesbar = (schluessel: string) => schluessel.replace(/(.{4})(?=.)/g, '$1 ');

// So heisst der Eintrag in der Authenticator-App. Mit Geraetename, weil manche
// Apps ihre Eintraege abgleichen und dann alle auf jedem Geraet stehen. Der
// Doppelpunkt trennt im QR-Code Anbieter und Konto, deshalb faellt er weg.
export const eintragName = (geraet: string, testfassung: boolean) =>
  `CueDesk ${testfassung ? 'Test ' : ''}${geraet.replace(/:/g, ' ').replace(/\s+/g, ' ').trim()}`;

export function geraetenameFehler(name: string, vorhandene: ZweifaktorGeraet[]): string | null {
  const sauber = name.trim().toLowerCase();
  return vorhandene.some((g) => g.name.trim().toLowerCase() === sauber) ? 'Ein Gerät mit diesem Namen gibt es schon.' : null;
}

export function zweifaktorFehler(fehler: Fehler): string {
  switch (fehler.code) {
    case 'mfa_verification_failed':
      return 'Der Code stimmt nicht. Codes wechseln alle 30 Sekunden; bitte den aktuellen eingeben.';
    case 'mfa_challenge_expired':
      return 'Das hat zu lange gedauert. Bitte den aktuellen Code eingeben.';
    case 'over_request_rate_limit':
      return 'Zu viele Versuche. Bitte ein paar Minuten warten.';
    case 'mfa_factor_name_conflict':
      return 'Ein Gerät mit diesem Namen gibt es schon.';
    case 'insufficient_aal':
      return 'Bitte zuerst den Code aus deiner Authenticator-App eingeben.';
    default:
      return fehler.message;
  }
}

// Der Code gehoert zu einem der Geraete; welches, muss niemand angeben.
// Weiter geht es nur nach einem falschen Code, andere Fehler gelten sofort.
export async function codePruefen(
  geraete: ZweifaktorGeraet[],
  versuch: (geraetId: string) => Promise<Fehler | null>
): Promise<string | null> {
  let letzter: Fehler | null = { message: 'Es ist kein Gerät eingerichtet.' };
  for (const geraet of geraete) {
    letzter = await versuch(geraet.id);
    if (letzter?.code !== 'mfa_verification_failed') break;
  }
  return letzter ? zweifaktorFehler(letzter) : null;
}
