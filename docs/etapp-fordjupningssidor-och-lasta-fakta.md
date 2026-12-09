# Etappbeskrivning (utkast): fördjupningssidor och låsta fakta med källa

**Status: UTKAST, ej godkänd.** Skriven 2026-12-09 på produktägarens begäran, som underlag för beslut. Enligt [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md) implementeras ingen ny etapp utan godkänd beskrivning. **Placering: efter W-004 (Data Protection Foundation).** W-004 fortsätter enligt sin plan och påverkas inte av detta dokument.

Varje del är märkt:

- **[Observerat i kod]** läst i koden, inte körts.
- **[Verifierat med prov]** kört, utfallet finns i [kompatibilitetsprov/](kompatibilitetsprov/README.md).
- **[Föreslaget]** förslag, ej beslutat.

## 1. Mål

En författare kan skriva fördjupningar om det som nämns i manuset (organisationen The Order, staden Vattnadal), länka ett omnämnande i ett kapitel till rätt kort, och från sidans text **låsa en uppgift** (till exempel "Vid romanens början har The Order funnits i tio år.") med ett sparat **källcitat**. Uppgiften finns på ett ställe men syns på organisationskortet, på sidan och i manusgranskning. Författaren kan hoppa från uppgiften till källmeningen.

Fri text får förbli fri: ingen mening blir en uppgift om författaren inte låser den.

**Den här etappen är helt lokal.** Ingen AI-granskning, inga nya Codex-fält, inga nätverksanrop.

## 2. Utanför etappen

- AI-granskning mot låsta uppgifter ("uråldrig") och att avfärda en markering. Egen senare etapp, se avsnitt 9.
- Världsfakta och delning via Codex (avsnitt 2b och 10). Egen senare etapp.
- Mallen "Världsbok". Kan komma senare om den tillför något.
- Kartor, bilder och diagram på sidorna.
- Flera användare och serier. Serier ingår inte i boksäkerhetskopian idag **[Observerat i kod]**.

## 2b. Två slags fakta: bokens egna och världsfakta

**Förtydligande från produktägaren 2026-12-09.** Etappen måste hålla isär:

| | Bokens egna fakta | Världsfakta |
|---|---|---|
| Hör till | Boken (`book.facts`) | Världen i Codex, oberoende av bok och serie |
| Skapas | I Write, till exempel genom att låsa en uppgift från en fördjupningssida | Direkt i Codex, eller genom att författaren **uttryckligen** gör en uppgift från en sida till världsfakta |
| I boken | Själva uppgiften | En länk till en bestämd revision plus en läsbar kopia för offlinearbete |
| Ändra, kopiera eller radera boken | Följer boken | Lämnar världens uppgift **intakt** |
| Källstycket | Sparas i boken | Får förbli privat, följer inte med uppgiften |

- **Den första lokala etappen bygger bara vänstra kolumnen** **[Föreslaget]**: länkar, källankare och låsning av bokens egna fakta. Den skapar inga världsfakta och anropar inte Codex.
- Etappen får inte utformas så att en bokfakta *ser ut* som en världsfakta. Gränssnittet ska märka vilken sort en uppgift är, och att "Lås" betyder bokens egen uppgift.
- Att göra en bokfakta till världsfakta är ett **uttryckligt, separat val** (avsnitt 10), aldrig en bieffekt av att låsa.
- Att radera en bokfakta eller boken får aldrig radera en världsfakta. Det följer av att världsfakta ägs av Codex och att boken bara håller länk och kopia.
- Länken pekar på en bestämd revision. Kopian i boken är läsbar offline men är inte världens uppgift, och en senare revision i Codex ersätter inte kopian utan att författaren väljer det.

## 3. Författarens flöde

1. Författaren markerar "The Order" i ett kapitel och väljer *Länka till kort*. Korten väljs ur befintliga eller skapas.
2. Författaren skapar en fördjupningssida, skriver fri text med rubriker och länkar sidan till noll, ett eller flera kort. En sida om ett fördrag kan länkas till både The Order och Vattnadal. En manualsida utan kort fungerar likadant.
3. Sidor kan länka till andra sidor, och varje länk visar vägen tillbaka.
4. Författaren markerar en mening på sidan och väljer *Lås som uppgift*. Uppgiften kopplas till kortet och får ett källcitat.
5. Från organisationskortet i ett annat kapitel syns uppgiften. Ett klick leder till källmeningen på sidan.
6. Ändras eller tas källmeningen bort syns det på uppgiften (avsnitt 7). Uppgiften finns kvar.

