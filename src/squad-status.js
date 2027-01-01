// Reuse the live region. Altitude and the ring timer change much more
// frequently than individual teammates' health.
export function squadStatus(line,players,self,watch){
 const panel=document.getElementById('matchStatus')
 if(!panel.firstElementChild){
   for(const name of ['squadSummary','squadRoster']){
     const part=document.createElement('div')
     part.className=name
     panel.append(part)
   }
 }
 const [header,roster]=panel.children
 let i=0
 for(const p of players){
   if(p===self||p.team!==self.team)continue
   const hp=Math.max(0,Math.ceil(p.hp))
   let badge=roster.children[i++]
   if(!badge){
     badge=document.createElement('b')
     if(i>1)roster.append(' ')
     badge.append(document.createElement('span'),document.createTextNode(''))
     roster.append(badge)
   }
   if(p===watch){if(!badge.hasAttribute('aria-current'))badge.setAttribute('aria-current','true')}
   else if(badge.hasAttribute('aria-current'))badge.removeAttribute('aria-current')
   const label=badge.firstElementChild
   if(label.textContent!==p.id){label.textContent=p.id;label.title=p.id}
   const health=' '+(p.down&&hp?'down':hp||'out')
   if(badge.lastChild.data!==health){
     badge.lastChild.data=health
     badge.style.setProperty('--hp',hp+'%')
     badge.className=hp>35&&!p.down?'':hp?'hurt':'out'
   }
 }
 while(roster.children.length>i){
   roster.lastChild.remove()
   if(roster.lastChild)roster.lastChild.remove()
 }
 const text=line+(i?'\n':'')
 if(header.textContent!==text)header.textContent=text
}
