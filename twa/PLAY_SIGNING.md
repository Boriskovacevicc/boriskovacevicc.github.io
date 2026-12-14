The upload key's SHA-256 is already in `tennis-draft/.well-known/assetlinks.json`.

After the first upload, Google Play App Signing uses a different certificate. Copy that SHA-256 from Play Console (App signing key certificate) into `sha256_cert_fingerprints` in `assetlinks.json`, keep the upload key fingerprint in the list, and deploy the site again. Until that fingerprint is live, the installed app opens Chrome Custom Tabs instead of full-screen.