## 4. Vad som kan återanvändas och vad som måste byggas

| Del | Status |
|---|---|
| Faktaobjekt med status, låsning, ersättning, `hidden_from_ai`, `confidence: unconfirmed` (`NarrativeFact.ts`) | **[Observerat i kod]** finns |
| Granskningskö med Lås/Avvisa, `ConsistencyGate` (`ConsistencyGate.ts`) | **[Observerat i kod]** finns |
| Omnämningsmatchning med alias och undantag (`entityTracking.ts`, `bibleMentions.ts`) | **[Observerat i kod]** finns |
| Rich text-redigerare för privata anteckningar (`EntityPrivateNotes.tsx`) | **[Observerat i kod]** finns, ska återanvändas |
| Ankare med förskjutning efter redigering (`placeholders.ts`: `diffEditRange`, `shiftPlaceholders`) | **[Observerat i kod]** finns, ska återanvändas men ankaret släpps när spannet skrivs över |
| Sidor, sidlänkar, omnämnande→kort, källankare på uppgift, tillbaka-navigering, källstatus, exportfilter | **[Föreslaget]** byggs |

## 5. Datamodell

**[Föreslaget]**, ej beslutat. Detta är en skiss.

- `pages[]`: `{id, title, html, entity_refs[], links[], created_at, updated_at}`. Fristående sidor med noll eller flera kort.
- `source_anchors[]`: `{id, page_id, quote, start, end, fact_id}`. Ankaret bor bredvid prosan, inte i den, och citatet sparas som text.
- Omnämningslänkar i kapitel: samma modell som `placeholders` (id + offset).
- Sidor, ankare och länkar är **författarmaterial**: privata, utan export och dolda för AI (avsnitt 8).
- Tre oberoende fält på uppgiften redan nu, även om bara det första används i etappen: **låst** (lokalt), **delad** (senare, per mottagare och revision), **tillåten för AI** (se `hidden_from_ai`). En enkel `shared`-flagga räcker inte om delning senare ska ange mottagare, revision och återkallelse.

### Lokal kortidentitet är inte Codex-identitet

- `entity_ref` är idag `slugify(namn)` **[Observerat i kod]** (`ids.ts`, `BookSchema.ts: entityRefFromLabel`). Det är en lokal nyckel härledd från namnet vid skapandet. Omdöpning ändrar bara `entity_label`, inte nyckeln.
- Följder **[Observerat i kod]**: (a) två kort med samma namn ger samma nyckel och är samma kort (också "Åsa" och "Asa", eftersom diakritiska tecken tas bort); (b) extraktionen härleder nyckeln ur namnet på nytt (`extractFacts.ts`), så ett nytt kort med det gamla namnet efter en omdöpning kan hamna på den gamla nyckeln; (c) nyckeln är inte en stabil identitet mellan böcker eller mot Codex.
- **[Föreslaget]** Sidor och ankare länkar via `entity_ref` lokalt, men ingen kod får anta att nyckeln är en Codex-identitet. En framtida Codex-koppling ska ha en separat kopplingstabell (jämför `codex_links` i [etapp-koppla-karaktar-fran-codex.md](etapp-koppla-karaktar-fran-codex.md)).
- **[Föreslaget]** Förutsättningsprov före bygge: skapa två kort med samma namn och ett kort som döps om, och dokumentera vad som händer med länk och uppgift. Om det visar sig vilseleda författaren ska vi besluta om eget kortid (UUID) som en separat föregående etapp.

### Sammanslagning

`mergeEntities` ersätter men raderar aldrig uppgifter och flyttar sidotabellerna **[Observerat i kod]**. **[Föreslaget]**: sidor och ankare på de sammanslagna korten flyttas till det överlevande kortet. En uppgift som ersätts behåller sitt källankare. Författaren ser i sammanslagningsdialogen att sidlänkar flyttas, och inget tas bort om kortet raderas (`deleteEntity`): sidan blir en sida utan kort.

## 6. Lagring och kompatibilitet

**[Verifierat med prov]**, v1.0.323 (se [kompatibilitetsprov/README.md](kompatibilitetsprov/README.md)):

