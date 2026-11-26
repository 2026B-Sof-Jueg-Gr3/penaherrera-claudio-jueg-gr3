// Kit de piezas del nivel 0 (docs/arte/kit_nivel00.md), entregado por el autor.
// Cada hoja es una imagen con varias piezas sueltas; aquí está el recorte de cada pieza
// [x, y, ancho, alto] en píxeles de la hoja, medido sobre su canal alfa (componentes
// conectados), y la fila donde empieza el suelo firme de las piezas pisables.
//
// Revisión 2 (gráficas mejoradas del autor, 2026-11-25): recortes medidos de nuevo.
// Revisión 3 (2026-11-26): hojas ordenadas por carpeta en v2/ (cielo, fondo, arboles, plantas,
// rocas, suelo, quebrada, interactivos, casa, primer_plano); árboles nuevos y kit de rocas pisables.

import cieloDia from '../../../assets/niveles/nivel00/v2/cielo/n0_cielo_dia.png';
import cieloAtardecer from '../../../assets/niveles/nivel00/v2/cielo/n0_cielo_atardecer.png';
import cieloNoche from '../../../assets/niveles/nivel00/v2/cielo/n0_cielo_noche.png';
import montanas from '../../../assets/niveles/nivel00/v2/fondo/n0_montanas.png';
import colinas from '../../../assets/niveles/nivel00/v2/fondo/n0_colinas.png';
import arboles from '../../../assets/niveles/nivel00/v2/arboles/n0_arboles.png';
import pajonal from '../../../assets/niveles/nivel00/v2/plantas/n0_pajonal.png';
import rocas from '../../../assets/niveles/nivel00/v2/rocas/n0_rocas.png';
import suelo from '../../../assets/niveles/nivel00/v2/suelo/n0_suelo.png';
import sueloTira from '../../../assets/niveles/nivel00/v2/suelo/l00_suelo_tira_guia_v1.png';
import rocasPlataformas from '../../../assets/niveles/nivel00/v2/rocas/n0_rocas_plataformas.webp';
import rocaTrepar from '../../../assets/niveles/nivel00/v2/rocas/n0_roca_trepar.png';
import interactivos from '../../../assets/niveles/nivel00/v2/interactivos/n0_interactivos.png';
import quebrada from '../../../assets/niveles/nivel00/v2/quebrada/n0_quebrada.png';
import cocinaFondo from '../../../assets/niveles/nivel00/v2/casa/n0_cocina_fondo.png';
import primerPlano from '../../../assets/niveles/nivel00/v2/primer_plano/n0_primer_plano.png';
import frenteTira from '../../../assets/niveles/nivel00/v2/primer_plano/n0_frente_tira.webp';
import frenteTira2 from '../../../assets/niveles/nivel00/v2/primer_plano/n0_frente_tira2.webp';
// En esta entrega los contenidos llegaron intercambiados: los objetos de la casa (cántaro,
// costal, banco…) están en n0_cocina_objetos.png y los de la cocina (fogón, telar…) en
// n0_objetos_casa.png. Aquí se asigna cada hoja por lo que contiene.
import objetosCasa from '../../../assets/niveles/nivel00/v2/casa/n0_cocina_objetos.png';
import cocinaObjetos from '../../../assets/niveles/nivel00/v2/casa/n0_objetos_casa.png';

