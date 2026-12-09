# Etappbeskrivning (utkast): fördjupningssidor och låsta fakta med källa

**Status: UTKAST, ej godkänd.** Skriven 2026-12-09 på produktägarens begäran, som underlag för beslut. Uppdaterad samma dag med produktägarens beslut 1–5 (markerade **[Beslutat]**).

**Kodbas [Beslutat]:** etappen hör till det nya Write (Write 2.0, repot `kaampi/write2`), eftersom den hör ihop med Codex 2.0. Den byggs **inte** i den utgivna Write 1.x (`kaampi/Write`). Allt i detta dokument är provat och läst mot v1.0.323/1.0.326 i Write 1.x; `write2` är en import av v1.0.323 (`3d95eda`) och har samma lagringskod **[Observerat i kod]**. Följderna för lagring står i avsnitt 6. Enligt [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md) implementeras ingen ny etapp utan godkänd beskrivning. **Placering: efter W-004 (Data Protection Foundation).** W-004 fortsätter enligt sin plan och påverkas inte av detta dokument.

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

**[Beslutat]** Ett beständigt, namnoavhängigt kort-ID införs **före** beständiga länkar. Skälen: `Åsa` och `Asa` får samma `entity_ref`, och ett UUID enbart på Codex-länken löser inte fallet för ett kort som alltid stannar i Write.

- **[Observerat i kod]** `entity_ref` är idag `slugify(namn)` (`ids.ts`, `BookSchema.ts: entityRefFromLabel`), en lokal nyckel härledd från namnet vid skapandet. Omdöpning ändrar bara `entity_label`. Följder: (a) två kort med samma namn är samma kort (också "Åsa"/"Asa", eftersom diakritiska tecken tas bort); (b) extraktionen härleder nyckeln ur namnet på nytt (`extractFacts.ts`), så ett nytt kort med ett gammalt namn efter en omdöpning kan hamna på den gamla nyckeln; (c) nyckeln är ingen stabil identitet mellan böcker eller mot Codex.
- **[Föreslaget]** Ett kortregister i boken: `{card_id (UUID), legacy_refs[], label}`. Uppgifter, sidor, länkar och ankare pekar på `card_id`. Befintliga `entity_ref` behålls som **äldre referenser** (`legacy_refs`) så att gamla böcker, säkerhetskopior och Story Bible fungerar oförändrade, och så att extraktionen kan slå upp rätt kort.
- **[Föreslaget]** Samma lokala identitet är utgångspunkten för en eventuell senare Codex-koppling. Codex-identiteten är en separat kopplingstabell (jämför `codex_links` i [etapp-koppla-karaktar-fran-codex.md](etapp-koppla-karaktar-fran-codex.md)) som pekar på `card_id`. Ingen kod får anta att `entity_ref` eller `card_id` är en Codex-identitet.
- **[Föreslaget] Samordning med W-004:** kort-ID-beslutet tas tillsammans med W-004:s genomgång av namnkollisioner och sammanslagning, så att en och samma identitet används för lokala länkar, fakta och senare Codex-koppling. Det är en **egen föregående etapp** med eget kompatibilitetsprov (samma databasversionshöjning, se avsnitt 6). Den här etappen byggs inte före den.
- **[Föreslaget] Redan sammanförda personer.** Om äldre data redan har sammanfört två personer under samma `entity_ref` ska migreringen **inte gissa**. Varje uppgift bär sin egen `entity_label` **[Observerat i kod]**, så olika etiketter under samma nyckel går att upptäcka (att de faktiskt förekommer ihop är inte provat). Då visas kortet som "Kan vara två kort" och författaren väljer vilka uppgifter som hör till vilket kort, eller behåller dem ihop. Tills författaren valt förblir allt som det var.
- **[Föreslaget]** Förutsättningsprov före bygget: två kort med samma namn, ett omdöpt kort, och sammanslagning, med dokumenterat utfall för länk och uppgift.

### Sammanslagning

`mergeEntities` ersätter men raderar aldrig uppgifter och flyttar sidotabellerna **[Observerat i kod]**. **[Föreslaget]**: sidor och ankare på de sammanslagna korten flyttas till det överlevande kortet. En uppgift som ersätts behåller sitt källankare. Författaren ser i sammanslagningsdialogen att sidlänkar flyttas, och inget tas bort om kortet raderas (`deleteEntity`): sidan blir en sida utan kort.

## 6. Lagring och kompatibilitet

**[Verifierat med prov]**, v1.0.323 (se [kompatibilitetsprov/README.md](kompatibilitetsprov/README.md)):

1. **Tyst förlust.** En bok med okända fält (`pages`, `source_anchor`) som öppnas och sparas i den utgivna äldre versionen förlorar fälten. Fälten är borta redan när boken öppnas, utan felmeddelande. Orsaken är att `BookSchema` tar bort okända nycklar **[Observerat i kod]**. En höjd formatversion *inne i bokraden* skyddar alltså inte, eftersom den äldre läsaren inte kontrollerar den.
2. **Skydd som fungerar.** När databasen `storybook-ai` har öppnats av en nyare version (högre IndexedDB-version) **vägras** den äldre versionen med `VersionError` vid både läsning och sparning. Inget skrivs över.
3. Säkerhetskopior har redan en egen spärr: en nyare kopia avvisas med "newer-format" i äldre version **[Observerat i kod]**, v1.0.323 har samma kontroll.

