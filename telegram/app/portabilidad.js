export const exportSections = ["bitacora","publicaciones","comentarios","historias","reacciones","guardados",
  "seguidos","seguidores","bloqueos","reportes_enviados","avisos","dispositivos"];

export function mountAccountData(api) {
  const byId=id=>document.getElementById("nx-datos-"+id);
  const dialog=byId("dialogo"), open=byId("abrir"), status=byId("estado"), form=byId("baja");
  const download=byId("descargar"), password=byId("clave"), deletion=byId("solicitud");
  const command=(accion,fields)=>api("nexo_cuenta_datos",{accion,...fields});
  let revision=0, requested=false;

  function show(result) {
    requested=Boolean(result.solicitada);
    deletion.textContent=requested ? "Cancelar solicitud" : "Solicitar revisión de eliminación";
    status.textContent=requested
      ? "Tu solicitud está pendiente de revisión. La cuenta y sus datos siguen disponibles."
      : "Puedes solicitar la revisión de tu eliminación. Tu cuenta seguirá disponible durante la revisión.";
  }
  open.onclick=async()=>{
    dialog.showModal();
    form.hidden=true;
    status.textContent="Cargando…";
    const active=++revision;
    try {
      const result=await command("estado");
      if (active===revision) {show(result);form.hidden=false;}
    } catch(error) {if (active===revision) status.textContent=error.message;}
  };
  byId("cerrar").onclick=()=>dialog.close();
  dialog.addEventListener("close",()=>{revision++;form.reset();});
  form.onsubmit=async event=>{
    event.preventDefault();
    if (!requested && !window.confirm("¿Enviar la solicitud de eliminación para revisión?")) return;
    const active=revision;
    deletion.disabled=true;
    try {
      const result=await command(requested ? "cancelar_baja" : "solicitar_baja",{clave:password.value});
      if (active===revision) show(result);
    } catch(error) {if (active===revision) status.textContent=error.message;}
    finally {password.value="";deletion.disabled=false;}
  };
  download.onclick=async()=>{
    const active=revision;
    download.disabled=true;
    const pieces=['{"version":1,"generado":'+JSON.stringify(new Date().toISOString())];
    try {
      status.textContent="Preparando tus datos…";
      const account=await command("exportar",{parte:"cuenta"});
      pieces.push(',"datos":'+JSON.stringify(account));
      for (const parte of exportSections) {
        let cursor, first=true;
        pieces.push(","+JSON.stringify(parte)+":[");
        do {
          if (active!==revision) return;
          const {lista,siguiente}=await command("exportar",{parte,cursor});
          for (const row of lista) {
            pieces.push((first ? "" : ",")+JSON.stringify(row));
            first=false;
          }
          cursor=siguiente;
        } while(cursor);
        pieces.push("]");
      }
      if (active!==revision) return;
      pieces.push("}");
      const url=URL.createObjectURL(new Blob(pieces,{type:"application/json"}));
      const link=document.createElement("a");
      link.href=url;
      link.download="mis-datos-nexo.json";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),3000);
      status.textContent="Tu descarga está lista.";
    } catch(error) {if (active===revision) status.textContent=error.message;}
    finally {download.disabled=false;}
  };
  return {
    configure(enabled) {open.hidden=!enabled; if (!enabled && dialog.open) dialog.close();},
  };
}
