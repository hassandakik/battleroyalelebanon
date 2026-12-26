import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'

// Optional Linux deployment setting. Never alter another process, change
// priorities, or silently run a qualification trial with a failed binding.
export function schedule(cpu=process.env.BRL_SERVER_CPU){
 if(cpu===undefined)return
 if(process.platform!=='linux'||!/^\d{1,5}$/.test(cpu))throw Error('Expected one Linux CPU number')
 execFileSync('taskset',['-apc',cpu,String(process.pid)])
 const actual=readFileSync('/proc/self/status','utf8').match(/^Cpus_allowed_list:\s*(.*)$/m)?.[1]
 if(actual!==cpu)throw Error('Could not bind room server to requested CPU')
 console.log('Room server CPU',actual)
}
