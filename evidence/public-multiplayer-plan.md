# Public multiplayer: what is built, what it risks, and what is still required

2027-01-02 · local commits on top of `claude/eager-pasteur-fhgr9e` (`d6f3445`) · Node 24.24.0 · Linux · Chromium 143 with SwiftShader

**Status in one paragraph.** A server list, ranked play and Google sign-in now exist in the repository and work against the local room server (`node server/local.js`) on one machine. Nothing is public. No server was started for anyone else, no host was provisioned or configured, no Google client ID exists, no external service was contacted, and the hosted static site (Cloudflare Pages) is unchanged in behaviour: it still has no room server, shows "Online rooms are not open on this site yet", and never loads the new lobby code. This document is a plan and a review by the same session that wrote the code. It is not the independent security review that phase 28 requires, not a load qualification, and not an acceptance of anything on physical devices.

## 1. What was built and how each part is switched on

| Part | Where | On by default? | Switch |
|---|---|---|---|
| Server list | `server/hub.js` (`list`, `listing`), `src/server-list.js`, `src/lobby-online.js`, `src/rooms.js` | On whenever a room server runs; absent on the static site | none: it is part of the room server |
| Ranked play | `server/rating.js`, `server/accounts.js`, `server/hub.js`, `server/district-worker.js`, `server/district-host.js`, lobby card in `src/lobby-online.js`, `#rankedQueue` in the district room panel | On whenever a room server runs with its ledger; absent on the static site | none; the numbers are named constants at the top of `server/rating.js` |
| Google sign-in | `server/google.js`, `server/hub.js` (`googleChallenge`, `googleLink`, `googleRestore`, `googleUnlink`), box in `src/lobby-online.js` | **Off.** | `GOOGLE_CLIENT_ID` in the room server's environment |

How the static site stays untouched. `lobby.html` carries `<meta name="rooms" content="off">`; only `server/local.js` rewrites it to `on` in the pages it serves. The lobby asks for `lobby-online.js` only when that mark is `on` **and** `/lobby-status` answered like a room server. The file is emitted into `dist/` by the build and would be uploaded with the static site, but no hosted page requests it; `tests/server-list-browser.js` checks both conditions (mark off with a live status, and no status at all). The lobby's first HTML response grew from 11,998 to 12,083 bytes gzip against its 12,288 budget (`node tests/lobby-http.js`); two exact duplicate CSS rules were removed from `lobby.html` to help pay for the hook and for a fix that makes the lobby open one session instead of racing for two. That leaves about 200 bytes of headroom, which the next lobby change must respect.

### New hub operations

All are JSON `POST /match` bodies with the session `key`, like every existing operation, and count against the existing 40 requests per second per session.

| Operation | Who | Own limit | Answer |
|---|---|---|---|
| `list` | any session, in a room or not | once per second per session; rows rebuilt at most every half second for everyone | `{rooms:[…≤30], more}`. A row: `kind` (`queue`, `room`, `live`), `mode`, `size`, `cap`, `people`, `state` (`lobby`, `running`, `over`), `age` in seconds, `open`, and for district rooms `area`, `skill`, `transport`, `plant`, `ladder`. Only a listed invite room carries its `code`. No person, session or account appears. Rooms the asker is banned from or blocked out of are left out. |
| `listing {listed}` | host of an invite room | once per second | the room reply, with `listed:true` when on |
| `queue {…,ladder:true}` | signed-in profile, district battle royale only | as `queue` | the room reply with `ladder:true`, `rated`, and after a result `rank:{change,rating,tier,place,squads}` for the asker only |
| `leaderboard` | any session | once per two seconds per session; top rows read from the ledger at most every five seconds for everyone | `{season,ends,top:[…≤20 {place,name,rating,tier,games}],self,rule}`; `self` only for a signed-in asker. Names are the existing "Cedar N" display names. |
| `googleChallenge` | any session not in a room | once per second | `{nonce,google,clientId}`, or the error "Google sign-in is not configured" |
| `googleLink {credential}` | signed-in profile | one per challenge | the profile with `social.google:true` |
| `googleRestore {credential,pub,proof}` | guest session | one per challenge | the restored profile; the device key is linked to it |
| `googleUnlink` | signed-in profile | once per five seconds | the profile with `social.google:false` |

`GET /lobby-status` gains a `google` field holding the client ID when, and only when, one is configured. `GET /lobby-online.js` serves the lobby extras under the same Host and Origin checks as every other route.

### Ledger migration

