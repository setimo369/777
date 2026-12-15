export interface ZonaHorariaPais {
  pais: string;
  zonas: {
    id: string;
    ciudad: string;
  }[];
}

export const ZONAS_HORARIAS: ZonaHorariaPais[] = [
  { pais: "Bolivia", zonas: [{ id: "America/La_Paz", ciudad: "La Paz" }] },
  { pais: "Brasil", zonas: [
    { id: "America/Sao_Paulo", ciudad: "São Paulo" },
    { id: "America/Manaus", ciudad: "Manaus" },
    { id: "America/Rio_Branco", ciudad: "Rio Branco" },
    { id: "America/Noronha", ciudad: "Fernando de Noronha" }
  ]},
  { pais: "Argentina", zonas: [{ id: "America/Argentina/Buenos_Aires", ciudad: "Buenos Aires" }] },
  { pais: "Chile", zonas: [
    { id: "America/Santiago", ciudad: "Santiago" },
    { id: "America/Punta_Arenas", ciudad: "Punta Arenas" },
    { id: "Pacific/Easter", ciudad: "Isla de Pascua" }
  ]},
  { pais: "Perú", zonas: [{ id: "America/Lima", ciudad: "Lima" }] },
  { pais: "Colombia", zonas: [{ id: "America/Bogota", ciudad: "Bogotá" }] },
  { pais: "México", zonas: [
    { id: "America/Mexico_City", ciudad: "Ciudad de Mexico" },
    { id: "America/Cancun", ciudad: "Cancun" },
    { id: "America/Tijuana", ciudad: "Tijuana" },
    { id: "America/Hermosillo", ciudad: "Hermosillo" }
  ]},
  { pais: "Estados Unidos", zonas: [
    { id: "America/New_York", ciudad: "Nueva York" },
    { id: "America/Chicago", ciudad: "Chicago" },
    { id: "America/Denver", ciudad: "Denver" },
    { id: "America/Los_Angeles", ciudad: "Los Angeles" },
    { id: "Pacific/Honolulu", ciudad: "Honolulu" }
  ]},
  { pais: "España", zonas: [
    { id: "Europe/Madrid", ciudad: "Madrid" },
    { id: "Atlantic/Canary", ciudad: "Islas Canarias" }
  ]},
  { pais: "Portugal", zonas: [
    { id: "Europe/Lisbon", ciudad: "Lisboa" },
    { id: "Atlantic/Azores", ciudad: "Azores" },
    { id: "Atlantic/Madeira", ciudad: "Madeira" }
  ]},
  { pais: "Japón", zonas: [{ id: "Asia/Tokyo", ciudad: "Tokio" }] }
];
