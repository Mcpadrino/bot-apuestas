const byId = id => document.getElementById(id);
const format = value => new Date(value).toLocaleString("es-MX",{dateStyle:"short",timeStyle:"short"});

export const invitedRoutes = new Set(["inicio","hoy","tablas","equipo","laboratorio","melate","progol","perfil","configuracion","diseno"]);

export function mountInvitedBeta(api, onSaved, openReports) {
  const welcome=byId("nx-bienvenida"), invite=byId("nx-invitaciones"), team=byId("nx-bienvenida-equipo");
  const wStatus=byId("nx-bienvenida-estado"), iStatus=byId("nx-invitaciones-estado"), code=byId("nx-invitaciones-codigo");
  const command=(accion,fields)=>api("invitaciones",{accion,...fields});
  let current=null, revision=0;

  function openWelcome(profile) {
    current=profile;
    byId("nx-bienvenida-form").reset();
    team.replaceChildren(new Option("Omitir",""));
    byId("nx-bienvenida-nombre").value=profile.nombre || "";
    byId("nx-bienvenida-privado").checked=profile.privado !== false;
    wStatus.textContent="";
    if (!welcome.open) welcome.showModal();
  }

  byId("nx-bienvenida-cerrar").onclick=()=>welcome.close();
  byId("nx-invitado-editar").onclick=()=>{ if (current) openWelcome(current); };
  byId("nx-bienvenida-buscar").onclick=async () => {
    try {
      const matches=await api("sugerir",{texto:byId("nx-bienvenida-busqueda").value});
      team.replaceChildren(new Option("Omitir",""),...matches.map(match=>new Option(match.nombre+" · "+match.liga,match.k)));
      wStatus.textContent=matches.length ? "Selecciona tu equipo." : "Sin coincidencias.";
    } catch(error) {wStatus.textContent=error.message;}
  };
  byId("nx-bienvenida-form").onsubmit=async event=>{
    event.preventDefault();
    const button=event.submitter;
    button.disabled=true;
    try {
      const selected=byId("nx-bienvenida-experiencia").value;
      if (team.value) await api("fav",{k:team.value,intensidad:"poco"});
      if (selected) await api("experiencia",{experiencia:{v:2,experiencia:selected,origen:"usuario",
        ambiente:null,material:"auto",nivel:null,fx:null}});
      await api("bienvenida",{nombre:byId("nx-bienvenida-nombre").value,privado:byId("nx-bienvenida-privado").checked});
      welcome.close();
      onSaved();
    } catch(error) {wStatus.textContent=error.message;}
    finally {button.disabled=false;}
  };

  function row(text, action, id, label) {
    const li=document.createElement("li");
    li.textContent=text;
    if (action) {
      const button=document.createElement("button");
      button.type="button"; button.textContent=label;
      button.onclick=async()=>{
        button.disabled=true;
        try {await command(action,{id}); renderAdmin(await command("administracion")); iStatus.textContent="Cambio guardado.";}
        catch(error) {iStatus.textContent=error.message; button.disabled=false;}
      };
      li.append(" ",button);
    }
    return li;
  }

  function renderAdmin({invitaciones,cuentas}) {
    byId("nx-invitaciones-lista").replaceChildren(...invitaciones.map(item=>{
      const state=item.revocada ? "Revocada" : item.utilizada ? "Usada" : Date.parse(item.vence)<=Date.now() ? "Caducada" : "Vigente";
      return row(state+" · vence "+format(item.vence),state==="Vigente"?"revocar":null,item.id,"Revocar");
    }));
    byId("nx-invitaciones-cuentas").replaceChildren(...cuentas.map(item=>row(
      (item.nombre || "Invitado sin nombre")+" · "+(item.suspendida?"Suspendida":item.bienvenida?"Activa":"En bienvenida"),
      item.suspendida?"reactivar":"suspender",item.id,item.suspendida?"Reactivar":"Suspender")));
  }

  byId("nx-abre-invitaciones").onclick=async()=>{
    try {
      renderAdmin(await command("administracion"));
      iStatus.textContent="";
      invite.showModal();
      const result=await api("social_perfil_leer",{}).catch(()=>null);
      byId("nx-invitaciones-reportes").hidden=!result?.permisos?.includes("social_moderar");
    }
    catch(error) {byId("status").textContent=error.message; byId("status").hidden=false;}
  };
  byId("nx-invitaciones-reportes").onclick=()=>{invite.close();void openReports();};
  byId("nx-invitaciones-cerrar").onclick=()=>invite.close();
  invite.addEventListener("close",()=>{code.textContent="";code.hidden=true;});
  byId("nx-invitaciones-form").onsubmit=async event=>{
    event.preventDefault();
    const button=event.submitter;
    button.disabled=true;
    try {
      const item=await command("crear",{email:byId("nx-invitaciones-correo").value,dias:Number(byId("nx-invitaciones-dias").value)});
      code.textContent=item.codigo;code.hidden=false;
      iStatus.textContent="Comparte este código con la persona invitada. Solo se muestra ahora.";
      event.target.reset();renderAdmin(await command("administracion"));
    } catch(error) {iStatus.textContent=error.message;}
    finally {button.disabled=false;}
  };
  return {
    show(profile) {current=profile; if (!profile.bienvenida) openWelcome(profile);},
    async config(guest) {
      const active=++revision;
      byId("nx-invitado-editar").hidden=!guest;
      const control=byId("nx-abre-invitaciones");
      control.hidden=true;
      if (!guest && document.documentElement.dataset.betaInvitaciones==="1") {
        try {await command("administracion"); if (active===revision) control.hidden=false;} catch {}
      }
    },
    reset() {
      revision++;
      current=null; if (welcome.open) welcome.close(); if (invite.open) invite.close();
      code.textContent=""; code.hidden=true; iStatus.textContent=""; wStatus.textContent="";
      byId("nx-invitaciones-reportes").hidden=true;
      byId("nx-invitaciones-lista").replaceChildren();byId("nx-invitaciones-cuentas").replaceChildren();
    },
  };
}
