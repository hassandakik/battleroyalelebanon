#!/usr/bin/env bash
# Installs, publishes, breaks, updates and restores the room server for real.
# Only for a disposable Ubuntu 24.04 machine with systemd; run with sudo from
# a checkout. It changes that machine's firewall, web server and services.
set -euo pipefail
[ "${DISPOSABLE:-}" = yes ] || { echo 'Set DISPOSABLE=yes on a machine you can throw away'; exit 1; }
source=$PWD host=rooms.example.com site=https://battleroyalelebanon.pages.dev
export LAST961_SOURCE=$source LAST961_TEST_CERTIFICATE=1
git config --system --add safe.directory '*'
pass(){ echo "PASS $*"; }
fail(){ echo "FAIL $*"; journalctl -u last961 -u caddy --no-pager -n 40; exit 1; }
web(){ curl -sk -m 5 --resolve "$host:443:127.0.0.1" "$@"; }
code(){ web -o /dev/null -w '%{http_code}' "$@" || true; }
ready(){ for _ in $(seq 40); do curl -fsS -m 2 http://127.0.0.1:8080/health >/dev/null 2>&1 && return; sleep 1; done; fail 'server is not back'; }

deploy/last961 install HEAD
systemctl is-active -q last961 || fail install
! systemctl is-active -q caddy || fail 'nothing may be public after install'
ss -ltnH | awk '{print $4}' | grep -q '^127.0.0.1:8080$' || fail 'must listen on this machine only'
[ "$(ps -o user= -p "$(systemctl show -p MainPID --value last961)")" = last961 ] || fail 'must not run as root'
if runuser -u last961 -- touch /opt/last961/current/x 2>/dev/null; then fail 'server can change its own code'; fi
pass 'install is private, unprivileged and read-only'

! last961 open 'bad host' 2>/dev/null || fail 'accepted a bad name'
# The rule order Oracle's images ship with: refuse everything not allowed.
iptables -A INPUT -p tcp --dport 443 -j REJECT
last961 open $host
[ "$(code https://$host/health)" = 200 ] || fail open
iptables -S INPUT | grep -n 'last961\|REJECT' | head -1 | grep -q last961 || fail 'firewall order'
[ "$(code -H "Origin: $site" https://$host/lobby-status)" = 200 ] || fail 'site refused'
web -D - -o /dev/null -X OPTIONS -H "Origin: $site" https://$host/match | grep -qi "^access-control-allow-origin: $site" || fail preflight
[ "$(code -H 'Origin: https://elsewhere.test' https://$host/lobby-status)" = 403 ] || fail 'stranger accepted'
hello(){ web -H "Origin: $site" -H 'Content-Type: application/json' "$@" -d '{"op":"hello"}' https://$host/match; }
hello | grep -q '"key"' || fail hello
# 16 sessions per network, and a visitor cannot claim another address.
for i in $(seq 20); do last=$(hello -H "X-Last961-Client: 10.0.0.$i"); done
echo "$last" | grep -q '"error"' || fail "visitor address can be forged: $last"
[ "$(head -c 40000 /dev/zero | code -H 'Content-Type: application/json' --data-binary @- https://$host/match)" = 413 ] || fail 'large request accepted'
pass 'public address, site access, session limit and firewall'

kill -9 "$(systemctl show -p MainPID --value last961)"; sleep 4; ready
pass 'restarts after a crash'
for unit in last961 caddy last961-backup.timer; do systemctl is-enabled -q $unit || fail "$unit is not enabled at boot"; done

last961 backup
saved=$(find /var/lib/last961/backups -name '*.sqlite' | head -1)
[ "$(stat -c '%a %U' "$saved")" = '600 last961' ] || fail 'backup permissions'
db=/var/lib/last961/rooftop.sqlite; n(){ /opt/last961/node/bin/node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('$db');$1"; }
n "d.exec(\"INSERT INTO players(pub) VALUES('extra')\")"
[ "$(n 'console.log(d.prepare("SELECT count(*) n FROM players").get().n)')" = 1 ] || fail insert
last961 restore "$saved"
[ "$(n 'console.log(d.prepare("SELECT count(*) n FROM players").get().n)')" = 0 ] || fail restore
head -c 5000 /dev/urandom > /tmp/bad.sqlite
! last961 restore /tmp/bad.sqlite 2>/tmp/bad.log || fail 'restored a damaged file'
grep -q 'nothing changed' /tmp/bad.log || fail 'a damaged file must be refused before stopping the server'
# Readable, but not an accounts database this server can use.
/opt/last961/node/bin/node -e "const {DatabaseSync}=require('node:sqlite');new DatabaseSync('/tmp/odd.sqlite').exec('CREATE TABLE players(x)')"
! last961 restore /tmp/odd.sqlite 2>/tmp/odd.log || fail 'restored a foreign database'
grep -q 'previous accounts are back' /tmp/odd.log || fail "foreign database: $(cat /tmp/odd.log)"
ready; pass 'backup, restore and damaged file'

# A version that cannot start must leave the old one running.
work=$(mktemp -d); git clone -q "$source" "$work/repo"; cd "$work/repo"
git config user.email test@example.com; git config user.name Test
before=$(readlink -f /opt/last961/current)
echo 'throw Error("broken on purpose")' >> server/local.js; git commit -qam broken; git push -q "$source" HEAD:refs/heads/setup-broken
! last961 update setup-broken || fail 'kept a broken version'
[ "$(readlink -f /opt/last961/current)" = "$before" ] || fail 'did not go back'
[ "$(code https://$host/health)" = 200 ] || fail 'offline after a failed update'
git reset -q --hard HEAD~1; echo 'throw Error("cannot build")' >> preview.js; git commit -qam unbuildable; git push -q "$source" HEAD:refs/heads/setup-unbuildable
! last961 update setup-unbuildable || fail 'accepted a failed build'
[ "$(readlink -f /opt/last961/current)" = "$before" ] || fail 'switched to a failed build'
git reset -q --hard HEAD~1; echo >> README.md; git commit -qam good; git push -q "$source" HEAD:refs/heads/setup-good
last961 update setup-good
[ "$(readlink -f /opt/last961/current)" != "$before" ] || fail update
[ "$(code https://$host/health)" = 200 ] || fail 'offline after update'
pass 'update, and return to the old version after a bad one'

last961 close
! systemctl is-active -q caddy || fail close
! iptables -S INPUT | grep -q last961 || fail 'firewall left open'
[ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/lobby-status)" = 200 ] || fail 'private access'
last961 status
pass close
