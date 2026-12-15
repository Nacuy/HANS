export type CampusCityId = "arnhem" | "nijmegen";

export interface CampusWing {
  id: string;
  label: string;
  available: boolean;
  /** Marked closed on the R26 overview (e.g. centrale hall). */
  closed?: boolean;
  description?: string;
  floorSummaries?: string[];
}

export interface CampusBuilding {
  id: string;
  label: string;
  address: string;
  available: boolean;
  description?: string;
  /** Wings inside this building; only R26 has them today. */
  wings?: CampusWing[];
}

export interface CampusCity {
  id: CampusCityId;
  label: string;
  buildings: CampusBuilding[];
}

/** Clickable outline on a campus map image. */
export interface CampusHotspot {
  id: string;
  /** SVG path in the map's viewBox coordinate space. */
  path: string;
  /** Optional hole (courtyard) drawn with evenodd fill. */
  hole?: string;
  labelAt?: { x: number; y: number; text: string };
}

export const CAMPUS_CITIES: CampusCity[] = [
  {
    id: "arnhem",
    label: "Arnhem",
    buildings: [
      {
        id: "r26",
        label: "R26",
        address: "Ruitenberglaan 26",
        available: true,
        description: "Hoofdgebouw met vleugels A–F",
        wings: [
          {
            id: "vleugel-a",
            label: "Vleugel A",
            available: false,
            closed: true,
            description: "Centrale hall — gesloten / closed",
          },
          {
            id: "vleugel-b",
            label: "Vleugel B",
            available: true,
            description: "Fablab, werkplaatsen, labs en collegezalen",
            /** FLOOR_DATA / FloorMap3D cover this wing only. */
            floorSummaries: [
              "BG: Balie, Mensa, R26/B0.xx",
              "1e verd.: Mediatheek, R26/B1.xx",
              "2e verd.: PC-zalen, R26/B2.xx",
              "3e verd.: Collegezalen, R26/B3.xx",
            ],
          },
          {
            id: "vleugel-c",
            label: "Vleugel C",
            available: false,
          },
          {
            id: "vleugel-d",
            label: "Vleugel D",
            available: false,
          },
          {
            id: "vleugel-e",
            label: "Vleugel E",
            available: false,
          },
          {
            id: "vleugel-f",
            label: "Vleugel F",
            available: false,
          },
        ],
      },
      {
        id: "r27",
        label: "R27",
        address: "Arnhem Campus",
        available: false,
      },
      {
        id: "r29",
        label: "R29",
        address: "Arnhem Campus",
        available: false,
      },
      {
        id: "r31",
        label: "R31",
        address: "Arnhem Campus",
        available: false,
      },
    ],
  },
  {
    id: "nijmegen",
    label: "Nijmegen",
    /** Shown on the real 3D map; no indoor floor plans yet. */
    buildings: [
      { id: "k33", label: "K33", address: "Kapittelweg 33", available: false },
      { id: "k35", label: "K35", address: "Kapittelweg 35", available: false },
      { id: "lvs2", label: "LvS 2", address: "Laan van Scheut 2", available: false },
      { id: "lvs10", label: "LvS 10", address: "Laan van Scheut 10", available: false },
      { id: "vg75", label: "VG75", address: "Verlengde Groenestraat 75", available: false },
    ],
  },
];

/**
 * Building footprints traced from public/campus/arnhem-campus-ref.png
 * (official Arnhem Campus site plan, viewBox 1024×948). North is up.
 */
