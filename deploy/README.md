# Room server on Oracle Cloud's free tier

Online rooms are **closed**: `online.json` is empty and no server exists. These are the steps to open them. AGENTS.md also requires the security review (phase 28) and the owner's approval first.

## 1. Oracle account (owner only)

1. Sign up at https://www.oracle.com/cloud/free/ and choose a **home region** near Lebanon. It cannot be changed, and free servers only run there.
2. Create an instance: image **Ubuntu 24.04**, shape **VM.Standard.A1.Flex** marked *Always Free eligible*, 2 OCPUs, 12 GB. "Out of host capacity" means the free servers are taken for now; try another availability domain or later.
3. In its subnet's security list, allow incoming TCP **80** and **443** from `0.0.0.0/0`. Leave SSH (22) limited to your own address if you can.

Do not upgrade the account or pick a shape without the free label if it must stay free. Limits change; check https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm.

## 2. A name

HTTPS needs a name that points to the server's public address: a subdomain you own, or a free one from a dynamic DNS service such as DuckDNS.

## 3. Install, privately

On the server:

```bash
curl -fsSL https://raw.githubusercontent.com/hassandakik/battleroyalelebanon/main/deploy/last961 -o last961
sudo bash last961 install
```

It builds the game from `main`, starts it after every crash or reboot and backs up accounts daily. Nobody else can reach it yet. To try it, run `ssh -L 8080:127.0.0.1:8080 ubuntu@SERVER` on your computer and open http://127.0.0.1:8080/.

## 4. Open

```bash
sudo last961 open rooms.example.com
```

This gets a free certificate and allows only https://battleroyalelebanon.pages.dev to use the rooms. The server's own address also serves the game. If no certificate arrives in 90 seconds it goes back to private.

Then set the same address in `online.json` on `main`; the site connects at its next deployment:

```json
{"server":"https://rooms.example.com"}
```

To close, set it back to `null` and run `sudo last961 close`.

## Running it

| Command | Effect |
| --- | --- |
| `sudo last961 status` | Version, public address, players, last backup |
| `sudo last961 update` | Backs up, builds `main`, restarts. Returns to the old version if the new one does not start. Ends live matches |
| `sudo last961 backup` | Backs up now, besides the daily one. 14 are kept |
| `sudo last961 restore FILE` | Checks and restores a backup, keeping the current accounts beside it |
| `journalctl -u last961` | Server log |

- **Update the server after each site release that touches `src/`.** Browsers and server run the same movement rules, and nothing checks yet that their versions match.
- **Copy backups elsewhere.** They sit on the same disk, and Oracle may reclaim a server that stays under 20% use for seven days. A quiet server can qualify.
- `BRL_MATCHES` in `/etc/last961.env` limits simultaneous district matches to 3 until the real machine has been measured; then `sudo systemctl restart last961`.
- One network may hold 16 sessions. Mobile carriers often put many customers behind one address, so watch for refusals.

## Checks

`tests/server-setup.sh` runs every command, a crash, a damaged backup, a failed build and a version that cannot start on a throwaway ARM Ubuntu 24.04 machine in GitHub Actions, with a test certificate. It first passed on 2026-12-28 (run 52351956869). A real reboot is not part of it; it only checks that the services are set to start. `tests/cross-site.js` plays a room in Chrome with site and server on separate addresses. Neither covers a real certificate, Oracle's network or the internet.