// Casa, corral y chacra (kit §E): OPCIONALES. Se buscan en la carpeta del nivel con su nombre;
// si no están, el nivel se arma sin ellos y avisa en la consola en lugar de romperse.
const PROPS = import.meta.glob('../../../assets/niveles/nivel00/**/l00_prop_*.{png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const prop = (name) =>
  Object.entries(PROPS).find(([file]) => file.split('/').pop().replace(/\.\w+$/, '') === `l00_prop_${name}`)?.[1];

export const SHEETS = Object.fromEntries(
  Object.entries({
    cieloDia,
    cieloAtardecer,
    cieloNoche,
    montanas,
    colinas,
    arboles,
    pajonal,
    rocas,
    rocasPlataformas,
    suelo,
    sueloTira,
    rocaTrepar,
    interactivos,
    objetosCasa,
    quebrada,
    cocinaFondo,
    cocinaObjetos,
    primerPlano,
    frenteTira,
    frenteTira2,
    casa: prop('casa'),
    corral: prop('corral'),
    chacra: prop('chacra'), //            tierra arada (día 1)
    chacraMaiz: prop('chacra_maiz'), //   la misma chacra con el maíz crecido
    azadon: prop('azadon'), //            el azadón de la abuelita (se recoge)
    arbolInclinado: prop('arbol_inclinado'), // el polylepis que se dobla sobre el camino, al final
    barrera1: prop('barrera_1'), //           raíces trenzadas que cierran el camino (entera)
    barrera2: prop('barrera_2'), //           agrietada
    barrera3: prop('barrera_3'), //           rompiéndose
    barrera4: prop('barrera_4'), //           restos en el suelo
  }).filter(([, url]) => Boolean(url)),
);

/**
 * Opciones de aislamiento por hoja. `dehaze`: la hoja trae niebla semitransparente pintada
 * entre las piezas (los árboles); se quita y no cuenta para separar las piezas.
 */
export const SHEET_OPTIONS = {
  frenteTira: { minAlpha: 200 }, // la tira trae un halo dorado suave alrededor de las rocas
};

/**
 * Recortes por hoja. `top`: fila (dentro del recorte) donde empieza el suelo firme, para las
 * piezas que Inti pisa. `auto`: el recorte se calcula al cargar (imágenes que pueden cambiar).
 * `platforms` con `fx0/fx1/fy`: plataformas en fracciones del recorte (0–1), para que sirvan
 * aunque la imagen se regenere con otro tamaño.
 */
export const FRAMES = {
  // Panorama nuevo (2026-11-26): Imbabura, Cotacachi nevado y lomas con niebla. Recorte al contenido.
  montanas: { todo: { auto: true } },
  colinas: { todo: [0, 708, 1536, 316] },
  // Árboles nuevos del autor (2026-11-26): sin niebla pintada; cada uno se separa por sus píxeles.
  arboles: {
    // `trimBottom`: se corta el abanico de raíces de abajo (fracción del alto); el tronco entra
    // en el pasto y el árbol no parece apoyado sobre sus raíces, flotando.
    polylepisGrande: { rect: [8, 36, 492, 940], trimBottom: 0.05 },
    polylepisMediano: { rect: [460, 332, 376, 628], trimBottom: 0.06 },
    polylepisPequeno: { rect: [800, 556, 240, 404], trimBottom: 0.09 },
    arbolSolitario: { rect: [1012, 376, 520, 596], trimBottom: 0.08 },
  },
  // Kit de rocas pisables (2026-11-26): lomos de musgo. `autoTop` mide dónde se pisa sobre el
  // dibujo. Las dos flotantes (con piedritas cayendo) no se usan en el nivel 0.
  rocasPlataformas: {
    larga: { rect: [32, 164, 624, 280], autoTop: true },
    escalon: { rect: [712, 112, 492, 336], autoTop: { tiers: 2 } }, // dos alturas
    pilar: { rect: [1240, 12, 276, 436], autoTop: true }, //           columna: se trepa
    flotanteA: { rect: [92, 448, 328, 320], autoTop: true },
    arco: { rect: [564, 480, 536, 284], autoTop: true },
    flotanteB: { rect: [1148, 488, 296, 276], autoTop: true },
    baja: { rect: [44, 788, 560, 212], autoTop: true },
    bloque: { rect: [692, 812, 320, 192], autoTop: true },
    rampa: { rect: [1096, 752, 388, 248], autoTop: true },
  },
  pajonal: {
    pajaPequena: [48, 208, 316, 276],
    pajaMediana: [412, 72, 308, 416], //  paja alta con espigas
    pajaGrande: [768, 216, 380, 268],
    frailejonPequeno: [416, 540, 288, 428],
    frailejonMediano: [20, 556, 360, 416],
    frailejonAlto: [1160, 24, 328, 468],
    chuquiraguaPequena: [740, 668, 320, 288],
    chuquiraguaGrande: [1124, 648, 376, 308],
  },
  // Lajas y rocas grandes: también se pisan (nivel 0, tramos de las lajas y del mirador).
  // Su lomo es irregular: `autoTop` mide la plataforma sobre el dibujo (Parallax.js), solo
  // en el tramo alto y parejo, para que Inti no quede flotando donde la roca se curva.
  rocas: {
    lajaA: { rect: [36, 52, 696, 336], autoTop: true },
    // Su lomo sube en rampa de izquierda a derecha: un escalón a media rampa para subirla a saltos.
    lajaB: { rect: [744, 48, 760, 348], autoTop: true, platforms: [{ from: 844, to: 994, row: 143 }] },
    rocaA: { rect: [44, 456, 424, 312], autoTop: true },
    rocaB: { rect: [548, 464, 432, 304], autoTop: true },
    rocaC: [1060, 468, 424, 304],
    piedraA: [176, 856, 228, 128],
    piedraB: [644, 844, 236, 144],
    piedraC: [1116, 844, 212, 144],
  },
  suelo: {
    bordeIzq: { rect: [44, 184, 460, 404], top: 94 },
    // Recortado 14 px por lado: los bordes traen semitransparencia que se veía como una raya.
    centro: { rect: [550, 224, 440, 364], top: 57 },
    bordeDer: { rect: [1036, 192, 460, 396], top: 90 },
    repisa: { rect: [44, 696, 532, 172], top: 42 },
    camino: [640, 772, 440, 80],
    escalon: { rect: [1140, 756, 336, 96], top: 12 },
  },
  // `inset`: la columna se choca más adentro que el borde del recorte (24 % por lado), para
  // que Inti, al trepar, quede pegado a la piedra y no flotando a su lado.
  rocaTrepar: { roca: { rect: [96, 24, 820, 1500], top: 110, inset: 0.24 } },
  interactivos: {
    piedraEmpujar: { rect: [52, 168, 280, 264], top: 9 },
    tierraBlanda: [380, 236, 344, 180],
    tierraCavada: [768, 232, 352, 184],
    lena: [1184, 216, 304, 196],
    cuerda: [712, 560, 312, 344],
    fogataApagada: [28, 696, 324, 184],
    fogataLista: [384, 672, 320, 208],
    puente: { rect: [1032, 652, 488, 192], top: 104 }, // se camina sobre las tablas (no sobre la cuerda)
  },
  objetosCasa: {
    cantaro: [12, 168, 272, 344],
    ollas: [292, 304, 264, 216],
    mazorcas: [568, 140, 176, 360],
    mantaTendida: [776, 144, 380, 360],
    banco: [1168, 316, 368, 188],
    paja: [4, 712, 332, 216],
    bebedero: [336, 728, 364, 192],
    costal: [708, 644, 252, 276],
    canasta: [976, 676, 260, 248],
    banquito: [1260, 692, 252, 232],
  },
  quebrada: {
    agua: [412, 88, 688, 88], // sin las rayas oscuras de los extremos (se repite)
    // Solo la parte de tierra de cada orilla: su trozo de agua trae cortes rectos.
    // `fade`: sus costados y bases vienen cortados en recto; se desvanecen sobre la tierra.
    orillaIzq: { rect: [28, 148, 430, 296], top: 113, fade: { left: 0.25, bottom: 0.35 } },
    orillaDer: { rect: [1000, 168, 504, 276], top: 87, fade: { right: 0.25, bottom: 0.35 } },
    piedrasPaso: { rect: [312, 516, 652, 120], top: 10 }, // dos piedras
    piedraPaso: { rect: [976, 540, 252, 92], top: 4 }, //    una piedra
    cascada: [368, 672, 768, 308],
  },
  cocinaObjetos: {
    telar: [776, 108, 340, 340],
    estante: [1160, 120, 360, 320],
    fogon: [16, 184, 340, 252],
    cama: [376, 232, 396, 208],
    mazorcasColgadas: [56, 592, 384, 308],
    tapiz: [516, 552, 456, 376],
    puerta: [1068, 528, 380, 408],
  },
  // Casa, corral y chacra: recorte automático al contenido, porque se van a regenerar.
  casa: { casa: { auto: true } },
  corral: { corral: { auto: true } },
  // La chacra del autor (2026-11-26): plana, con su cerco de piedras; no se pisa encima.
  chacra: { chacra: { auto: true } },
  chacraMaiz: { chacra: { auto: true } },
  azadon: { azadon: { auto: true } },
  arbolInclinado: { arbol: { auto: true } },
  // La barrera de raíces: los 4 cuadros tienen el mismo encuadre (no se recortan al contenido).
  barrera1: { img: [0, 0, 500, 549] },
  barrera2: { img: [0, 0, 500, 549] },
  barrera3: { img: [0, 0, 500, 549] },
  barrera4: { img: [0, 0, 500, 549] },
  primerPlano: {
    ramaA: [92, 28, 652, 452],
    ramaB: [836, 28, 636, 412],
    pajaAlta: [16, 464, 288, 488],
    pajaMedia: [288, 640, 220, 308],
    pajaBaja: [520, 716, 180, 232],
    chuquiraguaA: [736, 548, 140, 404],
    chuquiraguaB: [920, 524, 172, 428],
    helecho: [1088, 560, 428, 392],
  },
};