New tables, created with `CREATE TABLE IF NOT EXISTS` when the ledger is opened; no existing table or column changes:

- `ratings(player, season, rating, games, last, peak, updated)` with an ordering index;
- `rated_results(game, player, season, place, squads, kills, change, at)`, the once-only record of a settled match, pruned after 90 days by the existing hourly prune;
- `google_links(player PRIMARY KEY, subject UNIQUE, linked)`, where `subject` is an HMAC-SHA-256 hex digest;
- `ledger_secrets(name, value)`, holding the random salt for that HMAC, created when the first Google identity is linked.

A ledger written before this work opens with its rows unchanged and everyone unplaced at 1000 (`tests/rating.test.js` builds one with the first schema and reads it back with the old query afterwards). An older server ignores the extra tables. As the README already says for moderation: back the file up before upgrading.

### Environment variables

Existing, unchanged: `PORT`, `BRL_ORIGIN`, `BRL_BIND`, `BRL_DATA`, `BRL_MATCHES`, `BRL_CLIENT_HEADER`, and the tuning and diagnostic ones `BRL_SERVER_CPU`, `BRL_ENCODE_DUTY`, `BRL_TERRAIN_POOL`, `BRL_SOLVER_PROFILE`, `BRL_PHYSICS_PROFILE`.

New:

- `GOOGLE_CLIENT_ID`: a Google "Web application" OAuth client ID. Public by design (browsers see it). Unset means Google sign-in does not exist. A malformed value stops the server at start rather than running half-configured.
- `BRL_GOOGLE_PEPPER`: optional secret mixed into the stored hash of a Google subject, so the ledger file alone cannot confirm whether a given Google account is linked. Changing or losing it orphans every existing Google link (profiles themselves are unaffected and can link again).

**No client secret is used.** Google issues one alongside a web client ID; this design never reads it, and it must not be put in the environment, a file or a commit.

### The ranked rule, as implemented

Constants in `server/rating.js`: start 1000; every bot 900; a rated match needs 3 squads that each hold a signed-in profile; K from 40 down to 16, one less per match played; eliminations are a tenth of the score and at most five count; leaderboard of 20; seasons of 28 days shared with the battle pass; a new season starts halfway back to 1000.

`change = round(K × (score − expected))`, with `score = 0.9 × (squads − place)/(squads − 1) + 0.1 × min(5, eliminations)/5` and `expected = 1/(1 + 10^((field − own)/400))`, where `own` is the squad's average rating (bots in its empty seats included) and `field` the average of all other squads. No match can move a rating by more than K. Ratings never go below zero.

What counts: only a room made by `queue` with `ladder:true` (public, district battle royale, Regular bots forced by the server), whose match the hub itself started and stepped. Where the operator's proxy names each visitor's network (`BRL_CLIENT_HEADER`), squads that share a network count as one squad towards the three; a match that falls short still starts and is shown as "This match is not ranked". The place comes from `state.places` as written by `src/royale.js` on the server's own worker thread. A person who leaves or times out while the match runs is scored at once as the next squad out, unless a squad mate is still in the room, in which case they take the squad's final place. A match whose worker failed changes nothing. The host of a ranked queue cannot remove anyone while a rated match runs. Invite rooms, ordinary queues, the featured queue, Sabotage 3D and all rooftop modes are never rated; no rating code path exists for them. There is no request that carries a result: `tests/rating.test.js` sends forged fields and invented operations and shows the ledger unmoved.

## 2. Threat review

Scope: the three features, and what changes when `server/local.js` is reachable from the internet instead of loopback. Items are marked **[built]** (a control exists and has a test), **[partly]**, or **[open]** (nothing in the repository addresses it). "Open" items are the substance of what a real review must look at; I have not tried to attack a running public instance, because none exists.

### Authentication and sessions

