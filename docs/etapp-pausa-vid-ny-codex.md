# Etappbeskrivning (utkast): pausa väntande överföring när Codex-identiteten inte stämmer

**Status: GODKÄND från Codex-sidan för Write 2.0 (2026-12-09), med verifierbar serveridentitet som leveranskrav.** Skriven 2026-12-09 efter WCG-02-provet och produktägarens beslut. Appändringen hör hemma i `kaampi/write2`. Se avsnitt 11 för vad som är byggt. Enligt [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md) implementeras ingen ny Codex-etapp utan godkänd beskrivning. Hör till W-004 (Data Protection Foundation).

Märkning: **[Beslutat]** av produktägaren, **[Observerat i kod]** eller **[Verifierat med prov]** i Write, **[Observerat hos Codex]** läst i Codex2 (commit `9153a54`), **[Föreslaget]** ej beslutat.

## 1. Beslut och mål

**[Beslutat]**
- Om en väntande ändring inte kan bevisas gå till den Codex där den godkändes ska den **pausas och behållas i boken**.
- Författaren ska **kunna fortsätta skriva** under tiden.
- Föreslagen text i Write: *"Överföringen av Anna är pausad. Återanslut till den Codex där du godkände överföringen."* (Anna är ett exempel; för en manuskriptöverföring står manusets titel.)
- En väntande ändring tas **bara bort om författaren själv väljer att avbryta den**. Det gäller även äldre köposter där Codex-identiteten saknas.
- Att skicka till en annan Codex kräver en **ny förhandsvisning och ett nytt godkännande**.

## 2. Nuläget

- **[Verifierat med prov]** `tests/persistence/core-server-switch.test.ts` (WCG-02): en väntande publicering, ett väntande återkallande och en väntande privat backup går till den adress som är satt när de skickas, inte den de godkändes för. Byts adressen mitt i en sändning delas samma flush mellan två instanser. Rättigheter från Core (`reconcile`) adopteras utan att Write vet vilken instans de kommer från.
- **[Observerat i kod]** Köposterna har inget fält för destination. Adressen läses av `getCoreUrl()` vid sändtillfället. Autentiseringsuppgifterna ligger i den inbyggda bryggan (Rust), inte i webbvyn.
- **[Observerat hos Codex]** `GET /v2/capabilities` ger ett publikt `installationId` som identifierar **Write-installationen** som fått en rättighet. I det aktuella v2-kontraktet och integrationsunderlaget finns **inget separat, verifierbart ID för vilken Codex-instans som svarar**. Varken `installationId` eller serveradressen ensam räcker för båda kontrollerna.

## 3. Två identiteter per väntande ändring

**[Föreslaget]** (Codex förslag, som jag stödjer) Varje väntande ändring binds vid godkännandet till:

1. **Codex-instansen:** fingeravtryck av en **beständig publik servernyckel** som Write sparar vid parkopplingen.
2. **Den behöriga Write-installationen:** `installationId` från `/v2/capabilities`.

Codex måste kunna **bevisa att den har motsvarande privata nyckel innan Write lämnar ut sin inloggningsnyckel, hämtar rättigheter eller skickar bokdata**. Det är ett **tillägg som Codex behöver göra**. Kontrollen måste ligga i den inbyggda bryggan, eftersom nycklarna aldrig lämnar den.

## 4. Vad författaren upplever

| Vad Write upptäcker | Vad författaren upplever |
|---|---|
| Codex är avstängd | Ändringen väntar. Boken går att använda offline. |
| Codex-identiteten är okänd eller har ändrats, eller en annan Write-installation är parkopplad | Ändringen **pausas** och behålls. Författaren kan återansluta till den ursprungliga parkopplingen. Att skicka till en annan Codex kräver ny förhandsvisning och nytt godkännande. |
| Båda identiteterna stämmer, men läsrätten till revisionen har återkallats | Write stoppar nya hämtningar av revisionen. Den redan sparade offlinekopian finns kvar i boken. |

Författaren kan skriva vidare i alla tre fallen, och inget i en pausad kö blockerar sparning (lokal sparning är redan förstahandsvägen **[Observerat i kod]**: `BookRepository.save` skriver lokalt först och fångar köfel).

## 5. Äldre köposter (utan Codex-identitet)

**[Beslutat]** De tas inte bort. **[Föreslaget]** De behandlas som pausade tills författaren väljer:
- *Behåll och bekräfta*: Write visar den Codex som svarar nu (med sitt fingeravtryck, när Codex kan ge ett) och författaren bekräftar att det är rätt. Först då binds posten och skickas. Det är en ny förhandsvisning och ett nytt godkännande.
- *Avbryt överföringen*: posten tas bort, efter bekräftelse.

Jag har inte provat hur en äldre Write hanterar extra fält i köposterna. Raderna i köerna läses utan schema, men `setReaders` i delningskön skriver om raden utan okända fält **[Observerat i kod]**, så en bindning kan tappas i en äldre version. Det är säkert (posten blir då en "äldre post" och pausas), men det ska provas före bygge.

