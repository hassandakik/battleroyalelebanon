import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {accounts} from '../server/accounts.js'

function identity(){
 const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
 const pub=publicKey.export({type:'spki',format:'der'}).subarray(-65).toString('hex')
 const nonce='failed-match-credit-test'
 const proof=sign('sha256',Buffer.from(nonce),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('hex')
 return {pub,proof,nonce}
}

test('failed worker matches receive no profile credit while genuine draws remain creditable',()=>{
 const db=accounts()
 try{
   const key=identity(),id=db.identify(key.pub,key.proof,key.nonce)
   const member={id:'P1',account:id,team:0}
   const room={
     ranked:{id:'failed',signed:new Map([['P1',id]])},
     members:new Map([['P1',member]]),
     game:{state:{winner:-1,failed:true,players:[{id:'P1',team:0,kills:5,bot:false}]}}
   }
   db.finish(room)
   assert.equal(room.ranked,null)
   assert.equal(db.profile(id).self.played,0)
   assert.equal(db.profile(id).self.xp,0)

   room.ranked={id:'draw',signed:new Map([['P1',id]])}
   room.game.state.failed=false
   db.finish(room)
   assert.equal(room.ranked,null)
   assert.equal(db.profile(id).self.played,1)
   assert.equal(db.profile(id).self.xp,70)
   assert.equal(db.profile(id).self.kills,5)
 }finally{db.close()}
})