- **[built]** A session is a 24-byte random key issued by `hello` and sent in the JSON body, not a cookie, so cross-site requests cannot ride on it. Requests with an `Origin` header other than the server's own are refused (403). Profiles are an ECDSA P-256 device key whose private half is non-extractable in the browser; sign-in is a single-use challenge bound to the session (20 s).
- **[built]** Google: RS256 only, `alg` checked before any key is touched (so `none` and HS256-with-the-public-key fail), key taken only from the fetched set (a `jwk`/`jku` in the token is ignored), ≥2048-bit RSA only, `iss`, `aud`, `azp`, `exp`, `iat`, `nbf` with 60 s skew, a maximum token age, a 4 KiB size cap, and a nonce that is random per challenge, bound to one session, single-use and dead after five minutes. A refusal says only "Google sign-in was not accepted".
- **[partly]** Restoring by Google links the new device's key without any confirmation on the original device. That is the point of recovery, but it means **whoever controls the Google account controls the profile**. The original device can remove linked devices afterwards; nothing notifies it, and removing devices does not unlink the Google account, so a removed device can return through Google until the account is unlinked as well. A browser that already holds a different server profile cannot restore another one ("This device already belongs to another profile"), as with link codes. The four-device limit and the 64-key lifetime limit apply.
- **[open]** The session key is kept in `sessionStorage` across the lobby-to-game and town-to-town page loads (existing behaviour). Any script injection on the origin can read it. There is no Content-Security-Policy beyond `frame-ancestors 'none'` to contain one; see 2.9.
- **[open]** Primary-device succession and account deletion do not exist. If the original device is lost, a profile restored by Google is permanently a "linked" device and cannot revoke others.
- **[open]** Profiles are free and unlimited. Anything keyed on "a signed-in profile" (ranked eligibility, friend limits, suspensions) can be evaded with a new browser profile.

### Rate limits and denial of service

- **[built]** 16,000-byte request bodies, 10 s request and 5 s header timeouts, 384 connections, 256 sessions, 128 new sessions per second, 40 requests per second per session, per-operation limits listed above, at most 16 sessions per network when `BRL_CLIENT_HEADER` names a header the proxy always overwrites.
- **[open] Session table exhaustion.** 256 sessions is the whole server. Without `BRL_CLIENT_HEADER` one client can take them all in two seconds; with it, 16 addresses can, and IPv6 gives anyone a /64. There is no proof of work, no queue and no per-prefix limit. A public server can be made unavailable to everyone by one person with a script. This needs a limit at the proxy and probably per-/64 accounting in the hub.
- **[open] District capacity exhaustion.** `BRL_MATCHES` (six by default) district worker threads serve everyone. A single session can create an invite room and start a bot-filled match alone, so six sessions hold all district capacity for as long as they keep polling. Nothing limits matches per network or per profile.
- **[open] Cost per player.** Each player polls 20 times a second over HTTP; the measured arena rooms sent 10–70 kB/s of reply payload per player on loopback (`evidence/local-rooms.md`). District snapshot sizes and CPU per match on a small shared host were not measured in this work. Replies are not compressed. On a host with an egress allowance this is the number that decides how many people fit; see section 4.
- **[open]** `/lebanon.bin` (2.7 MB) and the two game pages (about 2.1 and 2.5 MB gzip) are served to anyone without a session. The ETag only helps honest browsers. A public host should put them behind the proxy's cache and a request limit.
- **[built]** The server list adds little: one bounded pass over the rooms at most every half second however many people ask, 30 rows at most.
- **[built]** Google key downloads cannot be driven by the public: an unknown key id triggers at most one download per minute, concurrent requests share it, and a failed download yields a refusal.

### Input validation

- **[built]** Every operation checks the type and range of what it reads; movement commands go through the shared `src/orders.js` list on the server; chat is stripped of control characters and cut to 140; a row of the server list is rebuilt field by field in the browser (`src/server-list.js`) before it is shown or turned into a request, and only as text (`textContent`), never HTML. The lobby-to-game note in `sessionStorage` is parsed by the same checker and dropped if it is for another map.
- **[partly]** Errors: `server/local.js` returns an exception's message to the client unless it has a `code`. Messages from unexpected input (a `TypeError` text, say) can therefore reach a browser. They contain no secrets that I found, but a public server should answer from a fixed list.
- **[open]** Voice signalling relays up to 12,000 characters of SDP between room members unchanged. Voice is opt-in and peer to peer, which **reveals each participant's network address to the others**. For a public server, voice should stay off or go through a relay the operator controls.

### Cheating surface

- **[built]** The server owns positions, hits, loot, vehicles, the ring and the result. Browsers send inputs. Rivals beyond 240 m are not sent.
- **[open]** Nothing detects automated input. An aim bot or trigger bot is a browser script away. Rivals within 240 m are sent whether or not a wall is between, so a modified client can draw them. Shots are accepted against positions up to half a second old. None of this is new, but ranked play gives it a prize. There is no anti-cheat, no tool I know of in the repository for reviewing a finished district match, and no way to void one.

### Abuse of ranked

