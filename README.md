# 🍈 Guava Farm · என் கொய்யா தோட்டம்
A simple, offline sales & customer account book for a guava farm.

Plain HTML + CSS + JavaScript. Data is stored **only on the phone** (IndexedDB). No server, no login, no subscription, no internet needed after the first load.

---

## 1. Run it on a computer (to try / develop)

```bash
cd guava-farm-book
node tools/serve.js 8080        # then open http://localhost:8080
# (any static server works, e.g. `python3 -m http.server 8080`)
```
`localhost` counts as a secure origin, so the service worker (offline) and install work there too.

Run the accounting unit tests:
```bash
node --test tests/core.test.js tests/voice.test.js tests/audio.test.js     # 40 tests
```

## 2. Host it for free (so your father can install it)

The host only stores the **app files**. Customer data never goes there.

**Cloudflare Pages (recommended)**
1. Unzip the project. In a terminal inside the folder run `node tools/stamp-version.js` (this gives the phones a new cache name so they download the new files).
2. Cloudflare dashboard → *Workers & Pages* → your project → *Deployments* → **Create deployment / Upload assets** (direct upload) and upload the **contents of the `guava-farm-book` folder** (`index.html` must be at the top level; include `_headers`, `manifest.json`, `service-worker.js`, `css`, `js`, `assets`).
   *If the project is connected to GitHub instead:* commit and push the changed files; set **Build command** = `node tools/stamp-version.js` and **Build output directory** = `/` (or leave the build command empty and run the stamp step yourself before committing).
3. Open the new link once on the phone with internet, wait a few seconds, then it works offline.

**GitHub Pages**: put the folder contents in a repository, *Settings → Pages* → branch `main`, `/ (root)`. Run `node tools/stamp-version.js` before every update.

> **Every update:** run `node tools/stamp-version.js`, then publish. Customer data is stored in the phone's IndexedDB, not in the app files, so updating never touches it.

## 3. Install on the Android phone
1. Open the app link in **Chrome** (once, with internet).
2. Wait a few seconds so everything is stored for offline use.
3. Tap **⋮ menu → Install app** (or *Add to Home screen*). A guava icon appears on the home screen.
4. Open it from the icon. It now works with **no internet**.
5. Open **Settings & Backup** and take the first backup.

> Use normal Chrome (not Incognito). The app asks Chrome to protect its storage from automatic clean-up.

## 4. How to use (the whole daily routine)

**Home** has only a title and two big buttons: **👥 வாடிக்கையாளர்கள் / CUSTOMERS** and **🏷 இன்றைய விலை / TODAY'S RATE** (today's red and white rate is shown on it). A small **BACKUP & MORE** button is at the bottom.

1. **TODAY'S RATE** – every morning (or whenever the market changes) tap it, tap the red or white price, erase and type the new price, tap **SAVE TODAY'S RATE**. A green "SAVED" panel confirms it. The new price is used for new sales only; old sales keep the price they were sold at.
2. **CUSTOMERS** – big cards with name, village and remaining balance. Search by name. New buyer? Tap the green **ADD NEW BUYER**: Name, Village, Phone (optional) and **STARTING BALANCE** (optional – the amount he already owes in your old notebook).
3. **Tap the customer.** The big number is the **முந்தைய பாக்கி / OLD BALANCE**. Two picture buttons show the rate: **RED GUAVA** and **WHITE GUAVA**.
4. **Tap a guava, type the KG.** `10 KG × ₹35 = ₹350` and **TOTAL** appear by themselves. Wrong number? Tap **✏ EDIT**, type again. Tap **✔ SAVE**.
5. **Money screen** – old balance + red + white = **TOTAL**. Customer bought the other guava too? Tap **➕ ADD ANOTHER GUAVA**. Type **MONEY RECEIVED TODAY**; **REMAINING BALANCE** appears by itself (or tap *Paid full amount*). Tap **SAVE**.
6. **FULL HISTORY** (on the customer page) – a date-wise notebook: guava, KG × rate, total, received, remaining balance. Every entry has **✏ EDIT**. The old-notebook amount is shown separately as **STARTING BALANCE** with its own EDIT.

