// The offline range runs at the same 60 Hz as the controller.
export const actionTicks={reload:102,heal:90}
export const limits={ammo:144,med:4,plate:3,optic:1,grip:1}
export const names={ammo:'Rounds',med:'First aid',plate:'Armor',optic:'2× optic',grip:'Grip'}
export function loadout(){
  const bag={ammo:48,med:1,plate:0,optic:0,grip:0}
  const state={hp:100,armor:0,mag:24,cool:0,reload:0,kick:0,heal:0,shots:0,aim:false,eliminated:false,bag}
  function transfer(src,dst,item,n,cap){
    if(state.eliminated||!Object.hasOwn(limits,item)||!Number.isSafeInteger(n)||n<1)return 0
    const amount=Math.min(n,src[item]||0,cap-(dst[item]||0))
    if(amount<=0||!Number.isSafeInteger(amount))return 0
    dst[item]=(dst[item]||0)+amount;src[item]-=amount
    return amount
  }
  return Object.assign(state,{
    take(crate,item,n){return transfer(crate,bag,item,n,limits[item])},
    drop(crate,item,n){
      const moved=transfer(bag,crate,item,n,Number.MAX_SAFE_INTEGER)
      if(!bag.optic)state.aim=false
      if(!bag.med)state.heal=0
      if(!bag.ammo)state.reload=0
      return moved
    },
    hurt(n){
      if(!Number.isFinite(n)||n<=0||state.eliminated)return
      const shield=Math.min(state.armor,Math.ceil(n*.65))
      state.armor-=shield;state.hp=Math.max(0,state.hp-n+shield);state.heal=0
      if(!state.hp){state.eliminated=true;state.reload=0;state.aim=false}
    },
    action(key){
      if(state.eliminated)return
      if(key==='aim'&&bag.optic)state.aim=!state.aim
      if(state.heal||state.reload)return
      if(key==='reload'&&bag.ammo&&state.mag<24)state.reload=actionTicks.reload
      if(key==='heal'&&bag.med&&state.hp<100)state.heal=actionTicks.heal
      if(key==='plate'&&bag.plate&&state.armor<=50){bag.plate--;state.armor+=50}
    },
    fire(){
      if(!state.mag){state.action('reload');return false}
      if(state.eliminated||state.cool||state.heal||state.reload)return false
      state.cool=6;state.mag--;state.shots++
      state.kick=Math.min(.14,state.kick+(bag.grip?.013:.029))
      if(!state.mag)state.action('reload')
      return true
    },
    tick(){
      if(state.eliminated)return
      if(state.cool)state.cool--
      state.kick*=.86
      if(state.reload&&!--state.reload){
        const n=Math.min(24-state.mag,bag.ammo)
        bag.ammo-=n;state.mag+=n
      }
      if(state.heal&&!--state.heal){bag.med--;state.hp=Math.min(100,state.hp+45)}
    }
  })
}