- **[built]** Results only from the server's own match; once per match and profile; bounded by K; bots at a fixed 900 so a field of bots pays less and less as a rating rises (computed with `change()`: a 1300 profile in its first match gains 0 for winning an all-bot field of twenty, +4 with five eliminations, and loses 17 for finishing tenth; after thirty matches those are +1 and −7); leaving costs the result; a host cannot kick rivals mid-match; failed matches void.
- **[partly] Three profiles, one person.** "Three squads with a signed-in profile" can be three browser profiles on one machine. The throwaway squads go out first; the main profile then plays a field of bots. The gain per match is the bounded bot-field gain above, so this farms a rating up to roughly the point where the bot field stops paying, and it fills the leaderboard of a small server with one person's profiles. When the operator has set `BRL_CLIENT_HEADER`, squads that share a network address count once, so the three squads must come from three addresses (`tests/rating.test.js`); on loopback, or without the header, nothing is known and the check does not apply. Different networks are cheap too (a phone on mobile data, a VPN), and two honest friends on one home connection in different squads count as one squad, so this raises the cost, has a price, and does not close the hole.
- **[open]** Win trading between real people, boosting a friend in a squad (squad average softens it), smurfing with fresh profiles, going idle instead of leaving, and queueing at quiet hours to meet only bots are not addressed. There is no minimum match length, no idle detection, no placement-match period hidden from the board, and no way for the operator to reset or remove a rating short of editing the database.
- **[open]** Suspended profiles stay on the leaderboard.
- The missions and outfit text in the existing battle pass say "ranked match" for what the code calls a credited match (profiles on opposing teams). That wording predates this work and now sits beside a real ladder; it should be reworded before a public launch.

### Data stored and privacy

What the ledger holds after this work: a profile number, the device public keys, played/wins/kills/XP, match credit ids, blocks, friendships, reports (owner, target, reason, room code, time, decision), pass and outfit progress, ratings per season, 90 days of rated results, and for Google a keyed hash and a date. It holds no email address, name, picture, password, chat, voice, or network address. The room server writes no per-request log. Session keys, the Google challenge and the server list live in memory only.

- **[built]** From a Google token only `sub` is read, and only its HMAC is stored (`tests/google.test.js` dumps every table and searches for the subject, the email, the name, the picture URL and the pepper).
- **[open] No privacy notice exists.** One is required before any public use, and again before Google sign-in is switched on. It must say at least: what is stored (the list above) and for how long; that a device key identifies a browser profile; that display names are the profile number; that reports are kept 30 days and rated results 90; that pressing **Sign in with Google** loads a script from `accounts.google.com`, at which point Google receives the visitor's address, browser details and the site's origin and may set its own cookies under its own policy; that the site receives a signed statement from Google, reads only the account's subject number, and keeps only a one-way keyed code made from it; that unlinking deletes that code; who the operator is and how to ask for deletion.
- **[open] No deletion path.** There is no operation or tool that removes a profile and its rows. Needed before public use.
- **[open]** The proxy in front of a public server will log addresses. Its retention is the operator's decision and belongs in the notice.
- **[open]** Opt-in voice discloses addresses to peers (above).

### Moderation

- **[built]** Mute, block, report with a reason, host removal, a private case queue on the operator's machine, 24-hour suspensions that close the suspended profile's sessions.
- **[open]** One operator with a command-line tool is the whole moderation staff. Guest reports are memory-only. A suspension is evaded with a new profile. There is no word filter and no review of listed room names (rooms have no names, which helps: the server list shows only map, mode and numbers, so it cannot carry abuse text).

### Secrets handling

- `GOOGLE_CLIENT_ID` is not a secret. `BRL_GOOGLE_PEPPER` is; it must be set through the host's secret store, never committed, and backed up with the ledger (separately from it). The ledger file and its directory (`0700`, outside the repository) are the only durable secrets on disk: device public keys are public, but the salt and the social graph are not for publication. `.gitignore` already excludes `*.sqlite` and `.env*`.
- **[open]** No backup, restore or rotation procedure exists for a public ledger (phase 30).

### 2.9 Content-Security-Policy changes Google sign-in would need (not made)

Today the room server sends `Content-Security-Policy: frame-ancestors 'none'` and nothing else, and the static site sends no policy, so Google's script would load wherever a client ID is configured. A public server should first get a real policy, and that policy then has to allow exactly this for the lobby page, as Google documents for its Identity Services library:

```
script-src  'self' <hashes of the page's own inline scripts> https://accounts.google.com/gsi/client;
frame-src   https://accounts.google.com/gsi/;
connect-src 'self' https://accounts.google.com/gsi/;
style-src   'self' 'unsafe-inline' https://accounts.google.com/gsi/style;
frame-ancestors 'none'
```