* **BACK button** – every screen has a big white **◀ பின் செல்ல / BACK** at the top left and **HOME** at the top right. BACK always goes to the screen before it: Red/White guava → Customer → Customers → Home. If something typed is not saved, it asks **LEAVE WITHOUT SAVING?** (STAY / LEAVE). The phone's own back gesture follows the same rule.
* **EDIT BALANCE** (customer page, under the old balance) – fixes the starting balance (e.g. ₹1,500 → ₹1,200). Sales and payments are not touched; the correction is kept in a log and shown in FULL HISTORY.
* **MONEY RECEIVED ONLY** – customer paid but bought nothing.
* **Interrupted?** The unfinished sale is saved per customer; the list shows a yellow **"Not finished"** note on that customer.
* **Mistake in an old entry?** FULL HISTORY → **✏ EDIT**: change KG, rate, money received or date. The new balance is shown before saving and all later balances are recalculated. **CANCEL THIS ENTRY** keeps the record (struck through, not counted) and it can be **BROUGHT BACK**. Customers are never deleted.
* **Advance money** – if a customer gives more than they owe, the extra is shown in blue as **முன்பணம் / Advance**.
* Other screens (who owes money, daily notebook, reports, language, demo data) are under **BACKUP & MORE**.

## 4a. Home: six big buttons (speak, tap or type) – v4
Home shows **today at a glance** (red KG, white KG, money received today, total balance), a big **🔊 AI குரல் ON/OFF** switch, and six numbered jobs in the order he works:
1. **➕ புதிய ஆள் சேர் / NEW PERSON** – name → village → old balance (or "இல்லை" = ₹0) → check → added.
2. **🛒 கொய்யா கொடுத்தேன் / GUAVA SOLD** – the name list shows every person's **பாக்கி**. Tap/say the name → the person card shows the balance with a small **✏ pen** (tap it to correct the balance) → ஆமா → day (இன்று / நேற்று / முந்தாநேற்று tiles, or the **calendar with ◀ ▶ month buttons**; days with entries have a dot) → red KG → white KG (or both at once) → check → saved → **"இப்போ எவ்வளவு பணம் கொடுத்தாங்க?"** straight away: say/type the amount, tap a day in **"பாக்கி நாட்கள்"**, or say "இல்லை" / tap **₹0 – not paid now** (nothing is saved for money; it stays in the balance).
3. **💰 பணம் வாங்கினேன் / MONEY RECEIVED** – name (with ✏ pen) → day → amount. **Paying for several days at once:** the "பாக்கி நாட்கள்" card lists unpaid days oldest first (money is counted against the oldest days); tap "up to" a day and that total is filled in, or say any amount. **₹0 / பணம் தரலை** saves nothing. Already entered that day → change it / add another / nothing (changing to ₹0 offers to remove it).
4. **✏ தவறு திருத்து / CORRECT A MISTAKE** – say it in one line, or tap name → entry → part → new number.
5. **💬 உதவி & கேள்வி / HELP & ASK** – a chat (type or 🎤). Answers from the records ("ராணி பாக்கி?", "rani details", "யார் யார் பாக்கி?", "இன்னிக்கு மொத்தம்") and how-to questions ("பணம் எப்படி போடுவது?"), with **👉 DO IT NOW** and **📺 WATCH HOW** buttons. Other questions go to Gemini with the app guide and a short summary of the records. The chat never changes data.
6. **👥 கணக்கு பார் / ACCOUNTS** – customer list → one person: big balance with ✏ pen, buttons (sale, money, correct, full history) and a **day-by-day timeline**: what they bought (red/white KG × rate), money given and the balance after each day. The old picture-button way is folded under "பழைய முறை".

**📺 எப்படி பயன்படுத்துவது? / HOW TO USE** – animated guides (a little phone on screen, a finger shows where to tap, a bubble shows what to say, each step is read aloud in Tamil) for every job, plus questions & answers.

**The ✏ pen** sets the balance to the number he types. It changes only the old-notebook amount (and, if the balance must go lower than that, a separate "pen correction" stored on the customer as `balanceFixPaise`). Sales and payments are never touched; every change is in the audit log and FULL HISTORY.

**Speech: Tamil, English or both mixed.** Names written in English letters are found when said in Tamil ("ராணி" finds "rani", "கவி" finds "kavi") and the other way round. English words work too ("yesterday", "red 10 white 5", "yes", "no", "save"). BACKUP & MORE → Voice assistant → **Spoken language**: Tamil (+ English mixed, default) / any (Whisper decides) / English.

