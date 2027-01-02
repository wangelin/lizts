# Lizts

Klistra in ett sms, eller börja med en tom lista, och bocka av: https://wangelin.github.io/lizts/

Allt körs i webbläsaren. Listorna sparas i `localStorage` och skickas aldrig till någon server. Under Inställningar på startsidan går det att spara en säkerhetskopia av alla och läsa tillbaka den.

```sh
npm install
npm run dev        # utveckla
npm test           # tester för logiken
npm run test:e2e   # bygger och testar i Edge och WebKit (första gången: npx playwright install webkit)
npm run check      # typkontroll
npm run build      # statisk sajt i build/
```

- `src/lib/parse.ts` gör om text till en lista. Tolkas ett sms fel: lägg till det i `parse.test.ts` och justera där.
- `src/lib/loose.ts` delar varor utan komma ("ägg mjölk"). Saknas en vara: lägg till den i `GOODS`.
- `src/lib/emoji.ts` väljer emoji. Lägg till fler ord i tabellen.
- `src/lib/amount.ts` tolkar och räknar med antal och enheter.
- `src/lib/merge.ts` slår ihop listor.
- `src/lib/groups.ts` sköter grupper, undergrupper och ordning. `EditSheet.svelte` är ändra-läget.
- `src/lib/aisles.ts` är registret över butikens avdelningar och varor. Hamnar en vara fel: skriv in den där den hör hemma.
- `src/lib/sort.ts` är den magiska sorteringen.
- `src/lib/lists.svelte.ts` sparar listorna.
- `src/lib/link.ts` packar en hel lista i en länk.
- `src/lib/sync.ts` för ihop två kopior av samma lista när en länk skickas fram och tillbaka.
- `src/lib/backup.ts` skriver och läser säkerhetskopior.
- `src/service-worker/` gör att sidan fungerar utan täckning.

Varje push till `main` publiceras på GitHub Pages via `.github/workflows/deploy.yml`, om alla tester går igenom. `LIZTS_URL=https://wangelin.github.io/lizts/ npm run test:e2e` testar den publicerade sidan.
