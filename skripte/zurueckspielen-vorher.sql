-- Vor dem Zurueckspielen einer Sicherung in eine LEERE Datenbank
-- (docs/Sicherung-zurueckspielen.md; Workflow "Sicherung pruefen").
--
-- Neue Supabase-Projekte geben anon und authenticated automatisch Rechte an
-- jeder neuen Tabelle und Funktion. Der Auszug enthaelt nur die gewollten
-- Rechte; ohne diese Zeilen kaemen die automatischen dazu, und Funktionen
-- waeren ohne Anmeldung aufrufbar, die es nicht sein duerfen.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