**Noise:** the app listens by itself only after he has tapped 🎤 once, and never on the name list (he taps a name or 🎤). Short noises are ignored, Whisper's "no speech" score is checked, and yes/no words or fillers ("சரி", "ஆமா", "நன்றி") are never taken as a name.
**❓ எப்படி?** on every step screen points a finger at the right button on the real screen and says what to do (shown by itself the first time each job is opened). The 📺 guides are marked DEMO and move only when he taps ⏭ or ▶.
**Chat can write:** "ராணி நேத்து சிவப்பு 10 கிலோ", "kavi 500 ரூபாய் கொடுத்தாங்க", "புது ஆள் செல்வி கடலூர்" → the chat shows what it understood and one button that opens the normal check screen (nothing is saved without ஆமா). "இன்றைய பதிவு" lists today's buyers and payments.

**Voice safety:** after a question the app listens by itself at most 3 times (15 in a row without a touch), then waits for a tap on 🎤. A key the server refuses is not tried again until the app is reopened. Only a Tamil voice is used; with no Tamil voice the app stays silent.

## 4b. Which day, the balance check and UNDO
* Customer page → **எந்த நாள்? / WHICH DAY?** → **TODAY / YESTERDAY / CHOOSE DATE**, then tap red or white guava. The sale is saved on that day, at **that day's rate**. A chosen day resets to today the next day.
* Before every save a **சரியா? / IS THIS CORRECT?** check shows **old balance → new balance** (e.g. ₹500 → ₹800). NO goes back without saving.
* Right after saving there is a big **↩ தவறா? திரும்ப எடு / MISTAKE? UNDO** button. Undo cancels the entry (it stays in FULL HISTORY, struck through, and can be brought back).
* The customer page shows the **LAST ENTRY** with **WRONG? EDIT**.

## 4c. Voice assistant – பேசி போடுங்க / SPEAK IN TAMIL
The buttons always work. Voice is an extra way that talks like a person, one question at a time. Every question is spoken **and** shown in big Tamil letters:
1. **யாருக்கு?** – he says the name. Not in the list → **"புது ஆளா? சேர்க்கட்டுமா?"** → **"எந்த ஊர்?"** → **"சேர்க்கட்டுமா?"** → added.
2. **எந்த நாளுக்கு? இன்னிக்கா, நேத்தா?** (always asked if he did not say it; day buttons too)
3. **சிவப்பு கொய்யா எத்தனை கிலோ?** → "30" / "இல்லை" (big NO RED button too)
4. **வெள்ளை கொய்யா எத்தனை கிலோ?** → "20" / "இல்லை"
5. Read-back with amounts → **சரியா?** → "சரி", or a fix like "இல்ல, வெள்ளை 25"
6. **பணம் எவ்வளவு கொடுத்தாங்க?** → "ஆயிரம்" / "இல்லை"
7. Old balance → new balance → **சேமிக்கட்டுமா?** → "சரி" → saved, then UNDO is available.
If he says everything in one sentence, the questions he already answered are skipped. He can also ask "குமாருக்கு பாக்கி எவ்வளவு?" etc.

**Ears = Groq (free).** His voice is recorded by the app and written down in Tamil by **Groq Whisper Large v3** (`groqKey` in `js/config.js`, free plan, no card; about 2,000 requests / 8 hours of audio per day). Customer names and guava words are sent as hints so names and numbers come out right. The phone then understands short answers itself; Gemini is only asked for long sentences. If Groq fails, that reply goes to Gemini's ears automatically. Test: BACKUP & MORE → Voice assistant → 🎤 MICROPHONE shows what Groq heard and how many seconds it took.

**Like ChatGPT voice:** he taps 🎤 once. After that the app talks and listens by itself:
* **AI ears** – the app records his voice itself and notices when he stops (about 1.3 s of silence). One Gemini call writes down what he said in Tamil *and* understands it. No phone speech service is needed. If he says nothing, it says "கேட்கலை. மீண்டும் சொல்லுங்க" and listens again.
* **AI voice** – if the phone has no Tamil voice, Gemini's Tamil voice is played. Fixed questions are remembered on the phone after the first time (no AI call needed again).
* The sound bar under the 🎤 moves when it hears him.
* BACKUP & MORE → Voice assistant → *Speaking voice* / *Listening*: AUTO (recommended), AI, or PHONE.
* Every sale uses roughly 10 "ears" calls plus a few "voice" calls (fewer once the questions are remembered). If the free daily limit runs out, it falls back to the phone's voice / the buttons.

