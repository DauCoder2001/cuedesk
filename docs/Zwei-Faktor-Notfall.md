# Zwei-Faktor-Anmeldung: Gerät verloren

Die Konsole verlangt einen Code aus der Authenticator-App (seit 0.30.0). Alles
andere in CueDesk geht auch ohne.

## Ein anderes Gerät ist noch da

1. In CueDesk **Mein Konto** öffnen, mit dem Code des anderen Geräts bestätigen.
2. Beim verlorenen Gerät **Entfernen** klicken.
3. Mit **Gerät hinzufügen…** ein neues einrichten.

**Gleicht die App ihre Einträge ab** (etwa Google Authenticator mit
Google-Konto), liegen alle Einträge auch auf dem verlorenen Gerät. Dann reicht
das Entfernen eines Eintrags nicht: neue Einträge einrichten und danach alle
alten entfernen. Vorher das verlorene Gerät aus dem Google-Konto abmelden, sonst
bekommt es die neuen Einträge ebenfalls.

## Kein Gerät mehr da

Nur wer ins Supabase-Dashboard kommt, kann den zweiten Faktor zurücksetzen. Das
Dashboard ist selbst mit Zwei-Faktor-Anmeldung geschützt.

1. Im Dashboard das Projekt von app.cuedesk.de öffnen, dann den **SQL Editor**.
2. Mit der eigenen E-Mail-Adresse ausführen:

   ```sql
   delete from auth.mfa_factors
    where user_id = (select id from auth.users where email = '<DEINE E-MAIL-ADRESSE>');
   ```

3. In CueDesk ab- und wieder anmelden, die **Konsole** öffnen und **sofort** neu
   einrichten: Bis dahin schützt nur die normale Anmeldung. Wer sich in dieser
   Zeit mit dem Konto anmeldet, könnte ein eigenes Gerät einrichten.

Hat ein anderer das Gerät, zusätzlich das Passwort ändern.
