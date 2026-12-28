# Community Voices production service

The public Cultural Atlas on GitHub Pages calls /api/perspectives/ on this service. Open [the protected review portal](https://cultural-atlas-voices.alan-zhu015.chatgpt.site/review) to sign in. The only cross-origin reader and submission client allowed by the application is https://christizhu.github.io. A separate service owns Community Patterns.

## Build

Use Node 24 and pnpm with the checked-in lockfile. When building from the Atlas repository run `python3 scripts/sync.py ../../..` from this directory to generate shared public assets and validation code. The private deployment checkout contains the generated shared directory. Run `bash scripts/build.sh` and `node scripts/validate-artifact.mjs`. The deployment includes the migration under drizzle, the DB database and the MEDIA object bucket. Both bindings must be dedicated to this service.

## Administration

Configure EDITOR_CONFIG as an encrypted hosting secret. Provision the verifier from the existing administrator record using scripts/verifier.mjs and pipe the result directly to the secret manager. Never send its output to a terminal, repository, report or log. A new epoch invalidates all sessions. Publish a new deployment to apply a secret change. An authenticated session is restricted to the service host. Signing out removes the session from the database.

The original text, private contact details and photos stay in the protected queue until approval. Only approved public fields and media are visible in the gallery. The map requires confirmation of an opted-in district and a separate feature action. When on-device translation is unavailable, provide the English draft in the review form. Reviewers can permanently delete an entry including both sizes of each photo.