**Works even when the AI does not:** சரி/இல்லை, days (இன்னிக்கு, நேத்து, முந்தாநேத்து), numbers ("30", "முப்பது", "ஐநூறு"), short fixes ("வெள்ளை 25") and names written in Tamil letters are understood on the phone. The AI is only needed for long free sentences and for matching a Tamil-spoken name to a name written in English letters. Without it, he can say the name and add it as new, or tap the name in the list.

**Test buttons:** BACKUP & MORE → Voice assistant → **🔊 SPEAKER / 🎤 MICROPHONE / 🤖 AI** show exactly what works on that phone (Tamil voice installed? microphone allowed? key working?).

**Setup:** the owner's key is built in (`js/config.js`); a key typed in BACKUP & MORE is used instead. Tamil voice: Android Settings → Text-to-speech → Google → Tamil (India). Microphone: tap Allow the first time.

## 5. How to change guava prices
Home → **TODAY'S RATE** → tap the price, erase, type the new price → **SAVE TODAY'S RATE**. He can do this every day. (If a new price is more than 3× or less than 1/3 of the old one, the app asks "Is this rate correct?" to catch typing slips.) *Old rates* at the bottom of that screen lists past prices.

## 6. Backup & restore (important!)
Clearing Chrome's data or uninstalling the app **can delete the records**. Back up weekly.

* **Back up:** Home → **💾 BACKUP & MORE** → **Download Backup File** (saved in Downloads) or **Share Backup** (send to WhatsApp / Google Drive / email yourself). The last backup date is shown, and the home screen shows a red reminder after 7 days.
* **Restore:** *Settings & Backup* → **Restore from Backup File** → choose the `.json` file. The file is checked first (bad/edited files are rejected and nothing changes). Then choose:
  * **Add missing only (safe)** – adds records that are not on the phone; existing records are never overwritten.
  * **Replace everything** – a safety backup of the current data is downloaded first, then everything is replaced by the file.
* **CSV (for Excel):** customer page → **⬇ CSV** (one customer's account); Daily Notebook / Reports → **⬇ CSV** (records for the chosen dates + summary).


## 6b. ☁ Cloud backup (automatic, free) – on Cloudflare
The backup is stored in **Cloudflare Workers KV** (free plan: 1 GB, 1,000 saves a day – a farm needs about 5–10 MB and well under 300 saves a day). The server part is `cloudflare-worker/backup-worker.js` (a separate Worker; set its address as `backupUrl` in `js/config.js`).

What it does: after every change (checked every 5 minutes, and when the app is closed) the phone replaces one full copy called **latest**, and keeps **one copy per day for 60 days**. If the app is installed on the home screen, Chrome may also save about once a day while the app is closed. An empty phone never overwrites a good copy.

Login = an **email or 10-digit phone number** + a **PIN of 6+ digits** (no SMS). The PIN is never stored, only a salted hash; after 8 wrong PINs the ID is locked for 15 minutes. Each ID sees only its own copies. **Write the PIN down – it cannot be recovered.**

**One-time setup (about 5 minutes, free, no card):**
1. Cloudflare dashboard → **Storage & Databases → KV → Create** → name it `guava-backup`.
2. **Workers & Pages → Create → Pages → Connect to Git** → choose GitHub → `madhanraj211777/guava-farm`.
   Framework preset **None**, build command **empty**, build output directory **`/`** → **Save and Deploy**.
   (The backup cannot run with drag-and-drop upload – Cloudflare only runs the `functions` folder for Git or Wrangler deployments. If your current site was made by drag-and-drop, create this new Git project; you can move your custom domain to it.)
3. The new project → **Settings → Bindings → Add → KV namespace** → Variable name **`BACKUP`** → namespace **guava-backup** → Save.
4. **Deployments → ⋯ → Retry deployment** (a binding works after a new deployment).
5. Open the site on the phone → BACKUP & MORE → **☁ Automatic cloud backup**. The ID is filled in (`gmadhanraj1111@gmail.com`, change it if needed) → type a PIN → **CONNECT** → **Yes, start new**. Home then shows **☁✔ காப்பு: இன்று**.

**If your site is made by uploading the folder (drag-and-drop)** – use a separate backup Worker instead of steps 2–4:
1. KV namespace `guava-backup` (step 1 above).
2. **Workers & Pages → Create → Worker** ("Start with Hello World") → name `guava-backup` → **Deploy**.
3. **Edit code** → delete everything → paste the whole file `cloudflare-worker/backup-worker.js` → **Deploy**.
4. The Worker → **Settings → Bindings → Add → KV namespace** → Variable name **`BACKUP`** → `guava-backup` → **Deploy**.
5. Copy the Worker address (`https://guava-backup.<your-name>.workers.dev`). Opening it in Chrome shows `{"ok":true}`.
6. In your folder, `js/config.js` → `backupUrl: 'https://guava-backup.<your-name>.workers.dev',` → save → upload the folder to your Pages site again.
7. Step 5 above (connect with ID + PIN on the phone).

**Getting the records back** (cleared data, new phone): open the site → BACKUP & MORE → same ID + PIN → CONNECT → choose ⭐ latest (or a day) → **Add missing only**.

Keys: this GitHub repository is public, so the Gemini / Groq keys are not in `js/config.js`. Type them once in the app (BACKUP & MORE → Voice assistant). They stay on that phone and are never in a backup.

## 6c. Expired keys
* **Gemini key** – BACKUP & MORE → Voice assistant → paste the new key → SAVE & TEST (or change `geminiKey` in `js/config.js`).
* **Groq key** (listening) – BACKUP & MORE → Voice assistant → **Groq key** → paste `gsk_…` → SAVE (or change `groqKey` in `js/config.js`). A key the server refuses is not tried again until the app is reopened.

## 6d. Tamil voice (speaking)
Order: the phone's own Tamil voice (free, offline) → Gemini voice (if the key's free plan allows it) → Google Translate's Tamil voice (unofficial; may stop one day) → silent (text stays on screen, and home shows "🔇 தமிழ் குரல் இல்லை").
Best fix: Android **Settings → System → Languages → Text-to-speech → Speech Services by Google → ⚙ → Install voice data → Tamil (India)**, then close and reopen the app.


