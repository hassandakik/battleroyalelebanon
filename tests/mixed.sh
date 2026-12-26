#!/usr/bin/env bash
# Linux only. Use distinct sets of allowed CPUs for the server, HTTP drivers
# and software rendering. Include both real-browser suites during the sweep.
set -eu
: "${BRL_SERVER_CPU:?Specify a single Linux server CPU}"
: "${BRL_CLIENT_CPUS:?Specify HTTP driver CPUs}"
: "${BRL_RENDER_CPUS:?Specify renderer CPUs}"
export BRL_SERVER_CPU
taskset -c "$BRL_RENDER_CPUS" node tests/multiround.js &
rounds=$!
taskset -c "$BRL_RENDER_CPUS" node tests/multiround.js --squads &
squads=$!
status=0
taskset -c "$BRL_CLIENT_CPUS" node tests/load.js || status=1
taskset -c "$BRL_CLIENT_CPUS" node tests/load.js --endurance || status=1
wait "$rounds" || status=1
wait "$squads" || status=1
exit "$status"