export const ARNHEM_CAMPUS_BUILDING_HOTSPOTS: CampusHotspot[] = [
  {
    id: "r29",
    path: "M 306 5 L 100 170 L 131 210 L 121 222 L 141 262 L 210 206 L 215 192 L 234 193 L 235 185 L 288 143 L 287 124 L 312 104 L 305 68 L 314 57 Z",
    labelAt: { x: 214, y: 130, text: "R-29" },
  },
  {
    id: "r31",
    path: "M 369 46 L 352 60 L 371 192 L 350 198 L 351 243 L 361 272 L 382 277 L 394 353 L 405 354 L 407 369 L 423 367 L 426 375 L 437 375 L 444 398 L 462 383 L 453 329 L 458 317 L 451 315 L 439 235 L 472 216 L 443 211 L 421 82 L 409 82 L 405 67 L 388 68 L 387 60 L 375 60 Z",
    labelAt: { x: 410, y: 210, text: "R-31" },
  },
  {
    id: "r27",
    path: "M 152 295 L 170 430 L 201 427 L 225 370 L 242 374 L 241 382 L 230 382 L 227 403 L 242 403 L 242 398 L 247 397 L 246 380 L 254 379 L 322 406 L 316 361 L 221 323 L 218 314 L 196 315 L 191 310 Z",
    labelAt: { x: 230, y: 360, text: "R-27" },
  },
  {
    id: "r26",
    path: "M 482 514 L 499 628 L 569 621 L 581 722 L 534 721 L 546 775 L 589 800 L 613 848 L 589 857 L 602 896 L 761 833 L 809 933 L 847 916 L 804 812 L 913 768 L 896 729 L 768 771 L 744 696 L 865 651 L 858 637 L 745 663 L 733 612 L 715 612 L 712 596 L 793 583 L 754 494 L 642 511 L 655 603 L 701 600 L 655 618 L 663 656 L 713 655 L 614 694 L 577 500 Z",
    hole:
      "M 729 513 L 730 522 L 738 523 L 743 565 L 690 573 L 684 530 L 726 523 L 712 517 L 713 508 Z " +
      "M 718 716 L 724 730 L 716 739 L 729 777 L 741 778 L 749 809 L 713 809 L 689 820 L 688 832 L 670 836 L 634 736 L 677 724 L 701 736 L 706 718 Z",
    labelAt: { x: 670, y: 730, text: "R-26" },
  },
];

/**
 * Wing footprints traced from the R26 site plan (viewBox 1024×1024).
 * Extra subpaths are detached parts of the same wing, not holes.
 */
export const ARNHEM_R26_WING_HOTSPOTS: CampusHotspot[] = [
  {
    id: "vleugel-f",
    path:
      "M 280 58 L 84 89 L 122 323 L 316 294 Z " +
      "M 193 357 L 147 364 L 156 420 L 201 412 Z",
    labelAt: { x: 197, y: 172, text: "F" },
  },
  {
    id: "vleugel-b",
    path: "M 642 48 L 412 83 L 442 273 L 726 229 Z",
    hole: "M 606 105 L 621 193 L 513 210 L 499 123 Z",
    labelAt: { x: 663, y: 196, text: "B" },
  },
  {
    id: "vleugel-a",
    path:
      "M 862 340 L 628 400 L 598 284 L 564 293 L 550 258 L 533 262 L 536 274 L 533 281 L 439 306 L 457 382 L 554 357 L 561 375 L 559 380 L 497 396 L 500 409 L 471 418 L 468 429 L 442 434 L 437 420 L 388 433 L 389 448 L 343 459 L 316 296 L 263 304 L 289 471 L 282 477 L 292 515 L 192 512 L 195 565 L 500 516 L 507 520 L 514 539 L 534 544 L 545 532 L 543 508 L 568 500 L 583 542 L 564 550 L 574 592 L 593 632 L 613 625 L 659 578 L 617 465 L 810 413 L 811 398 L 872 383 Z",
    labelAt: { x: 562, y: 441, text: "A" },
  },
  {
    id: "vleugel-c",
    path:
      "M 970 616 L 941 527 L 678 623 L 659 580 L 614 626 L 633 679 L 738 662 L 751 697 L 797 680 L 803 685 L 900 650 L 897 633 L 909 626 L 916 638 Z",
    labelAt: { x: 850, y: 614, text: "C" },
  },
  {
    id: "vleugel-d",
    path:
      "M 560 693 L 561 739 L 589 766 L 634 750 L 648 740 L 658 742 L 757 948 L 839 909 L 726 667 L 637 680 L 634 694 L 601 706 L 595 704 L 590 687 L 567 695 Z",
    labelAt: { x: 696, y: 717, text: "D" },
  },
  {
    id: "vleugel-e",
    path:
      "M 474 524 L 196 567 L 207 604 L 221 630 L 239 621 L 275 680 L 303 671 L 329 739 L 342 735 L 346 738 L 357 771 L 304 792 L 333 873 L 485 819 L 485 804 L 587 766 L 559 739 L 559 694 L 509 716 L 513 738 L 474 752 L 469 750 L 395 546 Z",
    labelAt: { x: 344, y: 614, text: "E" },
  },
];

