// Iconografía Nexo: retícula de 24 px, trazo 1.75, extremos redondeados.
// Fuente única: generar-marca.mjs inserta este set como sprite <symbol> en index.html
// y dibuja con él los íconos PNG de las notificaciones.
export const ICONOS = {
  // Destinos principales
  inicio: '<path d="M4 10.5 12 4l8 6.5V20H4z"/><path d="M9.5 20v-5.5h5V20"/>',
  deportes: '<rect x="2.5" y="5" width="19" height="14" rx="7"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.6"/>',
  comunidad: '<path d="M14.5 15.5H8l-4 3v-3.2A4 4 0 0 1 3 12.6V8.5a4 4 0 0 1 4-4h7.5a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4z"/><circle cx="8" cy="10" r=".6" fill="currentColor"/><circle cx="11" cy="10" r=".6" fill="currentColor"/><circle cx="14" cy="10" r=".6" fill="currentColor"/><path d="M18.5 9.5h.5a2.5 2.5 0 0 1 2.5 2.5v3.6a2 2 0 0 1-.8 1.6V20l-3-2.2"/>',
  bitacora: '<path d="M6 3.5h12.5V20.5H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M4 17a2 2 0 0 1 2-2h12.5"/><path d="m7.5 11 2.5-2.5 2 2 3.5-3.5"/>',
  perfil: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  // Acciones y sistema
  campana: '<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  refrescar: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4v4h-4"/>',
  menu: '<path d="M4 7h16M4 12h11M4 17h16"/>',
  cerrar: '<path d="m6 6 12 12M18 6 6 18"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  atras: '<path d="m15 6-6 6 6 6"/>',
  camara: '<path d="M4 8.5h3l1.8-2.5h6.4L17 8.5h3V19H4z"/><circle cx="12" cy="13.3" r="3.3"/>',
  enlace: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>',
  ojo: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  oculto: '<path d="M4 4l16 16"/><path d="M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.7 3.5M6.5 7.6A16 16 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9 9 0 0 0 4.5-1.2"/>',
  arriba: '<path d="m6 14 6-6 6 6"/>',
  abajo: '<path d="m6 10 6 6 6-6"/>',
  compartir: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12v8h14v-8"/>',
  ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  salir: '<path d="M14 4.5H6v15h8"/><path d="M10.5 12H20M16.5 8.5 20 12l-3.5 3.5"/>',
  estrella: '<path d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alerta: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17v.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 8v.4"/>',
  sinconexion: '<path d="M4 4l16 16"/><path d="M2.5 9a14 14 0 0 1 4.3-2.8M10 5.6A14 14 0 0 1 21.5 9M5.5 12.5a9 9 0 0 1 3.5-2M13.5 10.2a9 9 0 0 1 5 2.3M9 16a4.5 4.5 0 0 1 6 0"/><circle cx="12" cy="19" r=".8" fill="currentColor"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  // Deporte y datos
  laboratorio: '<path d="M9.5 3.5h5M10 3.5v6L4.8 18.3A1.5 1.5 0 0 0 6.1 20.5h11.8a1.5 1.5 0 0 0 1.3-2.2L14 9.5v-6"/><path d="M7.3 14.5h9.4"/>',
  noticias: '<path d="M4 4.5h12.5v15.5H6a2 2 0 0 1-2-2z"/><path d="M16.5 8.5h3.5v9.5a2 2 0 0 1-2 2h-1.5"/><path d="M7.5 8.5h5.5M7.5 12h5.5M7.5 15.5h3.5"/>',
  escudo: '<path d="M12 3.5 19 6v5.5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z"/>',
  tabla: '<path d="M4 6h16M4 12h16M4 18h16"/><path d="M8.5 4v16"/>',
  trofeo: '<path d="M7.5 4.5h9v4a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.5a3 3 0 0 0 3 4M16.5 6h3a3 3 0 0 1-3 4M12 13v3.5M8.5 20h7M9.5 20l.5-3.5h4l.5 3.5"/>',
  envivo: '<circle cx="12" cy="12" r="2.4" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
  grafica: '<path d="M4 4v16h16"/><path d="m7.5 14.5 3.5-4 3 2.5 5-6"/>',
  barras: '<path d="M5 20V12M10 20V5M15 20v-9M20 20v-6"/>',
  esfera: '<circle cx="12" cy="12" r="8.5"/><text x="12" y="16" text-anchor="middle" font-size="10.5" font-weight="700" font-family="Barlow Condensed,Arial Narrow,sans-serif" fill="currentColor" stroke="none">7</text>',
  balon: '<circle cx="12" cy="12" r="8.5"/><path d="m12 7.5 3.5 2.6-1.3 4.1H9.8l-1.3-4.1zM12 7.5V3.5M15.5 10.1l4-1.3M14.2 14.2l2.4 3.4M9.8 14.2l-2.4 3.4M8.5 10.1l-4-1.3"/>',
  boleto: '<path d="M3.5 7.5h17v3a2 2 0 0 0 0 3v3h-17v-3a2 2 0 0 0 0-3z"/><path d="M14 7.5v9" stroke-dasharray="1.6 2"/>',
  bandera: '<path d="M5.5 21V4M5.5 4.5h11l-2.5 4 2.5 4h-11"/>',
  movimientos: '<path d="M4 8h13M14 4.5 17.5 8 14 11.5"/><path d="M20 16H7M10 12.5 6.5 16l3.5 3.5"/>',
  rayo: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  historia: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3.2 2.2"/><path d="M12 8.5v7M8.5 12h7"/>',
  paleta: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.8-.9 1.8-1.8 0-1.3-1-1.5-1-2.6 0-.9.7-1.6 1.6-1.6h2.1a4 4 0 0 0 4-4c0-4-3.8-7-8.5-7z"/><circle cx="7.8" cy="11" r="1" fill="currentColor"/><circle cx="10.5" cy="7.5" r="1" fill="currentColor"/><circle cx="15" cy="7.8" r="1" fill="currentColor"/>',
  ayuda: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8v.4"/>',
  candado: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  dinero: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
  buscar: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  descargar: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
  fuego: '<path d="M12 21a6.5 6.5 0 0 0 6.5-6.5c0-4-3.5-6-3.5-10-2.5 1.5-4 3.6-4.2 6-1-.7-1.6-1.8-1.7-3-2 1.8-3.6 4.2-3.6 7A6.5 6.5 0 0 0 12 21z"/>',
  administrador: '<path d="M12 3.5 19 6v5.5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  quiniela: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M8 8.5h1.5M8 12h1.5M8 15.5h1.5M12.5 8.5h3.5M12.5 12h3.5M12.5 15.5h3.5"/>',
  reto: '<path d="m4 20 7-7M4 15.5 8.5 20M14.5 4.5 20 4l-.5 5.5-8 8-5-5z"/><path d="m20 20-4-4M15.5 20 20 15.5"/>',
};

// Íconos PNG de notificación: tipo → [ícono, color de rol]
export const NOTIFICACIONES = {
  app: ["inicio", "#33D1A0"], comunidad: ["comunidad", "#33D1A0"], historias: ["historia", "#FF8A3D"], melate: ["esfera", "#EAF0F6"],
  movimientos: ["movimientos", "#2D6BFF"], progol: ["balon", "#EAF0F6"], quiniela: ["quiniela", "#FFC247"], resultados: ["bandera", "#33D1A0"],
  resumen: ["barras", "#33D1A0"], retos: ["reto", "#FF5D5D"], senales: ["rayo", "#FFC247"],
};

export function sprite() {
  return '<svg xmlns="http://www.w3.org/2000/svg" class="sprite" aria-hidden="true" focusable="false">' +
    Object.entries(ICONOS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join("") + "</svg>";
}
