(()=>{
 const open=document.getElementById('open-city');
 open.onclick=()=>{
  const dialog=document.createElement('dialog');
  dialog.style.cssText='width:100vw;height:100dvh;max-width:none;max-height:none;border:0;margin:0;padding:0;background:#17192e;color:white';
  dialog.innerHTML='<button style="height:40px;padding:0 20px;color:white;background:none;border:0">← Пульт AI Hub</button><iframe title="AGENT CITY" style="display:block;width:100%;height:calc(100% - 40px);border:none" allowfullscreen src="./City/"></iframe>';
  const message=e=>{
    if(e.origin===location.origin && e.source===dialog.querySelector('iframe').contentWindow && e.data==='city-tasks'){
     dialog.close();document.querySelector('[data-go="tasks"]').click()
    }
  };
  window.addEventListener('message',message);
  dialog.onclose=()=>{window.removeEventListener('message',message);dialog.remove()};
  dialog.querySelector('button').onclick=()=>dialog.close();
  document.body.append(dialog);dialog.showModal()
 }
})();