/** @deprecated Use ARNHEM_R26_WING_HOTSPOTS */
export const ARNHEM_CAMPUS_HOTSPOTS = ARNHEM_R26_WING_HOTSPOTS;

/**
 * Parking bays on Arnhem campus (approx. from
 * Parking-Arnhem-Campus.pdf). Coords are SVG viewBox 1024×948.
 * rotDeg = stall-row orientation (0 = rows run east–west).
 */
export type CampusParkingLot = {
  id: string;
  /** Centre in SVG coords */
  cx: number;
  cy: number;
  /** Lot size in SVG units */
  w: number;
  h: number;
  /** Rotation of the lot rectangle (degrees, SVG space) */
  rotDeg: number;
  /** Number of stall divider lines across the short axis */
  stalls: number;
};

export const ARNHEM_CAMPUS_PARKING_LOTS: CampusParkingLot[] = [
  /* NW strip along campus edge / north of R-29 */
  { id: "nw-r29", cx: 220, cy: 0, w: 400, h: 48, rotDeg: -39, stalls: 32 },
  /* Small bay north tip near Lange Water */
  { id: "n-lange", cx: 370, cy: -20, w: 100, h: 60, rotDeg: -39, stalls: 8 },
  /* Long strip east of R-31 — parallel to building axis (~82° / rotDeg -7.5) */
  { id: "e1-r31", cx: 450, cy: 125, w: 34, h: 120, rotDeg: -9.5, stalls: 8 },
  { id: "e2-r31", cx: 478, cy: 325, w: 34, h: 160, rotDeg: -9, stalls: 12 },
  /* West / south of R-27 */
  { id: "w-r27", cx: 120, cy: 350, w: 55, h: 120, rotDeg: -7.5, stalls: 8 },
  { id: "s-r27", cx: 260, cy: 435, w: 80, h: 32, rotDeg: 21, stalls: 6 },

  /* North of R-26 (B-wing side, south of Ruitenberglaan) */
  { id: "n-r26", cx: 740, cy: 460, w: 210, h: 36, rotDeg: -9, stalls: 14 },
  {
    id: "ne-r26-long",
    cx: 960,
    cy: 650,
    w: 420,
    h: 36,
    rotDeg: 66,
    stalls: 32,
  },
  /* Pocket NE of R-26 A/B */
  { id: "ne-r26-1", cx: 800, cy: 520, w: 78, h: 36, rotDeg: 66, stalls: 5 },
  { id: "ne-r26-2", cx: 790, cy: 615, w: 82, h: 46, rotDeg: -10, stalls: 5 },
  /* East of R-26 C-wing */
  { id: "e-r26", cx: 830, cy: 705, w: 48, h: 130, rotDeg: 72, stalls: 8 },
  /* South of R-26 — main lot as three bay columns */
  { id: "s-r26-l", cx: 700, cy: 920, w: 82, h: 160, rotDeg: 69, stalls: 10 },
  { id: "s-r26-r", cx: 890, cy: 840, w: 82, h: 120, rotDeg: 69, stalls: 7 },
];

