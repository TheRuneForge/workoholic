# Workoholic

Applies for jobs on your behalf at StudentConsulting, at most ten per calendar month, and collects them in a text file. The app is a Cloudflare Worker with D1, R2, Workflows and Browser Rendering, organised as an npm workspace: `apps/web`, `packages/core` and `packages/studentconsulting`.

All environment-specific settings are `__NAME__` placeholders. With Cloudflare Workers Builds, the deploy step discovers resource IDs and other settings through the Worker's Build token, restores saved settings from KV, and fills in `wrangler.jsonc` before deployment. For local Wrangler deployments, use your own git-ignored values file. Your StudentConsulting sign-in and other secrets are entered in the app and stored encrypted.