## 6. Vad som ska göras i Write

**[Föreslaget]**
1. **Köposter bär bindningen** (`codexFingerprint`, `writeInstallationId`, och adressen som ledtråd). Sätts när författaren godkänner.
2. **Kontroll före varje sändning**, inte bara före flushen, så att en flush aldrig delas mellan instanser. Vid avvikelse pausas posten och resten av den instansens kö väntar.
3. **`reconcile`** adopterar bara rättigheter från den bundna, verifierade instansen.
4. **Parkoppling** sparar servernyckelns fingeravtryck och visar det för författaren.
5. **Pausad-status** i gränssnittet med texten ovan (sv, en, nb) och valen *Återanslut*, *Skicka till annan Codex (ny förhandsvisning)*, *Avbryt överföringen*.
6. **Prov:** de fem `it.fails`-proven i WCG-02-filen ska bli gröna, plus nya prov för samma adress men annan Codex, äldre post, återkallad rättighet och avbruten överföring. Kontrollen i Rust-bryggan provas med Rust-prov.

**Vilken kodbas [Föreslaget]:** Write 2.0 (`write2`), eftersom det hör ihop med Codex 2.0 och Codex v2:s `capabilities`. Write 1.x talar Codex v1 och rörs inte.

## 7. Delsteg som kan göras innan Codex har servernyckeln

**[Föreslaget, kräver ert godkännande]** Binda posten till **adressen** vid godkännandet och pausa när adressen ändras. Det täcker byte av adress (WCG-02:s fyra fall) men **inte** att en annan Codex svarar på samma adress. Risker: samma Codex nås via olika adresser (namn kontra IP) och pausas då i onödan, och det ger ett falskt lugn om det beskrivs som "verifierat". Jag föreslår att det inte släpps som ensam lösning, om det alls görs.

## 8. Vad som behövs från Codex

1. En beständig publik servernyckel, och ett sätt att bevisa innehav av den privata nyckeln (utmaning och svar) **före** nyckelutlämning, rättighetsläsning eller dataöverföring.
2. Hur nyckeln hanteras vid ominstallation eller nyckelbyte, och vad Write ska göra då. Förslag: identiteten har ändrats, ändringen pausas, och författaren återansluter eller godkänner om.
3. Hur nyckeln visas för ägaren vid parkoppling.
4. Gäller samma kontroll även läsande anrop (karaktärskopplingen i [etapp-koppla-karaktar-fran-codex.md](etapp-koppla-karaktar-fran-codex.md))?

## 9. Beslut som saknas

1. Godkänner ni etappen med tillägget i avsnitt 8 som Codex-beroende?
2. Ska delsteget i avsnitt 7 göras, eller vänta på servernyckeln?
3. Hur ska äldre poster bekräftas (avsnitt 5)?
4. Text på engelska och norska för pausstatusen.

## 10. Begränsningar

- Läst mot Codex2 `9153a54`. Jag har inte provat Codex själv, och jag har inte läst `creative-store.mjs` i detalj, bara integrationsunderlaget.
- Rust-bryggan (`core_bridge.rs`) är inte genomgången för den här etappen.
- Inget är byggt. Provet i `core-server-switch.test.ts` beskriver nuläget.

## 11. Beslut och status efter godkännandet (2026-12-09)

**[Beslutat]** (Codex-sidan, för etappen; serverstödet är **ännu inte verifierat i ett gemensamt bygge**)
- **Identiteter:** varje godkänd köpost binds till paret `codexFingerprint` + `writeInstallationId`. Fingeravtryck: `sha256/<Base64>` över serverns publika nyckel i DER-kodat SubjectPublicKeyInfo (så ett förnyat certifikat med samma nyckel behåller fingeravtrycket).
- **Bevis (förslag till implementation, inte låst):** TLS 1.3 med kontroll av den sparade servernyckeln i Rust-bryggan. Write skickar inloggningsnyckeln först när anslutningen är verifierad; bryts den måste den nya verifieras innan arbetet fortsätter (täcker även serverbyte mitt i en kö).
- **Första parkoppling:** Codex visar sitt fingeravtryck i ägargränssnittet, Write visar det den ser, ägaren jämför och godkänner. På den verifierade anslutningen hämtar Write sitt `installationId`. Först då finns båda identiteterna.
- **Ominstallation:** en vanlig uppdatering bevarar servernyckeln. Ersatt eller förlorad nyckel pausar tidigare överföringar (även på samma dator och adress). Bevarad nyckel men nytt `installationId` pausar också.
- **Läsning:** samma kontroll för rättigheter, `reconcile`, listning av delade karaktärer och läsning av revision. Okänd identitet lämnar senast kända rättigheter orörda. En återkallelse från rätt, verifierad instans stoppar framtida hämtningar; den lokalt sparade kopian finns kvar.
- **Äldre köposter** (saknar någon identitet) öppnas som pausade. Författaren kan fortsätta skriva och stänga dialogen. För att skicka öppnas en ny förhandsvisning (vad som skickas och till vilken verifierad Codex); ett uttryckligt godkännande sparar bindningen **före** sändning. *Avbryt* tar efter bekräftelse bort köposten och lämnar boken orörd.
- **Adressbindning ensam släpps inte.** Adressen sparas bara som ledtråd för återanslutning.
- **Text (godkänd)** — sv: *Överföringen av ”{title}” är pausad. Återanslut till den Codex där du godkände överföringen. Du kan fortsätta skriva under tiden.* en: *The transfer of “{title}” is paused. Reconnect to the Codex instance where you approved the transfer. You can keep writing in the meantime.* nb: *Overføringen av «{title}» er satt på pause. Koble til Codex-instansen der du godkjente overføringen. Du kan fortsette å skrive i mellomtiden.*
- **Gemensamt prov:** godkänn en överföring till Codex A, låt Codex B svara på exakt samma adress och försök skicka igen. Godkänt när B inte får någon inloggningsnyckel eller bokdata, den pausade posten finns kvar och författaren kan fortsätta skriva.