**[Beslutat] Lagring: höjd IndexedDB-version, gemensam databas.** Produktägaren accepterar att v1.0.323 (och äldre) inte kan öppna någon bok i en uppgraderad profil. Sidor, länkar, ankare och fakta sparas i samma databas som boken, så att de hålls samman vid sparning och återställning. Alternativet med separat databas valdes bort.

**[Verifierat med prov]** profilprov mot v1.0.323 i en disponibel webbprofil (se [kompatibilitetsprov/README.md](kompatibilitetsprov/README.md)). Det här är vad användaren faktiskt ser i den äldre appen efter uppgradering:

- **Bokhyllan är tom** och visar "No manuscripts yet. A title is enough to start." Det ser ut som att böckerna är borta, men de finns kvar i databasen.
- Att skriva en ny titel ger **ingen bok och inget felmeddelande**.
- Import av en backup visar bara webbläsarens råa text *"The requested version (3) is less than the existing version (4)."*
- En backup tagen före uppgraderingen (format 2) **återställs i en ren v1.0.323-profil** och boken syns.
- En backup med sidor och **format 3** avvisas av v1.0.323 med "This backup is from a newer kaampi Write. Update the app, then try again." Kontrollen med samma innehåll i **format 2** importerades utan varning och utan sidor. Backupformatet måste därför höjas.

**Gäller i Write 2.0 bara om kodbasen har egen identitet [Föreslaget].** `write2` har idag **samma** databasnamn (`storybook-ai`, version 3) och samma appidentitet (`se.ocedo.storybookai`) som Write 1.x **[Observerat i kod]**. Då delar en Write 2.0-installation profil med utgivna Write, och en höjd databasversion skulle drabba allmänhetens installation (tom bokhylla enligt provet). Därför gäller:

- Write 2.0 ska ha **egen appidentitet och egen databas** innan databasversionen höjs (väntande beslut om Write Dev: egen identifierare, eget namn och eget deep-link-schema). Då blir lockout-beteendet i Write 1.x inte aktuellt, och böcker rörs inte av Write 2.0 om inte författaren uttryckligen importerar dem.
- Hur en bok flyttas från Write 1.x till Write 2.0 (backup/import, inte delad profil) behöver en egen beskrivning. Det är då samma backupformat 3-spärr som skyddar.
- Om Write 2.0 trots det delar profil med Write 1.x gäller konsekvensen och åtgärderna nedan oförändrat.

**Konsekvens [Föreslaget]:** skyddet mot förlust är verkligt, men upplevelsen i den äldre appen är vilseledande, och den äldre appen går inte att ändra. Det måste hanteras av den nya versionen och av kommunikationen:

1. **Säkerhetskopia före uppgradering.** Första gången den nya versionen höjer databasen kräver den att författaren först har en aktuell privat backup (eller erbjuder att skapa en för alla böcker) och säger tydligt att äldre versioner därefter inte kan öppna böckerna. Ingen höjning sker innan det är bekräftat. Boksäkerhetskopior har formatet 3.
2. **Ingen automatisk nedgradering.** Databasen kan inte sänkas. Återgång till äldre version sker genom att återställa backupen i en ren profil (provat med v1.0.323).
3. **Versionsanteckning** (CHANGELOG och appens uppdateringsmeddelande) som säger att äldre versioner visar en tom bokhylla men att böckerna är oskadda.
4. **Provkrav före aktivering (kvarstår):** (a) samma profilprov mot den **installerade Tauri-appen** v1.0.323 (provet ovan är webbläsarprofilen, och WebView kan visa fel på annat sätt); (b) att migreringen och backupen fungerar på en kopia av en riktig bok i en disponibel profil.

Oavsett:

- Nya fält är valfria med default, så gamla böcker öppnas oförändrade av den nya versionen.
- Sidorna ingår i den privata bokbackupen (`book`) och återställs med länkar och låsta uppgifter. Ordinarie manusexport undantar dem.

**Att verifiera efter bygget [Föreslaget]:** offline-omstart, rundtur backup→återställning (sidor, länkar, ankare, låsta uppgifter), gammal bok utan nya fält, bok med skadad sidpost (ska aldrig radera boken), och att `chapter.prose` aldrig ändras av sidfunktionerna.

## 7. Källcitat och vad användaren ser när källan ändras

**[Beslutat]** Första versionen:

