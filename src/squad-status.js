// Reuse the live region. Altitude and the ring timer change much more
// frequently than individual teammates' health.
export function squadStatus(line,players,self,watch){
 const panel=document.getElementById('matchStatus')
 if(!panel.firstChild)panel.append(document.createTextNode(''))
 const header=panel.firstChild
 let i=0
 for(const p of players){
   if(p===self||p.team!==self.team)continue
   const hp=Math.max(0,Math.ceil(p.hp))
   let badge=panel.children[i++]
   if(!badge){
     badge=document.createElement('b')
     if(i>1)panel.append(' ')
     panel.append(badge)
   }
   if(p===watch){
     if(!badge.hasAttribute('aria-current'))badge.setAttribute('aria-current','true')
   }else if(badge.hasAttribute('aria-current'))badge.removeAttribute('aria-current')
   const name=p.id+' '+(hp||'out')
   if(badge.textContent!==name){
     badge.textContent=name
     badge.style.setProperty('--hp',hp+'%')
     badge.className=hp>35?'':hp?'hurt':'out'
   }
 }
 while(panel.children.length>i){
   panel.lastChild.remove()
   if(panel.lastChild!==header)panel.lastChild.remove()
 }
 const text=line+(i?'\n':'')
 if(header.data!==text)header.data=text
}
