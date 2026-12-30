# Lizts

Klistra in ett sms och få en lista att bocka av: https://wangelin.github.io/lizts/

Allt körs i webbläsaren. Listorna sparas i `localStorage` och skickas aldrig någonstans.

```sh
npm install
npm run dev     # utveckla
npm test        # tester för texttolkningen
npm run check   # typkontroll
npm run build   # statisk sajt i build/
```

- `src/lib/parse.ts` gör om text till en lista. Tolkas ett sms fel: lägg till det i `parse.test.ts` och justera där.
- `src/lib/loose.ts` delar varor utan komma ("ägg mjölk"). Saknas en vara: lägg till den i `GOODS`.
- `src/lib/emoji.ts` väljer emoji. Lägg till fler ord i tabellen.
- `src/lib/amount.ts` tolkar och räknar med antal och enheter.
- `src/lib/merge.ts` slår ihop listor.
- `src/lib/groups.ts` sköter grupper, undergrupper och ordning. `EditSheet.svelte` är ändra-läget.
- `src/lib/lists.svelte.ts` sparar listorna.
- `src/lib/link.ts` packar en hel lista i en länk.
- `src/lib/sync.ts` för ihop två kopior av samma lista när en länk skickas fram och tillbaka.
- `src/service-worker/` gör att sidan fungerar utan täckning.

Varje push till `main` publiceras på GitHub Pages via `.github/workflows/deploy.yml`.