- **Källcitat:** bara den text författaren markerade, **upp till 500 tecken** (föreslaget produktval). Vid längre markering väljer författaren ett kortare utdrag, så att det sparade citatet är exakt det som godkändes. Citatet förblir **privat** även om författaren senare tillåter AI att använda själva uppgiften.
- **Ankarreparation:** befintlig positionsjustering (`diffEditRange`) används bara när ändringen **entydigt** ligger före eller efter markeringen. En följbar redigering inne i själva meningen visar *Källan har ändrats* tillsammans med originalcitatet. Om texten tas bort eller flyttas så att platsen blir osäker visas *Källan saknas* och författaren kan länka om. **Ett likadant citat på en annan plats räcker inte för automatisk omkoppling.** Hellre en begäran om omlänkning än en säkert framställd fel källa.

| Händelse | Uppgiften | Användaren ser |
|---|---|---|
| Ändring entydigt före eller efter markeringen | Oförändrad | Hoppet leder till rätt mening |
| Redigering inne i meningen, följbar | Oförändrad | *Källan har ändrats* med originalcitatet bredvid dagens text |
| Meningen skrivs över eller tas bort | **Finns kvar** | *Källan saknas* med det sparade citatet. Val: *Länka om*, *Behåll utan källa*, *Arkivera uppgiften* |
| Stycket flyttas, platsen osäker | Oförändrad | *Källan saknas* och begäran att länka om. Ingen automatisk omkoppling |
| Samma mening finns på två ställen och originalet tas bort | **Finns kvar** | *Källan saknas*. Dubbletten används **inte** automatiskt |
| Sidan raderas | Finns kvar | "Källsidan är borttagen" med citatet |

Uppgiften raderas aldrig automatiskt (samma regel som i `NarrativeFact`).

## 8. Integritet och AI

- Sidor och källankare är **dolda för AI som standard** och ligger utanför novellexporten. Orden "The Order" i romantexten är oförändrade.
- **Gränsfallet:** när en uppgift låses från en privat sida är **både uppgiften och källcitatet skyddade** tills författaren väljer annat. Uppgiften skapas därför med `hidden_from_ai: true`.
- Författaren kan senare tillåta AI att använda *just uppgiften* och behålla resten av sidan privat. **Källcitatet och sidan förblir privata** och följer inte med.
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
7b. **Dubblettfall:** samma mening finns på två ställen i boken. Lås uppgiften från den ena, ta bort originalet. Uppgiften finns kvar och visar *Källan saknas*, och den kvarvarande dubbletten används inte automatiskt som källa.
8. Exportera manuset: varken sidor eller citat finns med, "The Order" finns i prosan.
9. Skapa privat backup, återställ (och kontrollera att en backup med sidor har formatet 3 och avvisas av äldre version): sidor, länkar och uppgift är tillbaka.
10. Kontrollera att uppgiften inte når en AI-prompt (fake-serverns `authorizations` och inspekterade förfrågningar).

AI-granskningen med "uråldrig" testas separat i sin egen etapp.

## 12. Beslut

**Beslutade av produktägaren 2026-12-09**

1. **Lagring:** höjd IndexedDB-version, gemensam databas (avsnitt 6). Konsekvensen att v1.0.323 inte kan öppna några böcker i en uppgraderad profil är accepterad.
2. **Kortidentitet:** beständigt, namnoavhängigt kort-ID före beständiga länkar, samordnat med W-004. Äldre referenser behålls. Redan sammanförda personer kräver författarens val (avsnitt 5).
3. **Omfattning:** etappen bygger bokens egna fakta, åtkomliga från hela boken med hänvisning till källan. Världsfakta hör hemma i Codex och kräver ett eget framtida kontrakt (avsnitt 2b och 10). Codex-arbetet har ingen beslutad plats som "steg 2" i Write.
4. **Placering, citat, ankare:** efter W-004. Citat upp till 500 tecken, privat. Ankarreparation enligt avsnitt 7, med dubblettfallet som acceptansprov.

5. **Kodbas:** det nya Write (Write 2.0, `kaampi/write2`), inte utgivna Write 1.x, eftersom etappen hör ihop med Codex 2.0.

**Kvarstår innan aktivering**

- Egen appidentitet och egen databas för Write 2.0 före databasversionshöjningen (avsnitt 6). Kräver beslut om Write Dev-profilen och vem som öppnar PR i `write2`.

- Profilprov mot den **installerade** Tauri-appen v1.0.323 (avsnitt 6, punkt 4a).
- Prov på en kopia av en riktig bok i en disponibel profil (punkt 4b).
- Utformning av migreringsdialogen "säkerhetskopiera först" (punkt 1).
- Kort-ID-etappens egen beskrivning och prov, samordnad med W-004 (avsnitt 5).
- Ordval i gränssnittet. Märkningen måste skilja "bokens uppgift" från "världsfakta".

## 13. Begränsningar i underlaget

- Slutsatserna i avsnitt 4–5 bygger på läst kod. Själva markera-och-länka-gesten i editorn och UI-detaljerna i BiblePanel har jag inte läst.
- Proverna i avsnitt 6 körs mot v1.0.323 byggd från taggen, i en webbläsarprofil (Chromium via Playwright) med syntetisk data. Den **installerade** Tauri-appen är inte provad. Där kan WebView visa felet på annat sätt.
- Proven bevisar inget om Write 2.0 eller en framtida kodbas.