**[Verifierat med prov] Nedgraderingsprov (v1.0.323, `docs/kompatibilitetsprov/queue-binding.probe.ts`):** en äldre Write **skickar** en köpost som bär bindning och pausfält (både publicering och privat ögonblicksbild), och `setReaders` i den äldre versionen **tappar** bindningen. Det bekräftar Codex rättelse: att nya Write pausar posten när den läses nästa gång säger inget om vad äldre Write hinner skicka medan den är igång. **Följd [Föreslaget]:** Write 2.0 ska förvara bundna köer i egna databaser som äldre Write inte bearbetar. Det följer av beslutet att Write 2.0 får egen databas och egna nycklar (namnbytet); köerna får egna namn då. Tills dess får ingen bunden kö ligga i `storybook-core-outbox`/`storybook-core-sharing` i en profil som en äldre Write kan öppna.

**[Byggt, lokalt i `kaampi/write2`, gren `feat/pause-on-core-identity`, ej pushad]** (grenen bygger på de lokala grenarna med återhämtning/prov; backportpolicy och pushrätt är fortfarande öppna)
- `coreIdentity.ts`: typer, formatkontroll av fingeravtryck, `decideSend` (skicka / vänta / pausa med skäl `unverified`, `codex-changed`, `installation-changed`, `unbound`), `bindingFor`, en sömn (`setCoreIdentityVerifier`) för bryggans verifierare.
- Båda köerna (`CoreSharingOutbox`, `CoreSyncOutbox`): bindning och pausfält på posterna; verifieraren frågas **före varje sändning** (en flush delas aldrig mellan instanser); avvikelse pausar och behåller posten medan resten av kön fortsätter; onåbar Codex väntar bara; paus släpps aldrig utan färsk identitetsbeslut (inte heller utan verifierare); `bind` (efter förhandsvisning, med token-skydd), `cancelPending` (bara författarens val, med token-skydd), `reconcile` ignorerar rättigheter från annan Codex än den godkända; privata ögonblicksbilder bär bindningen från godkännandet in i varje automatisk kontrollpunkt.
- Gränssnitt: `PausedTransferNotice` i Core-dialogen med den godkända texten (sv/en/nb), skäl, *Kontrollera igen*, *Granska och godkänn för den här Codex* (förhandsvisning; **kan inte godkännas** förrän en verifierad identitet finns) och *Avbryt överföringen* (frågar först).
- Prov: 19 köprov (inkl. kärnfallet B på samma adress, äldre poster, omstart, paus utan verifierare, reconcile, snapshots) + 2 av det gemensamma provet genom den riktiga körtidskopplingen (B får inga inbyggda anrop alls) + 2 e2e + textprov. Mutationskontroller (fingeravtryck ignorerat, paus ignorerad, avbryt utan token, bindning tappad i snapshot, reconcile utan källa) fäller proven. `tsc` rent, build rent, vitest 1420 + 5 förväntade fel, e2e 35/35.
- De fem `it.fails`-proven i WCG-02-filen ligger kvar: de gäller körtiden **utan** verifierare (dagens koppling), som inte är aktiverad än. De gröna proven bredvid visar kontrollen med verifierare.

**[Återstår] före leverans (leveranskrav):**
1. **Verifierbar serveridentitet i Rust-bryggan** (`core_bridge.rs`): spara servernyckelns fingeravtryck vid parkoppling, kontrollera TLS-anslutningen mot den innan inloggningsnyckeln skickas, och installera en `CoreIdentityVerifier`. Kräver att Codex tillhandahåller servernyckeln och stödet och ett gemensamt bygge.
2. Förstaparkopplingens jämförelseflöde (fingeravtryck hos båda) och hämtning av `installationId` över den verifierade anslutningen.
3. Läsande anrop (rättigheter, karaktärslistning, revision) ska passera samma kontroll.
4. Köerna i Write 2.0:s egna databaser (nedgraderingsprovet ovan).
5. Det gemensamma provet mot en riktig Codex A och B på samma adress.
6. Rust-prov för bryggan.

