export function preferences(onChange){
  const key='brl.preferences.1'
  const defaults={},fields=[...document.querySelectorAll('#settings input,#settings select')]
  let saved={}
  try{
    const value=JSON.parse(localStorage.getItem(key))
    if(value&&typeof value==='object'&&!Array.isArray(value))saved=value
  }catch{}
  const read=f=>f.type==='checkbox'?f.checked:f.value
  function apply(field,value){
    if(field.type==='checkbox')field.checked=value===true
    else if(typeof value==='string'){
      if(field.tagName==='SELECT'&&![...field.options].some(o=>o.value===value))return
      field.value=value
    }
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify(Object.fromEntries(fields.map(f=>[f.id,read(f)]))))}catch{}
    onChange()
  }
  for(const f of fields){
    defaults[f.id]=read(f)
    apply(f,saved[f.id])
    f.onchange=save
  }
  document.getElementById('defaults').onclick=()=>{
    fields.forEach(f=>apply(f,defaults[f.id]))
    save()
  }
}
