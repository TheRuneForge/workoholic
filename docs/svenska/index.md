# Workoholic

Söker jobb åt dig hos StudentConsulting, högst tio per kalendermånad, och samlar dem i en textfil. Appen är en Cloudflare Worker med D1, R2, Workflows och Browser Rendering, och är uppdelad i en npm-arbetsyta: `apps/web`, `packages/core` och `packages/studentconsulting`.

Alla miljöspecifika inställningar är platshållare av typen `__NAMN__`. Vid Cloudflare Workers Builds hämtar deploy-steget resurs-ID:n och övriga inställningar via Workerns Build-token, återställer sparade inställningar från KV och fyller i `wrangler.jsonc` före driftsättningen. Vid lokal Wrangler-driftsättning använder du en egen, git-ignorerad värdefil. Din inloggning hos StudentConsulting och övriga hemligheter fyller du i i appen, där de lagras krypterade.