## 12. Gemensamt A/B-prov: resultat från den riktiga Rust-bryggan och kön (Linux, 2026-12-09)

**Byggreferenser.** Codex Dev: `kaampi/Codex2` PR #40, commit `a4b37624592c31a12a26da9ed270b298b7f24fd4`. Write: `kaampi/write2`, gren `feat/pinned-codex-identity`, commit `b859865860bf7d7b7ba5aff9759f82b9fc06a05f`. **Grenen är pushad till `kaampi/write2` (2026-12-09, på produktägarens uppmaning); ingen PR är öppnad och `main` är orörd.** Den bygger på de lokala grenarna `feat/pause-on-core-identity` (`fcdd85d`), WCG-02-provet (`f331366`) och återhämtnings-/backupproven; Alla sju commits mellan `main` (`003b1e8`) och `b859865` följer med: återhämtning för oläsliga manus (`b222827`), serier och äldre backuper (`374578a`), WCG-02-provet (`f331366`), pausläget (`fcdd85d`), bryggans identitetskontroll (`24c4647`), A/B-provet (`d2ff165`) och en clippy-rättning (`b859865`).

**Vad som är på riktigt i provet:** två riktiga Codex Dev-processer (egna teströtter, egen nyckel och eget installations-id, `serve-creative-tls`, samma port); Writes riktiga Rust-brygga (`src-tauri/core-identity` + `core_bridge.rs`; varje verdikt och varje sändning i provet är bryggans egen kod, körd genom dess `live_*`-prov); Writes riktiga köer (`CoreSharingOutbox`, `CoreSyncOutbox`). På Codex-sidan räknas vad HTTPS-servern faktiskt tar emot (`scripts/live-codex-ab/count-hook.mjs`). Körs med `CODEX_REPO=<Codex2> npx vitest run --config vitest.live.config.ts`.

| Fall | Utfall |
|---|---|
| Första kontakt med A | Handskakningen bevisar innehav av nyckeln och rapporterar `sha256/…`; A fick **noll** HTTP-anrop. |
| Parkoppling med A | Nyckeln skickades först efter att fingeravtrycket stämde; `installationId` lästes från `GET /v2/capabilities` (A tog emot exakt ett anrop). |
| Köpost godkänd för A, sändning | Passerade kontrollen och nådde A (anropet räknades hos A). |
| **B tar över exakt samma adress, kön återupptas** | **B fick noll HTTP-anrop och ingen avslutad TLS-session.** Posten ligger kvar pausad (`codex-changed`), bunden till A. Författaren kunde fortsätta skriva. |
| Byte mitt i kön (A stoppas och B startas efter första sändningen) | Endast den första ändringen skickades, medan A svarade. Den andra pausades och B fick noll anrop. |
| Samma servernyckel, nytt installations-id | Pausad (`installation-changed`). |
| Privat säkerhetskopia, B svarar | Inget skickat, B fick noll anrop, posten pausad. |

**Kontrollerat med avsiktligt fel:** tas nyckelkontrollen bort i bryggan får B ett `GET /v2/capabilities` (med nyckeln) och de tre B-fallen fäller provet. Bortagen bevisning av innehav, och tillåten TLS 1.2, fäller bryggans Rust-prov (TLS 1.2 fångas även av att signaturkontrollen för 1.2 avvisas, så versionsgränsen är ett dubbelt skydd).

**Rust-proven (utan Codex):** 15 prov i `core-identity` och 17 i appens bibliotek (7 nya brygg-prov): fingeravtryckets format och att ett förnyat certifikat med samma nyckel behåller det, annan Codex på samma adress (inget application-byte når den), server som visar rätt certifikat men inte kan bevisa nyckeln, endast-TLS 1.2, första kontakt skickar inget, avstängd Codex = onåbar, avvisade headers och sökvägar, chunkade och trasiga svar. `tsc`, build, vitest (1426 + 5 förväntade fel), Playwright (35/35) gröna.

**Vad Write nu gör i appen:** installerar verifieraren vid start (bara i skrivbordsappen); binder överföringar vid godkännande till den Codex som ägaren verifierade vid parkoppling (läses lokalt, fungerar med Codex avstängd); parkopplingsdialogen kräver att ägaren klistrar in fingeravtrycket från Codex och jämför det med det Write observerar (https-adresser; nyckeln skickas inte vid avvikelse); en https-adress är ett krav för verifiering.

