# Kompatibilitetsprov: äldre Write läser och sparar nyare data

Två engångsprov (inte en del av ordinarie testkörning) som körs mot en **utgiven äldre version**.
Underlag för etappbeskrivningen [`../etapp-fordjupningssidor-och-lasta-fakta.md`](../etapp-fordjupningssidor-och-lasta-fakta.md).
Bara syntetisk data. Inga riktiga böcker, nycklar eller installationer berörs.

## Körning (verifierat 2026-12-09 mot tagg `v1.0.323`)

```bash
git worktree add /tmp/oldwrite v1.0.323
cd /tmp/oldwrite && ln -s <sökväg-till-node_modules> node_modules
mkdir -p tests/compat
cp <repo>/docs/kompatibilitetsprov/forward-compat.probe.ts tests/compat/forward-compat.test.ts
cp <repo>/docs/kompatibilitetsprov/idb-version.probe.ts    tests/compat/idb-version.test.ts
npx vitest run tests/compat --reporter=verbose
```

Proven skriver sina slutsatser med `console.log` (`OPEN keys…`, `AFTER SAVE…`, `OLD READER AFTER BUMP…`).

## Resultat

| Prov | Vad det visar | Utfall i v1.0.323 |
|---|---|---|
| `forward-compat` | Bok med okända fält (`pages`, `page_format_version`, `source_anchor` på ett faktum) öppnas och sparas | Fälten är borta redan vid **öppning** och även i raden efter **sparning**. Tyst förlust, inget fel. |
| `idb-version` | Databasen `storybook-ai` har öppnats av en nyare version med högre IndexedDB-version | Äldre läsaren **vägras**: `VersionError` vid både läsning och sparning. Inget skrivs över. |

## Profilprov i webbläsare (2026-12-09, v1.0.323 byggd från taggen)

`profile-upgrade.probe.cjs` (Playwright, tre disponibla profiler, bara syntetisk data). Förutsätter att den äldre versionen är byggd och serveras på `http://localhost:4399/` (`npm run build && npx vite preview --port 4399`) och att sökvägen till `manuscriptBackup.ts` i skriptet pekar på den äldre arbetskopian.

| Prov | Utfall i v1.0.323 |
|---|---|
| Profil med databasen höjd till version 4, äldre appen öppnas | Bokhyllan visar **"No manuscripts yet. A title is enough to start."**. Boken finns kvar i databasen men syns inte. Ingen varning. |
| Samma profil, författaren skriver en ny boktitel | Ingenting händer. Ingen bok skapas och inget felmeddelande visas. |
| Samma profil, import av en backup | Enda meddelandet är den råa webbläsarfelmeddelandet *"The requested version (3) is less than the existing version (4)."* Backupen importeras inte. |
| Ren profil, backup tagen före uppgraderingen (format 2) | Återställs utan problem, boken syns i bokhyllan. |
| Ren profil, backup med sidor och **format 3** | Avvisas med *"This backup is from a newer kaampi Write. Update the app, then try again."* Inget sparas. |
| Kontroll: samma backup med sidor men **format 2** (ingen höjning) | Importeras **utan varning**, sidorna är borta ur raden. Därför måste backupformatet höjas. |