/**
 * Roads on the Arnhem campus map (viewBox 1024×948).
 * cx/cy is the strip centre. length runs along the road, width is across it.
 * rotDeg matches the 3D strip angle (positive turns it clockwise on the map).
 * Draw order, lowest first: fietspad, then path, then road.
 */
export enum CampusRoadKind {
  /** Red cycle track, no centre dashes. */
  fietspad = "fietspad",
  /** Side road. Lighter asphalt, no centre dashes, drawn above fietspad. */
  path = "path",
  /** Main road. Dark asphalt with white centre dashes, drawn on top. */
  road = "road",
}

export type CampusRoad = {
  id: string;
  cx: number;
  cy: number;
  length: number;
  width: number;
  rotDeg: number;
  kind: CampusRoadKind;
  /** Overrides the colour for this kind. */
  color?: string;
};

export const ARNHEM_CAMPUS_ROADS: CampusRoad[] = [
  /* Lange Water — diagonal NE artery */
  {
    id: "lange-water-north",
    kind: CampusRoadKind.road,
    cx: 504,
    cy: -240,
    length: 320,
    width: 60,
    rotDeg: 100,
  },
  {
    id: "lange-water-middle",
    kind: CampusRoadKind.road,
    cx: 750,
    cy: 190,
    length: 730,
    width: 60,
    rotDeg: 128,
  },
  {
    id: "lange-water-south",
    kind: CampusRoadKind.road,
    cx: 1170,
    cy: 920,
    length: 1000,
    width: 60,
    rotDeg: 114,
  },
  /* Ruitenberglaan — east–west between the north cluster and R26 */
  {
    id: "ruitenberglaan-to-north-side",
    kind: CampusRoadKind.path,
    cx: 560,
    cy: 50,
    length: 120,
    width: 32,
    rotDeg: 40,
  },
  {
    id: "ruitenberglaan-to-north",
    kind: CampusRoadKind.path,
    cx: 520,
    cy: 175,
    length: 525,
    width: 32,
    rotDeg: 99,
  },
  {
    id: "ruitenberglaan-to-west",
    kind: CampusRoadKind.path,
    cx: 320,
    cy: 485,
    length: 524,
    width: 32,
    rotDeg: 9,
  },
  {
    id: "ruitenberglaan-to-east",
    kind: CampusRoadKind.fietspad,
    cx: 725,
    cy: 425,
    length: 310,
    width: 20,
    rotDeg: 9,
  },
];

/** Bus stops. cx/cy use the same 1024×948 viewBox. rotDeg matches the roads. */
export type CampusBusStop = {
  id: string;
  cx: number;
  cy: number;
  /** Degrees. Same angle as CampusRoad.rotDeg. */
  rotDeg: number;
  /** Along the stop, same axis as a road's length. */
  length: number;
  /** Across the stop. */
  width: number;
};

export const ARNHEM_CAMPUS_BUS_STOPS: CampusBusStop[] = [
  { id: "lange-water", cx: 800, cy: 330, rotDeg: -52, length: 80, width: 32 },
];

export const DEFAULT_CITY_ID: CampusCityId = "arnhem";
export const DEFAULT_BUILDING_ID = "r26";
export const DEFAULT_WING_ID = "vleugel-b";

export function getCampusCity(cityId: CampusCityId) {
  return CAMPUS_CITIES.find((city) => city.id === cityId)!;
}

export function getCampusBuilding(cityId: CampusCityId, buildingId: string) {
  return getCampusCity(cityId).buildings.find(
    (building) => building.id === buildingId,
  );
}

export function getCampusWing(
  cityId: CampusCityId,
  buildingId: string,
  wingId: string,
) {
  return getCampusBuilding(cityId, buildingId)?.wings?.find(
    (wing) => wing.id === wingId,
  );
}