**Ej provat och kända begränsningar (ärligt):**
- **Windows och den installerade appen är inte provade.** Allt ovan kördes på Linux i en molncontainer. Windows-nyckelringen (`keyring`) och de platsberoende delarna är kompilerade bara för Linux.
- **Nyckelringen provades inte:** `core_pair_verified`, `saved_pairing()` och `core_paired_identity` (lagring och läsning av parkopplingen) kördes inte live, eftersom containern saknar en hemlighetstjänst. Provet matar in parkopplingen direkt och provar nätverksdelen och köerna.
- **Sändningarna i provet är v1-sökvägar** (`/v1/shared-manuscripts/…`, som Write skickar idag). Att de nådde A är räknat hos A; jag har **inte** verifierat att A tar emot dem som en lyckad publicering. Det som provas är kontrollen och att B inget får.
- **En Codex v1 över vanlig http kan aldrig verifieras.** När verifieraren är installerad pausas därför överföringar till en sådan Codex (som "kunde inte bevisa identiteten"). Det följer av leveranskravet och bör uttryckligen godkännas för Write 2.0.
- **Köerna ligger fortfarande i `storybook-core-outbox` / `storybook-core-sharing`.** Nedgraderingsprovet kräver egna databaser i Write 2.0 (hänger på namnbytet) innan en bunden kö får ligga i en profil som äldre Write kan öppna.
- **Läsande anrop utöver bryggans nuvarande v1-kommandon** (karaktärslistning, revisionsläsning via v2) finns inte i Write än; när de byggs ska de gå genom `core_call`/`call_pinned`.
- Cert-giltighet, värdnamn och kedja kontrolleras medvetet inte; nyckeln är identiteten.

## 13. Codex bekräftelse och nästa steg (2026-12-09)

**[Beslutat]** (Codex-sidan, efter A/B-provet)
- **Write 2.0 pausar och behåller överföringen när serverns identitet inte kan verifieras.** Varken inloggningsnyckel eller bokdata får skickas, **även om adressen är välkänd**, och alltså även för en Codex v1 över vanlig http. Är en tidigare verifierad Codex bara avstängd ska posten **vänta** och kunna återupptas när samma Codex och installation är tillbaka.
- **Läsande v2-anrop** (rättighetskontroll, reconcile, listning av delade karaktärer, revisionsläsning) använder samma pinnade klient. Servernyckeln kontrolleras på varje ny anslutning innan installationsnyckeln skickas. Är identiteten okänd behåller Write senast kända rättigheter och lokala kopior.
- **Gemensam verifiering godtagen:** serverbytet är verifierat för Write `b859865` och Codex Dev `a4b3762` (Linux, B noll HTTP-anrop även vid byte mitt i kön).
- **Kvar före leverans (Codex):** (1) egna ködatabaser för Write 2.0, (2) prov i installerad Write Dev på Windows där parkopplingen sparas och läses tillbaka från nyckelringen efter omstart, (3) en bekräftad lyckad publicering hos A (kvittensen).

**[Byggt efter bekräftelsen, `kaampi/write2` gren `feat/pinned-codex-identity`, commit `f5fbb0a`]**
- `core_call` utan verifierad parkoppling **vägrar innan något nätverk används** (inget token, inga bokdata, inte ens mot välkänd adress). Provat: en TLS-server får noll application-byte, och vanlig http vägras.
- De overifierade v1-parkopplingsvägarna **`core_pair` och `core_auto_claim` är avstängda** (de skickade parkopplingsnyckeln till det som svarade på en overifierad adress). Parkoppling sker bara med `core_pair_verified` (https + jämfört fingeravtryck). **Konsekvens:** en Codex v1 över http (standardadressen) kan inte längre parkopplas i Write 2.0; dialogen säger det. Den bokfria Codex-dialogen (`CodexConnectDialog`) använder fortfarande den gamla vägen och visar bryggans felmeddelande; den bör byggas om.
- "Nåbar" (`core_connection`) betyder nu att den **parkopplade** Codex bevisade sig över den pinnade anslutningen; utan parkoppling görs inget anrop.
- Anslutningsdialogen läser och adopterar rättigheter (`reconcile`, privata versioner) **bara från den verifierade Codex** och behåller annars senast kända rättigheter. `reconcile` får den verifierade identiteten som källa.
- Köernas databasnamn är samlade i `coreQueueNames.ts`. **Namnen är oförändrade** tills Write 2.0:s namn är beslutade; egna databaser är alltså ännu inte på plats.
- Ett ignorerat prov `live_keyring_pairing_round_trip` provar lagring och återläsning av parkopplingen i systemets nyckelring under ett engångsnamn (rör aldrig en riktig installations parkoppling). Det är **kompilerat men inte körbart i molncontainern** (ingen hemlighetstjänst).
- Prov: Rust 15 + 18 (1 nytt: ingenting skickas utan verifierad parkoppling) + 5 ignorerade live-prov, `tsc`, build, vitest 1426 + 5 förväntade fel, e2e 35/35, och det levande A/B-provet 4/4 efter ändringen.

