import test from 'node:test'
import assert from 'node:assert/strict'
import {horses,newRound,step,takeoff,approach} from '../src/course.js'
import {createStable,prize} from '../src/stable.js'

function store(){
  const db=new Map()
  return ()=>({getItem:key=>db.get(key)??null,setItem:(key,v)=>db.set(key,v)})
}
const [saffron,sterling,regent]=horses.filter(h=>h.price)
test('six starters are available, locked horses cannot race, winning is rewarded just once',()=>{
  const stable=createStable(store())
  assert.equal(horses.filter(h=>stable.owns(h)).length,6)
  assert.equal(stable.choose(saffron),false)
  assert.equal(stable.buy(saffron),false)
  const round={done:false}
  assert.equal(stable.award(round,1),0)
  round.done=true
  assert.equal(stable.award({done:true},2),0)
  assert.equal(stable.award(round,1),prize)
  assert.equal(stable.award(round,1),0)
  assert.equal(stable.balance,prize)
})
test('new and returning players start in chase view without losing their stable',()=>{
  const storage=store()
  assert.equal(createStable(storage).saddle,false)
  storage().setItem('clear-round.stable.v1',JSON.stringify({
    balance:prize,owned:[saffron.name],mount:saffron.name,saddle:true
  }))
  const back=createStable(storage)
  assert.equal(back.saddle,false)
  assert.equal(back.balance,prize)
  assert.ok(back.owns(saffron))
  assert.equal(back.mount,horses.indexOf(saffron))
})
test('prize money, unlocked horses, choice and camera survive reload',()=>{
  const storage=store()
  const stable=createStable(storage)
  stable.setCamera(true)
  stable.award({done:true},1)
  const back=createStable(storage)
  assert.equal(back.saddle,true)
  back.setCamera(false)
  assert.equal(back.balance,prize)
  assert.equal(back.buy(sterling),false)
  assert.equal(back.buy(saffron),true)
  assert.equal(back.balance,0)
  const next=createStable(storage)
  assert.equal(next.saddle,false)
  assert.equal(next.owns(saffron),true)
  assert.equal(next.mount,horses.indexOf(saffron))
  for(let i=0;i<5;i++) next.award({done:true},1)
  assert.equal(next.buy(saffron),false)
  assert.equal(next.buy(regent),true)
  assert.equal(next.buy(sterling),true)
  assert.equal(next.balance,0)
  assert.ok(horses.every(h=>createStable(storage).owns(h)))
})
test('blocked storage still permits earning and unlocking in the current session',()=>{
  const stable=createStable(()=>{throw Error('no access')})
  stable.award({done:true},1)
  assert.equal(stable.persistent,false)
  assert.equal(stable.buy(saffron),true)
  assert.equal(stable.choose(saffron),true)
})
test('every horse can jump higher at the faster default canter without overspeed',()=>{
  for(const horse of horses){
    const r=newRound(horse)
    for(let i=0;i<600&&approach(r).distance>4.3;i++) step(r,1/120,{x:0,y:0})
    assert.ok(r.speed>7)
    assert.ok(approach(r).ready)
    assert.ok(takeoff(r))
    let apex=0
    while(r.flight) {
      step(r,1/120,{x:0,y:0})
      apex=Math.max(apex,r.altitude)
    }
    assert.ok(apex>=1.81)
    assert.equal(r.next,1)
    assert.equal(r.rails,0)
  }
})
