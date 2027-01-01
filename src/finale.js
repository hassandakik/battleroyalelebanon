// A short slow-motion look at the elimination that won the match. Display
// only: the match has already stopped its clock when this begins, a room is
// never slowed, and people who ask for less motion do not get it.
export const finaleSeconds=1.6
export function finale(){
 let match=null,from=0,until=0
 return {
   // True while the winning moment should stay on screen. Decided once per match.
   hold(fight,result,now,wanted,calm){
     if(match!==fight){
       match=fight;from=now
       until=wanted&&!calm&&result.won&&!fight.link?now+finaleSeconds*1000:0
     }
     return now<until
   },
   // How fast the picture moves: a quarter speed, easing back to full at the end.
   rate(now){
     if(now>=until)return 1
     const k=(until-now)/(until-from)
     return k>.25?.25:1-3*k
   },
   clear(){match=null;until=0}
 }
}
