# Browser labs (Playwright)

Optional soft checks for chapters **04, 18, 20, 24, 32**. Modeled `demo.ts` files remain the source of truth; labs never block chapter CI (`continue-on-error` on GitHub Actions).

```bash
npm install
npx playwright install chromium
npm run labs
```

Fixtures live in `labs/fixtures/`. Specs are `*.lab.spec.ts` next to the chapter.