1. **Tyst förlust.** En bok med okända fält (`pages`, `source_anchor`) som öppnas och sparas i den utgivna äldre versionen förlorar fälten. Fälten är borta redan när boken öppnas, utan felmeddelande. Orsaken är att `BookSchema` tar bort okända nycklar **[Observerat i kod]**. En höjd formatversion *inne i bokraden* skyddar alltså inte, eftersom den äldre läsaren inte kontrollerar den.
2. **Skydd som fungerar.** När databasen `storybook-ai` har öppnats av en nyare version (högre IndexedDB-version) **vägras** den äldre versionen med `VersionError` vid både läsning och sparning. Inget skrivs över.
3. Säkerhetskopior har redan en egen spärr: en nyare kopia avvisas med "newer-format" i äldre version **[Observerat i kod]**, v1.0.323 har samma kontroll.

**Förslag till lagring [Föreslaget]**, två alternativ som beslutas efter beskrivningen:

| | A. Höj IndexedDB-versionen och lägg sidor i egen lagringsyta | B. Behåll IndexedDB-versionen, lägg sidor i separat databas |
|---|---|---|
| Äldre Write | Kan inte öppna något alls (`VersionError`). Författaren hindras, men inget skrivs över. | Öppnar böcker som vanligt men ser inga sidor. Sparar den en bok rörs sidorna inte. Uppgiftens text finns kvar, bara källankaret kan saknas. |
| Risk | Låser ut en författare som återgår till äldre version tills hen uppdaterar. Behöver tydligt meddelande. Svår att backa. | Sidor och bok kan komma ur synk (bok raderad i äldre version, sidor kvar). Kräver städning. |
| Skydd av original | Starkt | Medel |

Jag **rekommenderar A** om vi vill förhindra tyst förlust till varje pris, men detta är ett produktbeslut. Oavsett val:

- Nya fält är valfria med default, så gamla böcker öppnas oförändrade.
- Sidorna ingår i den privata bokbackupen (`book`) och återställs med länkar och låsta uppgifter. Ordinarie manusexport undantar dem.
- Backup-formatet höjs (3) så att äldre version avvisar en kopia med sidor ("newer-format") i stället för att öppna den utan dem.

**Att verifiera efter bygget [Föreslaget]:** offline-omstart, rundtur backup→återställning (sidor, länkar, ankare, låsta uppgifter), gammal bok utan nya fält, bok med skadad sidpost (ska aldrig radera boken), och att `chapter.prose` aldrig ändras av sidfunktionerna.

## 7. Vad användaren ser när källan ändras

**[Föreslaget]**, ankaret reparerar sig med `diffEditRange` där det går:

| Händelse | Uppgiften | Användaren ser |
|---|---|---|
| Texten före ankaret ändras | Oförändrad | Hoppet leder till rätt mening |
| Källmeningen ändras en aning | Oförändrad | Märket "Källan har ändrats" med det sparade citatet bredvid dagens text |
| Källmeningen skrivs över eller tas bort | **Finns kvar** | Märket "Källan saknas" med det sparade citatet. Valen: *Länka om*, *Behåll utan källa*, *Arkivera uppgiften* |
| Stycket flyttas | Oförändrad | Ankaret följer med om spannet överlever. Annars "Källan saknas" |
| Sidan raderas | Finns kvar | "Källsidan är borttagen" med citatet |

Uppgiften raderas aldrig automatiskt (samma regel som i `NarrativeFact`).

## 8. Integritet och AI

- Sidor och källankare är **dolda för AI som standard** och ligger utanför novellexporten. Orden "The Order" i romantexten är oförändrade.
- **Gränsfallet:** när en uppgift låses från en privat sida är **både uppgiften och källcitatet skyddade** tills författaren väljer annat. Uppgiften skapas därför med `hidden_from_ai: true`.
- Författaren kan senare tillåta AI att använda *just uppgiften* och behålla resten av sidan privat. Källcitatet och sidan följer inte med.
- Sidor matas aldrig till prompter, faktaextraktion eller Codex-delning **[Föreslaget]**. Bevisas med test och mutationskontroll av skyddsreglerna.

## 9. Senare etapp: AI-granskning

Utanför den lokala etappen **[Föreslaget]**:

