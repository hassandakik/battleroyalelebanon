// Run both rehearsal scripts beneath the same Windows browser supervisor.
import {join} from 'node:path'
import assert from 'node:assert/strict'
const {PREVIOUS_DIST,PAIR_HASHES}=process.env
assert.ok(PREVIOUS_DIST&&PAIR_HASHES,'Set PREVIOUS_DIST and PAIR_HASHES (old Training/South, new Training/South, comma-separated)')
const base=process.argv.slice(0,2)
process.argv=[...base,join(PREVIOUS_DIST,'Lebanon-Training.html')]
await import('./rollback.js')
process.argv=[...base,PREVIOUS_DIST,...PAIR_HASHES.split(',')]
await import('./pair-rollback.js')
