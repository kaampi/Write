# Etappbeskrivning (utkast): pausa väntande överföring när Codex-identiteten inte stämmer

**Status: UTKAST, ej godkänd.** Skriven 2026-12-09 efter WCG-02-provet och produktägarens beslut. Enligt [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md) implementeras ingen ny Codex-etapp utan godkänd beskrivning. Hör till W-004 (Data Protection Foundation).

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