and, if a `Cross-Origin-Opener-Policy` is ever set, it must be `same-origin-allow-popups` for the sign-in window to report back. The game pages should get their own policy without any Google entry. The single-file pages use inline module scripts, so the policy needs their hashes (computed at build time) rather than `'unsafe-inline'`. None of this has been written or tested. The static site must not get any Google entry at all: it never shows the button.

## 3. What is still required before any public launch

None of the following is done. The repository's rules make each a gate, and this work closes none of them.

1. **Owner approval** of a public service at all, of the host, and of each switch (AGENTS.md; CLAUDE_HANDOFF.md item 6).
2. **Independent security review (phase 28)** by someone other than the author, of the room server as exposed to the internet and of the three features here. Section 2's open items are a starting list, not its result.
3. **Fixes that review will certainly ask for**: per-network and per-prefix limits on sessions and on district matches; a fixed error vocabulary; a Content-Security-Policy; account deletion; the privacy notice; a decision on voice.
4. **Load tiers (phase 23)** rerun on the chosen host, over the real internet: 8–16, 32, 50 and 100 people as measured targets, with loss, latency and reconnects, and separately the number of simultaneous district matches the host's CPU and memory sustain. The existing numbers are loopback measurements on one machine. District rooms are capped at 16 people and 100-player online rooms are explicitly still open in the handoff.
5. **Bandwidth and cost** measured per player-hour for district matches on that host, against its allowance.
6. **Real devices (phases 02, 04–07, 29)**: the lobby cards, the server list, the ranked queue and the room panel on an actual iPhone in Safari, a lower-end Android phone in Chrome and a desktop with a GPU; touch targets, safe areas, rotation, and a full ranked match end to end between real devices. Everything here was looked at in software Chromium at 1280×800 and 390×844 only. The lobby has no controller navigation (it never had), so controller use of these cards is the browser's own focus handling and was not tested with a controller.
7. **Google, for real**: a client ID, an authorised origin, Google's actual button and consent screen in Safari, Chrome and Firefox, third-party-cookie and popup-blocker behaviour, and a key rotation observed in production. All of that was replaced by stand-ins here.
8. **Ranked, for real**: a season with real people; a look at how ratings distribute; an operator tool to void a match and to reset or remove a rating; the anti-abuse items in section 2.
9. **Operations (phase 30)**: backups and a restore drill for the ledger, monitoring, an update and rollback procedure for the room server, and a moderator who is reachable.

## 4. Free-only hosting proposal

What the room server needs: one long-running Node 24 process with worker threads (one per district match; the memory and CPU each needs on a small host were not measured in this work), a **persistent disk** for `BRL_DATA`, HTTPS on a stable hostname, and to be the **same origin** as the pages it serves. The room server serves its own lobby and game pages from `dist/`; the Cloudflare Pages site stays a separate, static site and would at most link to it.

My knowledge of providers' free allowances may be out of date. Every figure below must be checked against the provider's current terms by the owner before anything is provisioned; "confirm zero-cost limits before provisioning" is already a phase 30 rule.

| Option | Why consider it | Limits as I last knew them | Verdict |
|---|---|---|---|
| **A. The owner's own always-on computer behind a free Cloudflare Tunnel** | No new account beyond the Cloudflare one the project already has; the ledger stays on the owner's disk; can be stopped in a second; the tunnel supplies HTTPS and hides the home address; `BRL_CLIENT_HEADER=cf-connecting-ip` is honest there because the tunnel is the only way in | Needs a hostname on a domain in the owner's Cloudflare account (a `pages.dev` name cannot point at a tunnel; throwaway `trycloudflare.com` names change on every start, so invites and Google origins break); uptime and uplink are the owner's; the machine is reachable from the internet through the tunnel and must run nothing else sensitive | **Proposed for a first invite-only trial**, after the gates in section 3 |
| **B. An "always free" virtual machine** (for example the Arm instances one large cloud offers) with Caddy for HTTPS | Real CPU and memory, a persistent disk, always on | Sign-up needs a payment card; free capacity is not always available; idle instances have been reclaimed; outbound traffic has a monthly allowance; needs a hostname | Proposed only if the trial shows demand; same gates |
| **C. A free "web service" tier on a platform host** (Render and similar) | Easiest to set up from a repository | As I last knew them: the service sleeps when idle and takes up to a minute to wake; **no persistent disk on the free tier**, so every restart or deploy erases profiles, ratings and links; a fraction of one CPU and 512 MB, which is unlikely to run even one district match at 20 Hz | **Not proposed** for anything with profiles. At most a guest-only rooftop demo, which nobody has asked for |
| **D. A very small free VM** (1 GB memory, shared CPU, about 1 GB of outbound traffic a month) | Persistent | The traffic allowance is hours of play for a handful of people at the measured 10–70 kB/s each | **Not proposed** |

