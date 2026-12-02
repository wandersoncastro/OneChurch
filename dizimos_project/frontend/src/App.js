import React, {useState, useEffect} from 'react';

const API = process.env.REACT_APP_API || "http://localhost:8000";

function App(){
  const [users,setUsers]=useState([]);
  const [churches,setChurches]=useState([]);
  const [form,setForm]=useState({user_id:'',church_id:'',amount:''});
  useEffect(()=>{ fetch(API + '/users').then(r=>r.json()).then(setUsers); fetch(API + '/churches').then(r=>r.json()).then(setChurches); },[]);
  const submit = async e=>{
    e.preventDefault();
    const res = await fetch(API + '/tithes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user_id:parseInt(form.user_id),church_id:parseInt(form.church_id),amount:parseFloat(form.amount)})});
    if(res.ok){ const data = await res.json(); alert('Dízimo criado com id ' + data.id); }
    else alert('Erro');
  };
  return (<div style={{padding:20}}>
    <h2>Lançar Dízimo</h2>
    <form onSubmit={submit}>
      <div>
        <label>Fiel:</label>
        <select required value={form.user_id} onChange={e=>setForm({...form,user_id:e.target.value})}>
          <option value=''>-- escolha --</option>
          {users.map(u=> <option key={u.id} value={u.id}>{u.name || u.cpf} - {u.cpf}</option>)}
        </select>
      </div>
      <div>
        <label>Igreja:</label>
        <select required value={form.church_id} onChange={e=>setForm({...form,church_id:e.target.value})}>
          <option value=''>-- escolha --</option>
          {churches.map(c=> <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div>
        <label>Valor:</label>
        <input required step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} />
      </div>
      <button type="submit">Salvar</button>
    </form>
  </div>);
}
export default App;