## 6e. New in v4.1
* **No popup.** ❓ எப்படி? shows a one-line hint inside the page and makes the right button glow.
* **Typing box first** on name / number steps ("⌨ இங்கே எழுதுங்க – தமிழ் / English"), the mic below it. Units are shown in big words: **கிலோ** or **₹ ரூபாய்**.
* **KG / money mix-up check:** more than 150 kg, or less than ₹30, asks once "500 கிலோவா? இது பணம் இல்லையே?".
* **தவறு திருத்து is simpler:** name list → the entry → what to change. New: **🔁 "கிலோ இல்ல, அது பணம்"** (a sale of 500 kg becomes ₹500 money received) and **🔁 "பணம் இல்ல, அது கிலோ"** (a ₹20 payment becomes 20 kg red / white at that day's rate).
* **Voice:** the sound engine is woken on the first tap (before, Gemini's voice could play into a sleeping engine = silence). The page sends no "referrer", which Google's free Tamil voice needs. BACKUP & MORE → Voice assistant → **🔊 Voice test** tries the phone / Google / Gemini voice one by one, shows the exact error, and lets you pick the one you heard.
* **Share backup:** the file is packed before the tap (Chrome refused the share = "permission error"). If sharing is still refused, the file is saved in Downloads with directions to send it by WhatsApp.
* **Night backup:** with ☁ cloud backup connected and the app installed, Chrome may also run the backup in the background about once a day (Periodic Background Sync). It always backs up while the app is open.
* **🌳 கொய்யா பற்றி:** benefits, red / white guava and varieties, growing, pruning and seasons, manure, pests, leaf uses, harvest and selling – each with 🔊 read aloud.
* **📈 சந்தை விலை:** today's guava prices per kg in mandis (Tamil Nadu or all India; his own area first) from the free Government Agmarknet data at api.data.gov.in. Saved for offline. The data does not split red / white. A built-in public sample key is used; for more rows get a free key at data.gov.in and set `dataGovKey` in `js/config.js`.

## 7. Demo mode
*BACKUP & MORE → Load Demo Data* adds 5 sample customers ("… (demo)") with sales and payments so you can practise. *Remove Demo Data* deletes **only** the demo records – your real customers and transactions stay untouched. Do this before real use.

## 8. Accounting rules (how the numbers are made)
* Money is stored as integer **paise**, weight as integer **grams** – no rounding drift.
* `Item total = weight × price at the time of sale`.
* `Customer balance = Σ valid sales − Σ money received with sales − Σ valid payments` (cancelled records ignored). The **same function** feeds Home, Customer account, Pending, Notebook and Reports, so all screens always agree.
* Notebook/Reports keep **sales** (value of guava sold) separate from **money received**, and show payments for older balances separately.

## 9. Files
```
index.html            app shell
manifest.json         PWA install info
service-worker.js     offline cache (version stamped by tools/stamp-version.js)
_headers              Cloudflare Pages: service-worker.js / manifest.json are always re-checked
css/style.css         mobile-first styles
js/core.js            pure logic: money, dates, ledger, summaries, backup validation
js/db.js              IndexedDB (customers, sales, saleItems, payments, priceHistory, settings, auditLogs)
js/data.js            first-run setup + shared loader
js/customers.js   customer list, add/edit buyer, customer page (previous balance + Red/White buttons)
js/flow.js        KG entry screen + money/remaining-balance screen + per-customer unfinished sales
js/history.js     FULL HISTORY (day by day)
js/edit.js        EDIT / cancel / bring back for sales and payments
js/voice-core.js  voice assistant decisions (what to ask, Tamil read-back, all maths) – tested
js/ai.js          Gemini calls: understand text, understand recorded voice, Tamil voice (TTS)
js/audio.js       recorder with silence detection, WAV, playing the AI voice, remembered sentences
js/voice.js       the older SPEAK screen
js/wizard.js      the step-by-step jobs (new person, sale, money, fix, ask) with calendar, ✏ pen, unpaid days
js/chat.js        HELP & ASK chat (records + how-to + Gemini)
js/help.js        animated how-to guides and questions & answers
js/prices.js      TODAY'S GUAVA RATE
js/notebook.js reports.js pending.js   extra screens under BACKUP & MORE
js/backup.js          JSON backup/restore, CSV
js/cloud.js           ☁ automatic cloud backup (phone side)
cloudflare-worker/    ☁ the backup server as a stand-alone Worker (paste in Cloudflare, KV binding BACKUP, set backupUrl).
                      pages-function/ holds the same code as a Pages Function, only for a Git-connected Pages site
                      (rename to functions/api/backup/[[path]].js there). It is NOT in the site folder because an uploaded
                      Workers site refuses a functions folder ("Pages functions are not supported").
js/guava.js           🌳 about guava (Tamil) + 📈 market prices (data.gov.in)
js/demo.js settings.js language.js ui.js app.js
tools/                serve.js, stamp-version.js, make-icons.js
tests/core.test.js    accounting unit tests
assets/icons/         app icons
assets/img/           guava illustrations (red, white) and the farm picture
```

## 10. Privacy
No analytics and no accounts. The Content-Security-Policy allows only the app's own files plus **generativelanguage.googleapis.com** (Gemini) and **api.groq.com** (Groq Whisper, his recorded voice) for the voice assistant. When he uses voice, the sentence he said, the customer names/villages and today's date are sent to Google (the free tier may use this to improve their products). Without a key, nothing is sent anywhere. Backups/CSV leave the phone only when **you** save or share them.

## 11. If Chrome shows ERR_FAILED
**Cause (fixed in v3.1):** Cloudflare static assets redirect `/index.html` to `/` (default `html_handling = "auto-trailing-slash"`). Older versions of `service-worker.js` cached that *redirected* page with `cache.addAll()` and served it for every visit; Chrome rejects a redirected response for a page load, so every visit after the first showed ERR_FAILED (Incognito and freshly cleared phones worked once).
**Now:** the page is stored from `/` (no redirect), redirected or wrong-type responses are never cached or served, page loads try the network first and use the saved copy only when offline, and a missing file can no longer block the update.

**Check the deployment:** on a laptop open `https://<your-site>/service-worker.js` – it must contain `const SHELL = self.registration.scope;`.

**Fixing a phone that is already stuck – WITHOUT losing customer records:**
1. First, if the app ever opens: *BACKUP & MORE → Download Backup File*.
2. In Chrome on the phone open the address **`chrome://serviceworker-internals`**, find your site's address, tap **Unregister**. This removes only the old service worker; customer records (IndexedDB) stay.
3. Open the site again with internet. The new version installs.

**Do NOT use** Chrome → Site settings → *Clear & reset* / *Delete data*: that deletes the customer records stored on the phone too.
