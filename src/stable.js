import {horses} from './course.js'

const key='clear-round.stable.v1'
export const prize=1000
const sterling=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:0})
export const money=n=>sterling.format(n)

function initial(){
  return {balance:0,owned:[],mount:horses[0].name,view:'chase'}
}

// One local save contains both the spend and the ownership change.
export function createStable(getStore=()=>window.localStorage){
  let state=initial(),persistent=true
  const paid=new WeakSet()
  function owns(h){
    return !h.price||state.owned.includes(h.name)
  }
  function load(){
    if(!persistent) return
    try {
      const saved=JSON.parse(getStore().getItem(key))
      state=initial()
      if(!saved) return
      if(Number.isSafeInteger(saved.balance)&&saved.balance>=0) state.balance=saved.balance
      state.owned=horses.filter(h=>h.price&&Array.isArray(saved.owned)&&saved.owned.includes(h.name)).map(h=>h.name)
      if(horses.some(h=>h.name===saved.mount&&owns(h))) state.mount=saved.mount
      // Old saves wrote saddle=true even when the player never chose a camera.
      // Start those riders in chase view too, then remember deliberate changes.
      if(saved.view==='rider') state.view='rider'
    }catch{
      // Keep the game playable if storage is unavailable or a save was damaged.
      state=initial()
    }
  }
  function save(){
    try{
      getStore().setItem(key,JSON.stringify(state))
    }catch{
      persistent=false
    }
  }
  load()
  return {
    owns,
    get balance(){return state.balance},
    get persistent(){return persistent},
    get mount(){return horses.findIndex(h=>h.name===state.mount)},
    get saddle(){return state.view==='rider'},
    setCamera(saddle){
      load()
      state.view=saddle?'rider':'chase'
      save()
    },
    choose(horse){
      load()
      if(!owns(horse)) return false
      state.mount=horse.name
      save()
      return true
    },
    award(round,place){
      if(!round.done||place!==1||paid.has(round)) return 0
      load()
      paid.add(round)
      state.balance+=prize
      save()
      return prize
    },
    buy(horse){
      load()
      if(!horses.includes(horse)||owns(horse)||state.balance<horse.price) return false
      state.balance-=horse.price
      state.owned.push(horse.name)
      state.mount=horse.name
      save()
      return true
    }
  }
}