**Windows-prov som återstår (för er eller Codex):**
1. På Windows: `cd src-tauri && cargo test --workspace --lib live_keyring_pairing_round_trip -- --ignored --nocapture` ska skriva `KEYRING ok`.
2. I installerad Write Dev: parkoppla med https-adress och jämfört fingeravtryck, avsluta appen helt, starta om, öppna Codex-dialogen. Parkopplingen ska finnas kvar och en överföring godkänd före omstarten ska fortfarande vara bunden till samma Codex.
3. Kör A/B-provet på Windows: `CODEX_REPO=<Codex2> npx vitest run --config vitest.live.config.ts`.

**Fråga till Codex:** vilken väg ska Write 2.0:s kö använda för att publicera ett manus till Codex Dev? Write skickar idag v1-sökvägar (`/v1/shared-manuscripts/…`), som kreativprofilen inte tycks servera (kvittensen hos A kan därför inte bekräftas). Utan en v2-väg för publicering går den bekräftade lyckade publiceringen inte att visa.

**Vad som är verifierat var (Codex besked 2026-12-09, för att undvika felläsning):** Codex har kontrollerat Write-committen och den här rapporten. **Linux-resultatet för A/B-provet kommer från Write-teamets egen körning**, inte från Codex. I Codex PR #40 gick Codex egna prov igenom på Windows och Linux; det är Codex-sidans prov och **inte** ett körande av Writes brygga på Windows. **macOS-jobbet i Codex PR #40 avbröts**, så macOS är oprovat för Codex-sidan, och för Write är macOS (Apple-nyckelringen, `keyring` `apple-native`) inte provat alls. Windows-provet av Writes brygga och nyckelring återstår alltså fortfarande, liksom macOS om Write 2.0 ska levereras dit.

## 14. Codex Windows-körning och v2-publicering (2026-12-10)

**[Observerat hos Codex]** Codex körde Write `2f63114` mot Codex Dev `a4b3762` på Windows: **4/4 fall godkända.** De behövde anpassa sin lokala testkopia: `pathToFileURL(HOOK).href` vid `--import`, ordnad avstängning via Codex IPC och anpassade sökvägar. **[Byggt]** De två första är nu i vårt underlag (`write2` `feat/write-dev-names`, commit `a657899`): en fil-URL för `--import` och stopp via IPC-meddelandet `codex-dev-test-stop` (SIGTERM är hård avlivning på Windows och lämnar roten låst). Vilka sökvägar i testmiljön de ändrade vet jag inte; jag har inte sett deras ändringar och byggt inget för dem.

**[Observerat hos Codex, bekräftat hos oss på Linux]** Kreativprofilen har kvar v1-publicering, men **v1 använder appbaserad och v2 installationsbaserad autentisering**: `GET /v2/capabilities` med Write-installationsnyckeln ger 200, `PUT /v1/shared-manuscripts/…` med samma nyckel ger **401**, och med en separat v1-testnyckel 200 (revision 1). Vår körning med den riktiga bryggan och kön ger exakt `answered 401`. **Samma problem gäller privata säkerhetskopior, rättighetsläsning, återkallelse** och övriga v1-kommandon i bryggan (privata versioner, revisionsläsning, manuslistning): de använder v1-sökvägar med installationsnyckeln.

**[Beslutat]** (Codex-sidan) Publicering behöver en v2-väg från Codex. **Köposterna behålls tills den levererats.** Ingen tillfällig lösning med äldre appnycklar.

**[Byggt/verifierat]** Provet kräver nu det som Codex hittade: sändningen går genom gaten, når A med köns egen publicering (projekt-id, projektion och läsarlista; `live_send` skickar inte längre en fast text), A svarar 401, och köposten **ligger kvar**, fortfarande väntande och **inte pausad** (ett autentiseringsfel är inte ett identitetsfel). Den lyckade kvittensen står som `it.todo` i `tests/live/codex-ab.live.ts` tills v2-vägen finns: då ska provet kräva ett lyckat svar och läsa tillbaka den sparade revisionen hos A, och samma för privata säkerhetskopior, rättighetsläsning och återkallelse.

**[Återstår]**
- **Codex:** v2-vägar för publicering, privat säkerhetskopia, rättighetsläsning och återkallelse (installationsbaserad autentisering).
- **Write:** byta bryggans v1-sökvägar mot Codex v2-vägar när de finns, och låta `live_send` och provet kräva kvittens. En följd att besluta: hur gränssnittet ska visa en väntande post som Codex nekar med 401 (den väntar tyst idag).
- **Nyckelringsprovet på Windows:** Codex körde `live_keyring_pairing_round_trip`, men Windows nekade skrivning (`PlatformFailure(Error(5))`, åtkomst nekad) i deras isolerade miljö. **Det måste köras i en vanlig Windows-session** (och, helst, inifrån den installerade Write Dev efter omstart). Det är fortfarande oprovat.
- macOS är oprovat.

## 15. Manusintegration över Codex v2 (PR #41, `0e7eded`), byggd 2026-12-11