An example of option A, for the shape of it only. **Nothing reads this, and none of it has been run or applied:**

```sh
# On the owner's machine, after every gate in section 3:
npm ci && npm run preview:offline
BRL_ORIGIN=https://rooms.example.org BRL_BIND=127.0.0.1 PORT=8080 \
BRL_DATA=/var/lib/brl BRL_MATCHES=2 BRL_CLIENT_HEADER=cf-connecting-ip \
node server/local.js
# and, separately, a Cloudflare Tunnel that maps rooms.example.org to http://127.0.0.1:8080
```

and of option C, to show why it is not proposed (**an illustration, not a file in use; it has not been applied and must not be without owner approval**):

```yaml
# render.yaml (example only, never applied)
services:
  - type: web
    name: last961-rooms
    runtime: node
    plan: free              # sleeps when idle; no disk: the ledger would be erased on every restart
    buildCommand: npm ci && npm run preview:offline
    startCommand: node server/local.js
    healthCheckPath: /health
    envVars:
      - key: BRL_BIND
        value: 0.0.0.0
      - key: BRL_ORIGIN     # must be the service's own https address
        sync: false
      - key: BRL_DATA
        value: /tmp/brl     # not persistent on this plan
      - key: BRL_MATCHES
        value: "1"
```

## 5. What only the owner can do

1. Decide whether there will be a public room server at all, and approve one hosting option in writing.
2. Provide a hostname on a domain the owner controls, and the account on the chosen host or tunnel.
3. Commission the independent security review and accept or reject its findings.
4. Approve the privacy notice text and name the operator and a contact address in it.
5. Name who moderates, and how they are reached.
6. In Google Cloud, under the owner's own Google account: create a project; fill in the OAuth consent screen (application name, support email, the domain, a link to the privacy notice); create an OAuth client ID of type "Web application"; add the room server's exact `https://` origin (and nothing else) under **Authorised JavaScript origins**; add no redirect URI, and leave the client secret Google shows unused (the ID-token button needs neither). While the consent screen is in testing, only listed test accounts can sign in.
7. Set the environment on the host: `BRL_ORIGIN`, `BRL_BIND`, `PORT`, `BRL_DATA`, `BRL_MATCHES`, `BRL_CLIENT_HEADER`, and only when Google sign-in is to exist, `GOOGLE_CLIENT_ID` and a long random `BRL_GOOGLE_PEPPER` kept in the host's secret store and in the owner's own backup.
8. Provide the physical devices and people for the device and ranked checks in section 3.
9. Give the final go-ahead for a public launch (phase 30).

## 6. What was checked for this work, and what was not

Checked, all on one Linux machine against the local room server:

- `node --test tests/server-list.test.js tests/rating.test.js tests/google.test.js`: what the list shows and hides, its limits, the rating arithmetic, eligibility, disconnects, forged requests, storage across restarts, an old ledger, key rotation, a valid token and each refused kind (wrong audience, wrong issuer, expired, bad signature, `alg: none`, HS256 signed with the public key, unknown key id), challenge replay, and an unconfigured server making no outside request (`tests/google.test.js` replaces `fetch` with one that records every address and refuses any that is not the test's own server).
- `tests/server-list-browser.js`, `tests/ranked-browser.js`, `tests/google-browser.js` in software Chromium at desktop and phone widths, with keyboard and emulated touch. The ranked test starts a real rated match on a district worker thread and leaves it; it does not play a match to its end in a browser. It also holds the lobby's first greeting back to show that the lobby and its extras share one session. The Google test answers the browser's request for Google's script with a stand-in and signs tokens with a key made in the test.
- The existing lobby, district and Sabotage 3D room browser tests, the package checks and the full unit suite (counts in the hand-over report for this work).

Not checked: anything over a real network; any public host; Google's real service in any form; physical phones, tablets, controllers or GPUs; more than three signed-in people; a complete ranked match between browsers; a season boundary in a running server (only in the ledger test); behaviour under attack; accessibility beyond keyboard reachability, labels and live regions being present.
