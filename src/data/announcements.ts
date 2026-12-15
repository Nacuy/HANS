import type { Announcement } from "../types"

/** Site-nieuws over HANS zelf — geen persoonlijke meldingen. Nieuwste eerst. */
export const announcements: Announcement[] = [
  {
    id: 4,
    titel: "Echte 3D-kaart Arnhem & Nijmegen",
    datum: "15 dec 2026",
    tekst:
      "De campuskaart is nu gebaseerd op echte gebouwdata, met Nijmegen erbij en parkeerplaatsen op de campus. Vleugel B heeft nieuwe plattegronden voor verdieping 0 t/m 3.",
  },
  {
    id: 3,
    titel: "Nieuwe 3D-campuskaart",
    datum: "29 sep 2026",
    tekst:
      "Vandaag is een nieuwe 3D-kaart toegevoegd: het volledige Arnhem-campusoverzicht, plus een gedetailleerdere gebouwweergave met vleugels, parkeerplaatsen, bushaltes en wegen.",
  },
  {
    id: 1,
    titel: "Homepage gelanceerd",
    datum: "25 sep 2026",
    tekst: "De homepage is vandaag gelanceerd.",
  },
  {
    id: 2,
    titel: "Site 1.0 gelanceerd",
    datum: "19 sep 2026",
    tekst: "Versie 1.0 van de site is gelanceerd.",
  },
]
