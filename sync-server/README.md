# Joy — encrypted sync (opt-in)

The public GitHub Pages app gets an independent, single-user Cloudflare Worker.
This is **not the bank sandbox** and does not connect to financial institutions.
No pairing key, authentication token, personal data or account secrets go in Git.

Deployment:
1. Create a dedicated D1 database and Worker `joy-sync` in the user's Cloudflare account.
2. Deploy `worker.mjs`, bind the D1 database as `SYNC_DB`, and configure a secret `SYNC_AUTH_HASH` with the 64-character fingerprint shown in Joy's Settings. Do not copy the pairing key itself to Cloudflare. Do not enable request body/authorization logging.
3. Enable the workers.dev route. The client expects `https://joy-sync.gibouinmarika.workers.dev/v1/snapshot`; update the endpoint if the assigned hostname differs.
4. Generate the pairing key on the first device, preserve it somewhere private, and use that key to associate the second device. The client uses HKDF-separated encryption and authentication material and AES-GCM with randomized IVs and revision-bound associated data. A lost pairing key cannot be recovered from Cloudflare.
5. Test with fictitious data first. Confirm both unauthorized and incorrect-origin requests fail. For differing local and remote state, verify the client pauses and offers exports and a conservative first-pairing merge. Then associate actual devices.

The Worker stores only the most recent ciphertext and revision. Writes compare against the previous revision atomically. Client retains an encrypted recovery snapshot before accepting a differing version. Local device data remains in Joy's original local storage, not encrypted by this module. This sync is active while the app is open and connected, and resumes on foregrounding; it cannot guarantee execution in the background on iOS. The module does not retrieve bank balances automatically.
