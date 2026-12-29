// Erneute Einladung derselben Adresse im selben Verein (je Verein und Adresse
// gibt es nur eine Einladung). Eigene Datei, damit test/einladung.test.ts sie prueft.

export type AlteEinladung = { rollen: string[]; person_id: string | null; angenommen_am: string | null };

// Noch offen: ergaenzen - bisherige Rollen und Spieler bleiben.
// Schon angenommen: ersetzen - sonst kaemen entzogene Rollen zurueck.
export function erneuteEinladung(alt: AlteEinladung, rollen: string[], personId: string | null) {
  if (alt.angenommen_am !== null) return { rollen, person_id: personId };
  return { rollen: [...new Set([...alt.rollen, ...rollen])], person_id: alt.person_id ?? personId };
}