- Granskningen jämför manusets formuleringar mot låsta uppgifter som författaren tillåtit för AI.
- En **avsiktlig lögn i dialogen ändrar inte världens fakta.** Om en ledare kallar The Order "uråldrig" kan författaren behålla repliken och avfärda just den markeringen. Den låsta uppgiften om organisationens ålder gäller fortfarande i resten av boken.
- Befintligt stöd som kan återanvändas: `confidence: unconfirmed` + `claimed_by_*` för opålitlig berättare **[Observerat i kod]**. Hur avfärdandet lagras (per markering, per mening, per uppgift) är ett öppet beslut. Jag har inte läst hur granskningen jämför enskilda formuleringar.

## 10. Senare etapp: delning via Codex

**[Föreslaget]**, ingen kod eller API-anrop i den lokala etappen.

Tre oberoende beslut, aldrig ihopslagna:

1. **Låsa** en uppgift (lokalt i Write, bokens egen fakta).
2. **Göra den till världsfakta / dela** (Codex): uttryckligt val. Världsfakta ägs av världen, inte av boken, och delning anger mottagare, revision och återkallelse.
3. **Tillåta AI** att använda uppgiften.

Två vägar till världsfakta, båda uttryckliga: skapa den direkt i Codex, eller låt författaren göra en uppgift från en fördjupningssida till världsfakta. Boken länkar sedan till en bestämd revision och sparar en läsbar kopia. Källstycket stannar privat i boken om författaren inte väljer annat. Etappen behöver ett eget kontrakt för världsfakta i Codex (identitet, revision, återkallelse, vad som händer vid radering), och det finns inte idag.

Codex stöder idag delning av valda karaktärsrevisioner. Organisationer, enstaka uppgifter och källlänkar är föreslagen utveckling. Ett framtida kontrakt behöver bland annat mottagare, revision, återkallelse och Codex-identitet för kortet (se avsnitt 5). Det kräver ett separat godkänt kontrakt och en egen etappbeskrivning.

## 11. Förstaprov (acceptans)

Automatiseras som Playwright mot fake-servern, med syntetisk data:

1. Öppna en kopia av en befintlig bok.
2. Länka omnämnandet av The Order till organisationskortet.
3. Skriv fördjupningen och lås tioårsuppgiften.
4. Starta om offline.
5. Öppna organisationskortet från ett annat kapitel, se uppgiften och hoppa till rätt källmening.
6. Ändra meningen: uppgiften finns kvar och visar "Källan har ändrats".
7. Ta bort meningen: uppgiften finns kvar och visar "Källan saknas" med citatet.
8. Exportera manuset: varken sidor eller citat finns med, "The Order" finns i prosan.
9. Skapa privat backup, återställ: sidor, länkar och uppgift är tillbaka.
10. Kontrollera att uppgiften inte når en AI-prompt (fake-serverns `authorizations` och inspekterade förfrågningar).

AI-granskningen med "uråldrig" testas separat i sin egen etapp.

## 12. Beslut som krävs innan något byggs

1. **Lagring:** A (höj IndexedDB-versionen) eller B (separat databas), se avsnitt 6.
2. **Kortidentitet:** räcker `slugify`-nyckeln för lokala länkar, eller ska ett eget stabilt kort-id införas först (avsnitt 5)?
3. **Placering:** först efter att W-004:s återstående delar är klara. Behöver produktägarens bekräftelse.
4. **Källcitat:** vilken längd och vilka skyddsregler (avsnitt 8)?
5. **Ankarreparation:** räcker prefix/suffix-reparation (`diffEditRange`) eller krävs mer?
6. **Ordval i gränssnittet:** "fördjupningssida", "låst uppgift", "källa". Märkningen måste skilja "bokens uppgift" från "världsfakta".
7. **Bokfakta kontra världsfakta:** bekräfta att etappen bara bygger bokens egna fakta (avsnitt 2b) och att världsfakta hör till en senare etapp med eget kontrakt.

## 13. Begränsningar i underlaget

- Slutsatserna i avsnitt 4–5 bygger på läst kod. Själva markera-och-länka-gesten i editorn och UI-detaljerna i BiblePanel har jag inte läst.
- Proverna i avsnitt 6 körs mot v1.0.323 med ett syntetiskt faktum. Hur den äldre appen *visar* `VersionError` för användaren är inte provat.
- Proven bevisar inget om Write 2.0 eller en framtida kodbas.
