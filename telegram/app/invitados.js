const byId = id => document.getElementById(id);
const format = value => new Date(value).toLocaleString("es-MX",{dateStyle:"short",timeStyle:"short"});

export const invitedRoutes = new Set(["inicio","hoy","tablas","equipo","laboratorio","melate","progol","perfil","configuracion","diseno"]);

async function profileImage(file,width,height,maxBytes) {
  const image=await createImageBitmap(file);
  try {
    const canvas=document.createElement("canvas");
    canvas.width=width;canvas.height=height;
    const context=canvas.getContext("2d");
    const scale=Math.max(width/image.width,height/image.height);
    const w=image.width*scale,h=image.height*scale;
    context.fillStyle="#fff";context.fillRect(0,0,width,height);
    context.drawImage(image,(width-w)/2,(height-h)/2,w,h);
    for (const quality of [.8,.65,.5,.35]) {
      const photo=canvas.toDataURL("image/jpeg",quality);
      if (photo.length<=23+4*Math.ceil(maxBytes/3)) return photo;
    }
    throw new Error("La foto es demasiado pesada. Prueba con otra imagen.");
  } finally {image.close();}
}

export function mountInvitedBeta(api, onSaved, openReports) {
  const welcome=byId("nx-bienvenida"), invite=byId("nx-invitaciones"), team=byId("nx-bienvenida-equipo");
  const wStatus=byId("nx-bienvenida-estado"), iStatus=byId("nx-invitaciones-estado"), code=byId("nx-invitaciones-codigo");
  const command=(accion,fields)=>api("invitaciones",{accion,...fields});
  const copy=byId("nx-invitaciones-copiar"), media=byId("nx-bienvenida-medios");
  const welcomeForm=byId("nx-bienvenida-form"), name=byId("nx-bienvenida-nombre");
  const search=byId("nx-bienvenida-busqueda"), find=byId("nx-bienvenida-buscar");
  const searchStatus=byId("nx-bienvenida-busqueda-estado"), results=byId("nx-bienvenida-resultados");
  const experience=byId("nx-bienvenida-experiencia"), save=byId("nx-bienvenida-guardar");
  let current=null, revision=0, invitationLink="";
  let searchRevision=0, welcomeRevision=0;

  function showTeams(matches=[], selected=current?.equipo_fav?.k || "") {
    const existing=current?.equipo_fav;
    const choices=new Map();
    if (existing?.k) choices.set(existing.k,existing);
    for (const match of matches) choices.set(match.k,match);
    team.replaceChildren(new Option(existing?.k ? "Conservar el actual" : "Sin seleccionar",""),
      ...Array.from(choices.values(),match=>new Option([match.nombre,match.liga].filter(Boolean).join(" · "),match.k)));
    team.value=choices.has(selected) ? selected : "";
    results.hidden=!choices.size;
  }

  function openWelcome(profile) {
    welcomeRevision++;
    searchRevision++;
    current=profile;
    welcomeForm.reset();
    name.value=profile.nombre || "";
    name.removeAttribute("aria-invalid");
    byId("nx-bienvenida-privado").checked=(profile.perfil_social?.privado ?? profile.privado) !== false;
    byId("nx-bienvenida-bio").value=profile.bio || "";
    media.hidden=!profile.social || !profile.bienvenida;
    showTeams();
    experience.value=profile.experiencia_visual?.experiencia || "";
    if (experience.selectedIndex<0) experience.value="";
    find.disabled=false;
    searchStatus.textContent="";
    wStatus.textContent="";
    if (!welcome.open) welcome.showModal();
  }

  byId("nx-bienvenida-cerrar").onclick=()=>welcome.close();
  byId("nx-invitado-editar").onclick=()=>{ if (current) openWelcome(current); };
  welcome.addEventListener("cancel",event=>{ if (save.disabled) event.preventDefault(); });
  search.addEventListener("keydown",event=>{
    if (event.key==="Enter" && !event.isComposing) {
      event.preventDefault();
      find.click();
    }
  });
  search.addEventListener("input",()=>{
    searchRevision++;
    find.disabled=false;
    searchStatus.textContent="";
  });
  find.onclick=async () => {
    const texto=search.value.trim();
    if (texto.length<3) {
      searchStatus.textContent="Escribe al menos tres letras del nombre del equipo.";
      search.focus();
      return;
    }
    const active=++searchRevision;
    find.disabled=true;
    searchStatus.textContent="Buscando equipos…";
    try {
      const matches=await api("sugerir",{texto});
      if (active!==searchRevision || !welcome.open) return;
      showTeams(matches,team.value);
      searchStatus.textContent=matches.length ? "Elige un equipo de la lista." : "No encontramos equipos. Prueba con otro nombre.";
    } catch(error) {
      if (active===searchRevision && welcome.open) searchStatus.textContent=error.message;
    } finally {
      if (active===searchRevision && !save.disabled) find.disabled=false;
    }
  };
  name.addEventListener("input",()=>name.removeAttribute("aria-invalid"));
  welcomeForm.onsubmit=async event=>{
    event.preventDefault();
    if (save.disabled || !current) return;
    const nombre=name.value.trim();
    if (nombre.length<2 || Array.from(nombre).length>50) {
      name.setAttribute("aria-invalid","true");
      wStatus.textContent="Escribe un nombre visible de 2 a 50 caracteres.";
      name.focus();
      return;
    }
    const active=welcomeRevision;
    const profile=current, favorite=team.value, selected=experience.value;
    const privado=byId("nx-bienvenida-privado").checked;
    const enabled=[...welcomeForm.elements].filter(control=>!control.disabled);
    for (const control of enabled) control.disabled=true;
    wStatus.textContent="Guardando tu perfil…";
    try {
      if (!media.hidden) {
        await api("perfil_texto",{perfil:{nombre,bio:byId("nx-bienvenida-bio").value,frase:""}});
        for (const [kind,width,height,maxBytes] of [["avatar",240,240,65536],["portada",1200,450,190000]]) {
          const file=byId("nx-bienvenida-"+kind).files[0];
          if (file) await api(kind,{imagen:await profileImage(file,width,height,maxBytes)});
        }
        if (profile.perfil_social) await api("social_perfil_guardar",{
          consulta:profile.perfil_social.alias,privado,descubrible:profile.perfil_social.descubrible,
        });
      }
      await api("bienvenida",{nombre,privado});
      if (active!==welcomeRevision) return;
      const options=[];
      if (favorite && favorite!==profile.equipo_fav?.k) options.push(
        ["el equipo favorito",api("fav",{k:favorite,intensidad:profile.equipo_fav?.intensidad || "poco"})]);
      if (selected && selected!==profile.experiencia_visual?.experiencia) options.push(
        ["la experiencia visual",api("experiencia",{experiencia:{ambiente:null,material:"auto",nivel:null,fx:null,
          ...profile.experiencia_visual,v:2,experiencia:selected,origen:"usuario"}})]);
      const preferences=await Promise.allSettled(options.map(([,request])=>request));
      if (active!==welcomeRevision) return;
      const pending=options.filter((_,index)=>preferences[index].status==="rejected").map(([label])=>label);
      welcome.close();
      const message=pending.length
        ? "Perfil guardado. Quedó pendiente guardar "+pending.join(" y ")+". Puedes volver a intentarlo en Nombre y privacidad."
        : "Perfil guardado.";
      const updated=await onSaved(message);
      if (active===welcomeRevision) current=updated || {...profile,nombre,privado,bienvenida:true};
    } catch(error) {
      if (active===welcomeRevision) wStatus.textContent=error.message;
    } finally {
      for (const control of enabled) control.disabled=false;
      if (active===welcomeRevision) find.disabled=false;
    }
  };

  function row(text, action, id, label) {
    const li=document.createElement("li");
    li.textContent=text;
    if (action) addAction(li,action,id,label);
    return li;
  }

  function addAction(li,action,id,label) {
      const button=document.createElement("button");
      button.type="button"; button.textContent=label;
      button.onclick=async()=>{
        if (["suspender","cerrar_sesiones"].includes(action) && !window.confirm("¿"+label+"?")) return;
        button.disabled=true;
        try {await command(action,{id}); renderAdmin(await command("administracion")); iStatus.textContent="Cambio guardado.";}
        catch(error) {iStatus.textContent=error.message; button.disabled=false;}
      };
      li.append(" ",button);
  }

  function renderAdmin({invitaciones,cuentas,auditoria=[]}) {
    byId("nx-invitaciones-lista").replaceChildren(...invitaciones.map(item=>{
      const state=item.revocada ? "Revocada" : item.utilizada ? "Usada" : Date.parse(item.vence)<=Date.now() ? "Caducada" : "Vigente";
      return row(state+" · vence "+format(item.vence),state==="Vigente"?"revocar":null,item.id,"Revocar");
    }));
    byId("nx-invitaciones-cuentas").replaceChildren(...cuentas.map(item=>{
      const entry=row(
        (item.nombre || "Invitado sin nombre")+" · "+(item.suspendida?"Suspendida":item.bienvenida?"Activa":"En bienvenida"),
        item.suspendida?"reactivar":"suspender",item.id,item.suspendida?"Reactivar cuenta":"Suspender cuenta");
      if (!item.suspendida) addAction(entry,"cerrar_sesiones",item.id,"Cerrar sesiones de Nexo");
      return entry;
    }));
    const labels={crear:"Invitación creada",revocar:"Invitación revocada",suspender:"Cuenta suspendida",
      reactivar:"Cuenta reactivada",cerrar_sesiones:"Sesiones de Nexo cerradas"};
    byId("nx-invitaciones-auditoria").replaceChildren(...auditoria.map(item=>row(
      (labels[item.accion] || "Cambio administrativo")+" · "+format(item.fecha)+" · "+item.objetivo.slice(0,8))));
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
  function clearLink() {invitationLink="";code.textContent="";code.hidden=copy.hidden=true;}
  invite.addEventListener("close",clearLink);
  copy.onclick=async()=>{
    try {await navigator.clipboard.writeText(invitationLink);iStatus.textContent="Enlace copiado.";}
    catch {iStatus.textContent="No se pudo copiar. Selecciona el enlace que aparece debajo.";}
  };
  byId("nx-invitaciones-form").onsubmit=async event=>{
    event.preventDefault();
    const button=event.submitter;
    button.disabled=true;
    try {
      const item=await command("crear",{email:byId("nx-invitaciones-correo").value,dias:Number(byId("nx-invitaciones-dias").value)});
      invitationLink=new URL("/#invita="+encodeURIComponent(item.codigo),location.origin).href;
      code.textContent=invitationLink;code.hidden=copy.hidden=false;
      iStatus.textContent="Comparte este enlace en privado. Solo se muestra ahora.";
      event.target.reset();renderAdmin(await command("administracion"));
    } catch(error) {iStatus.textContent=error.message;}
    finally {button.disabled=false;}
  };
  return {
    show(profile) {current=profile; if (!profile.bienvenida && !welcome.open) openWelcome(profile);},
    async config(guest) {
      const active=++revision;
      byId("nx-invitado-editar").hidden=!guest;
      const control=byId("nx-abre-invitaciones");
      control.hidden=true;
      if (!guest && document.documentElement.dataset.betaInvitacionesAdmin==="1") {
        try {await command("administracion"); if (active===revision) control.hidden=false;} catch {}
      }
    },
    reset() {
      revision++;
      welcomeRevision++;
      searchRevision++;
      current=null; if (welcome.open) welcome.close(); if (invite.open) invite.close();
      clearLink(); iStatus.textContent=""; wStatus.textContent="";
      byId("nx-invitaciones-auditoria").replaceChildren();
      byId("nx-invitaciones-reportes").hidden=true;
      byId("nx-invitaciones-lista").replaceChildren();byId("nx-invitaciones-cuentas").replaceChildren();
    },
  };
}
