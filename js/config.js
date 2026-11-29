/* GUAVA FARM - config.js
 * Built-in settings chosen by the app owner.
 *
 * geminiKey: the owner's Gemini API key, built in so the voice assistant works without typing it on the phone.
 *   NOTE: this file is public on the website, so anyone who opens it can read the key.
 *   Keep the Google project WITHOUT billing so it can never cost money; the worst case is
 *   someone else using up the free daily limit. To change it: edit this line and redeploy,
 *   or type another key in BACKUP & MORE (a typed key is used before this one).
 *   To remove it: set geminiKey to ''.
 *
 * groqKey: the owner's Groq key. Groq's free Whisper Large v3 writes down his Tamil speech (the "ears").
 *   Same note: this file is public; keep the Groq account on the free plan (no card) so it can never cost money.
 *   To remove it: set groqKey to ''.
 *   An expired key can also be replaced on the phone: BACKUP & MORE → Voice assistant → Groq key.
 *
 * Cloud backup: runs on the same Cloudflare site (functions/api/backup) with a KV binding named BACKUP.
 *   Nothing to put here - see README.md "Cloud backup".
 */
window.GFB_CONFIG = {
  geminiKey: '',   // paste your key here before deploying, or type it in the app (BACKUP & MORE)
  groqKey: '',     // paste your gsk_ key here before deploying, or type it in the app
  groqModel: 'whisper-large-v3',
  // ☁ Only for a site uploaded by drag-and-drop: the address of the backup Worker
  // (cloudflare-worker/backup-worker.js), e.g. 'https://guava-backup.yourname.workers.dev'. Leave '' for a Git-connected site.
  backupUrl: 'https://guava-backup.gmadhanraj1111.workers.dev',
  backupId: 'gmadhanraj1111@gmail.com',   // filled in for the cloud backup login (can be changed on the phone)
  ownerNameTa: 'ஞானசேகரன்',
  ownerNameEn: 'Gnanasekaran'
};