**[Observerat hos Codex]** Codex v2 är redo för manus (kaampi/Codex2 PR #41, commit `0e7eded113d1f6b570f97bc7a628f5cdac16672d`): `PUT /v2/write/shared-manuscripts/{projectId}` med `manuscript` (exportformat 2), `projectId`, `translationGroupId`, `language` och `readers`; `write:manuscripts` i `GET /v2/capabilities`; kvittens `{projectId, exists, revision, versionId, accessVersion, readers}` som ska kontrolleras **före** att köposten markeras klar; mottagare är **uttryckligen valda installations-ID:n** (inga appnamn som `comic`/`sandbox`); `expectedAccessVersion` vid ändring; `DELETE …?expectedAccessVersion=…` för att återkalla; `GET …/access`; privata kopior `PUT /v2/write/private-manuscripts/{id}` med `{book, expectedRevision}` (0 första gången), lista, versioner och läsning. Vid HTTP 409 behåller Write posten och hämtar aktuellt läge för ett nytt beslut; ingen automatisk byte av basrevision.

**[Byggt]** `kaampi/write2`, gren `feat/v2-manuscripts`, commit `ef6191cd5c836576999f2613a9129e924a3e2e05` (bygger på `feat/write-dev-names`, `a657899`). **Grenen är pushad till `kaampi/write2` (2026-12-11); ingen PR är öppnad och `main` är orörd.**
- **Bryggan** (`core_bridge.rs`) talar bara v2 med Write-installationsnyckeln över den pinnade anslutningen. Varje anrop kontrollerar först `write:manuscripts` i capabilities; saknas det är felet `unsupported:` och **ingenting skickas**. 409 blir `conflict:`, 401/403 `unauthorized:`. De gamla v1-sökvägarna är borta. Privata versioner och revisioner mappas till den form återställningsflödet redan förstår.
- **Mottagare:** `CoreShareReader` är nu ett installations-ID. I anslutningsdialogen lägger ägaren till och tar bort läsare med ID (kopierat från Comic/Explore/Audiobook); skrivs ett appnamn avvisas det. Valet binds vid godkännandet precis som tidigare.
- **Kvittens före klar:** kön kontrollerar kvittensen (samma projekt, `exists`, revision ≥ 1, samma läsare som begärdes) och sparar den i **samma transaktion** som den markerar posten klar; är den fel ligger posten kvar utan kvittens. Nästa ändring skickas mot kvittensens `accessVersion` (första utelämnar fältet). Privata kopior skickas mot senaste kvittensens revision (0 första gången) och kvittensen sparas även om en nyare lokal kopia hunnit ersätta den köade.
- **Återkallelse** läser först Codex egen post och återkallar mot dess `accessVersion`, så en förlorad lokal kvittens inte lämnar läsare kvar; finns inget publicerat görs inget anrop.
- **Konflikt (409):** posten behålls och pausas med skälet "conflict"; inget skrivs över och inget försöks igen. Författaren kan titta på vad Codex håller och välja att bygga ovanpå det (då blir Codex läge basen), eller avbryta. En nyare lokal ändring lyfter inte konflikten.
- **Texter:** konfliktmeddelandet, texterna för läsarval, parkoppling med fingeravtryck och övriga pausrader skrevs av mig på sv/en/nb. **Produktägaren godkände dem som de är (2026-12-11), preliminärt:** de får ändras när arbetet med Comic, Explore och Audiobook visar vad som kan bli bättre. Öppna ordval: "läsare" kontra "mottagare", "Skicka ovanpå Codex nuvarande läge" (alternativ: "Fortsätt från Codex nuvarande läge"), att "installations-ID" och "Anslut appar" stämmer med de andra appernas och Codex egna gränssnitt. Den godkända pausstatusen för identitet är oförändrad.

**[Verifierat med prov]**
- **Mot riktiga Codex Dev (`0e7eded`, Linux), 6/6 godkända** (`CODEX_REPO=<Codex2> npx vitest run --config vitest.live.config.ts`): publicering till A med kvittens revision 1 sparad före klar; **A:s egen post och den valda Comic-installationen läser tillbaka den sparade revisionen** (texten finns, projekt-ID stämmer); återkallelse mot A:s egen post och läsaren får 404 efteråt; **konflikt** (annan enhet ändrar läsarna hos A): posten behålls pausad, A:s läge skrivs inte över, och den går igenom först när författaren bygger på A:s läge; privat kopia mot revision 0 med kvittens och läsning tillbaka; **B på samma adress får noll HTTP-anrop** (och ingen avslutad TLS-session), posten ligger kvar pausad bunden till A och med A:s kvittens som bas; samma servernyckel med nytt installations-id pausas.
- **Rust:** 15 i `core-identity` och 27 i appen (bl.a. capabilities först och inget skickat utan stöd, `expectedAccessVersion` bara vid ändring, 409/401, B får noll byte från **alla** v2-anrop, revoke validerar sina argument, versions- och revisionsmappningen).
- **TypeScript:** 13 nya köprov (receipts, felaktigt svar, "klar" först efter sparad kvittens, stöd saknas, konflikt/lös/avbryt, revoke från Codex post, privata kopior), mutationskontroll (borttagen kvittenskontroll, borttagen `expectedAccessVersion`, uteblivet konfliktstopp, basrevision 0 fäller proven). `tsc`, build, vitest (1443 + 5 förväntade fel), Playwright 35/35 gröna.

**[Ej provat / kvar]**
- **Windows och macOS** för den här versionen; nyckelringsprovet i en vanlig Windows-session och i installerad Write Dev efter omstart.
- Gränssnittet för mottagarval och konfliktvyn är provat bara genom köerna och den ursprungliga e2e-sömmen, **inte** i en installerad Tauri-app mot en riktig Codex. Webbläsar-e2e täcker bara pausnotisen.
- Läsande v2-anrop för karaktärer (listning av delade karaktärer, revisionsläsning) finns inte i Write än.
- `CodexConnectDialog` (bokfria dialogen) använder fortfarande den avstängda v1-parkopplingen.
- Mottagare är hela installations-ID:n som ägaren klistrar in; ingen lista från Codex finns att välja bland (Codex-kontraktet har inget anrop för det).

## 16. Sammanslagen gren ovanpå `main` (2026-12-11)

**Bakgrund.** `kaampi/write2` `main` hade gått före mina grenar med tre commits av `ocedo-apps` (7–8 dec): Write Dev-profil (`b8f026a`: byggbrytare `VITE_WRITE_PROFILE` / cargo-feature `dev-profile`, identifierare `se.kaampi.write.dev`, egen nyckelring, port 43129, `-dev`-suffix på databaser), destinationsbundna köer (`6b3a5a3`, WCG-02: köposter stämplas med den valda Codex-adressen) och en dialogrättning (`c08b63e`). Två öppna PR:er (#1 Windows-installation, #3 uttrycklig karaktärsöverföring) från 6 dec ingår inte.

**Byggt:** `kaampi/write2`, gren `integrate/write-dev-v2`, commit `d15766290ad9f43036d23004bb3f3f27e49b6c53` (**pushad 2026-12-11**, ingen PR; bygger direkt på `main` `c08b63e`). Den ersätter de äldre grenarna `feat/pinned-codex-identity`, `feat/write-dev-names` och `feat/v2-manuscripts`, som ligger kvar men är ersatta.
- `main` är basen. Mitt permanenta namnbyte är **borttaget**; `main`s profilbrytare och namn gäller (`se.kaampi.write.dev`, nyckelring `se.kaampi.write.dev.core` / `write-dev`, port 43129, uppdateringskontroll och automatisk parkoppling avstängda i Dev).
- **Båda köskydden gäller samtidigt.** Arbete stämplat för en annan adress ligger kvar pausat (`main`). Varje sändning kräver dessutom den verifierade Codex-identiteten (pinnad TLS 1.3, fingeravtryck + installations-ID) och, för manus, en kontrollerad kvittens. Knappen "skicka till den valda Codex" (`rebindBlocked`) flyttar bara adressen och kan aldrig hoppa över identitetskontrollen.
- **Ovanpå det:** pausläget och förhandsvisningen, återhämtning för oläsliga manus och serier, prov för äldre backuper, Codex v2-manus (mottagare som installations-ID, kvittens före klar, konfliktläge), det levande A/B-provet mot Codex Dev `0e7eded`. Överföringarna tar nu `coreUrl` som andra argument (som `main`s köer gör) och förväntad version som tredje.
- **Namn efter produktägarens besked:** identifierare `se.kaampi.write.dev` (oförändrad från `main`); databaser `kaampi-write` (böcker), `kaampi-write-core-outbox` och `kaampi-write-core-sharing`, med `-dev` i Write Dev, och inställningsprefix `kaampi-write.`. Bygget delar därmed ingen lagring med Write 1.x; en 1.x-bok kommer via backup (båda `kind` läses). Backupens `kind`, `sourceApp` och Codex `app`/`owner_app` är kontrakt och oförändrade. **Konsekvens:** befintlig Write Dev-data i `storybook-ai-dev` syns inte längre (förlansering).
- **Prov:** `tsc`, build, vitest 1449, Playwright 35/35, Rust 15 + 28 (även med `dev-profile`), levande A/B-prov 6/6 mot Codex Dev `0e7eded`.

**Kvar (ej gjort):** PR #1 (Windows-paketering, CI-röktest och testprotokollet för installerad Write Dev, `docs/write-dev-windows.md`) och PR #3 (karaktärsöverföring) är inte ombaserade; deras isolering har `main` till stor del ersatt. Produktionsidentifierare och nyckelring för lanseringen (utan `.dev`) är inte beslutade eller byggda. Windows, macOS och installerad app är oprovade.
