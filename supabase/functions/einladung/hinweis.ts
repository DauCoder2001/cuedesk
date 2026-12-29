// Hinweis-Mail: Die eingeladene Adresse hat schon ein CueDesk-Konto und bekommt
// deshalb keine Einladung von Supabase. Eigene Datei, damit
// test/einladung.test.ts die Regeln und Texte prueft.

// verschickt: Mail ist unterwegs
// nicht_noetig: das Konto hatte in diesem Verein schon Zugang (oder bekam keinen)
// fehler: Zugang ist da, aber der Versand hat nicht geklappt
export type HinweisMail = 'verschickt' | 'nicht_noetig' | 'fehler';

// Nur wer neu in den Verein kommt, bekommt die Mail. Sonst liesse sich mit
// wiederholten Einladungen jemand mit Mails ueberschuetten.
export function hinweisNoetig(rollenVorher: number, rollenNachher: number): boolean {
  return rollenVorher === 0 && rollenNachher > 0;
}

// Die Adresse kommt aus dem Browser. In die Mail darf nur CueDesk selbst.
const ADRESSEN = ['https://app.cuedesk.de/', 'https://daucoder2001.github.io/cuedesk/'];
export function sichereAdresse(adresse: string | undefined): string | null {
  return ADRESSEN.find((a) => a === adresse) ?? null;
}

const einzeilig = (text: string) => text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
const alsHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function hinweisMail(vereinName: string, adresse: string | null, kennung: string) {
  const verein = einzeilig(vereinName);
  const zugang = 'Du hast jetzt Zugang zum Verein';
  const anmelden = 'Melde dich wie gewohnt mit deiner E-Mail-Adresse an.';
  const wechsel = 'Gehörst du zu mehreren Vereinen, wählst du den Verein oben in der Kopfzeile aus.';
  const fremd = 'Du kennst den Verein nicht? Dann kannst du diese Mail einfach löschen.';
  return {
    absender: kennung ? `CueDesk-${kennung.charAt(0).toUpperCase()}${kennung.slice(1).toLowerCase()}` : 'CueDesk',
    betreff: `${kennung ? `[${kennung}] ` : ''}Neuer Zugang bei CueDesk`,
    text: [
      ...(kennung ? ['Diese Mail kommt aus dem Test-System von CueDesk.', ''] : []),
      `${zugang} ${verein}. ${anmelden}`,
      ...(adresse ? ['', `Zu CueDesk: ${adresse}`] : []),
      '',
      wechsel,
      '',
      fremd
    ].join('\n'),
    html: [
      ...(kennung
        ? ['<p style="background:#fff3cd;color:#664d03;border:1px solid #ffe69c;border-radius:6px;padding:8px 12px;margin:0 0 16px">Diese Mail kommt aus dem <strong>Test-System</strong> von CueDesk.</p>']
        : []),
      '<h2>Neuer Zugang bei CueDesk</h2>',
      `<p>${zugang} <strong>${alsHtml(verein)}</strong>. ${anmelden}</p>`,
      ...(adresse ? [`<p><a href="${adresse}">Zu CueDesk</a></p>`] : []),
      `<p>${wechsel}</p>`,
      `<p style="color:#666;font-size:13px">${fremd}</p>`
    ].join('\n')
  };
}

export function kontoVorhandenText(mail: HinweisMail): string {
  const anfang = 'Zu dieser Adresse gibt es schon ein Konto. Die Rollen sind zugeordnet';
  if (mail === 'verschickt') return `${anfang}, eine Mail mit dem Hinweis ist unterwegs.`;
  if (mail === 'fehler') return `${anfang}, die Hinweis-Mail ließ sich aber nicht verschicken. Bitte sag selbst Bescheid.`;
  return `${anfang}, eine Mail wurde nicht verschickt.`;
}
