// Quick calls a person gives their squad. Bots act on the latest one from a
// living person on their team; people see it as a notice. The names are the
// wire format: append only. "go" is the squad marker set on the map.
export const calls=['follow','hold','attack','regroup','go']
// How long bots keep to a call, in match ticks (20 a second).
export const callTicks={follow:1200,hold:800,attack:600,regroup:500,go:1200}
// What the squad reads, in English and Lebanese Arabic.
export const callNames={follow:['Follow me','الحقوني'],hold:['Hold here','اثبتوا هون'],attack:['Attack where I look','هاجموا محل ما عم طلّع'],regroup:['Regroup on me','تجمّعوا عندي'],go:['Go to the marker','روحوا عالعلامة']}
// A call as an action key, and back.
export const callKey=kind=>'call:'+kind
export const called=key=>typeof key==='string'&&key.startsWith('call:')&&calls.includes(key.slice(5))?key.slice(5):null
