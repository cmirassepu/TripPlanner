/**
 * Los dibujos del mapa ilustrado. No es un plano: es una lámina.
 *
 * Cada dibujo tiene el suelo en y=0, está centrado en x=0 y ocupa unos 200 de
 * ancho. Van en SVG dentro del código para que se vean nítidos al ampliar y
 * funcionen sin red. Para cambiar uno basta con sustituir su entrada.
 */

const rep = (n: number, f: (i: number) => string): string => Array.from({ length: n }, (_, i) => f(i)).join('');

const palm = (x: number, y: number, k = 1): string => `<g transform="translate(${x} ${y}) scale(${k})">
  <path d="M-3 0Q2-30-1-62h6Q7-30 5 0z" fill="#9A6B3F"/>
  <g fill="none" stroke="#4F8A4B" stroke-width="7" stroke-linecap="round"><path d="M2-62Q-14-82-34-68"/><path d="M2-62Q18-82 38-68"/><path d="M2-62Q-8-92-24-92"/><path d="M2-62Q12-92 28-92"/><path d="M2-62Q-14-64-26-48"/><path d="M2-62Q18-64 30-48"/></g></g>`;

const tree = (x: number, y: number, k = 1, fruit = false): string => `<g transform="translate(${x} ${y}) scale(${k})">
  <path d="M-3 0h6v-22h-6z" fill="#8A5E38"/><circle cx="0" cy="-36" r="20" fill="#5E9A55"/><circle cx="-7" cy="-41" r="10" fill="#74AE66"/>
  ${fruit ? '<g fill="#F08A24"><circle cx="8" cy="-30" r="3.6"/><circle cx="-10" cy="-28" r="3.6"/><circle cx="3" cy="-46" r="3.6"/><circle cx="13" cy="-42" r="3.6"/></g>' : ''}</g>`;

export const ART: Record<string, string> = {
  giralda: `<g>
    <path d="M-100 0v-58l14-10 14 10 14-10 14 10 14-10 14 10V0z" fill="#E3C08C"/><path d="M-100-40h84v6h-84z" fill="#CFA468"/>
    ${rep(3, (i) => `<path d="M${-92 + i * 27} 0v-18a8 9 0 0 1 16 0V0z" fill="#8F6436"/>`)}
    ${rep(4, (i) => `<path d="M${-100 + i * 28}-66l3-16 3 16z" fill="#CFA468"/>`)}
    <circle cx="-58" cy="-47" r="7" fill="#8FB8CF" stroke="#CFA468" stroke-width="3"/>
    <path d="M0 0v-150h58V0z" fill="#D9A066"/><path d="M44 0v-150h14V0z" fill="#C2854B"/>
    <g fill="#B9783F"><path d="M5-140h12v44H5zM41-140h12v44H41zM5-86h12v44H5zM41-86h12v44H41z" opacity=".55"/></g>
    <g fill="#7A4B25"><path d="M23-104v-20a6 7 0 0 1 12 0v20zM23-52v-20a6 7 0 0 1 12 0v20zM23 0v-18a6 7 0 0 1 12 0V0z"/></g>
    <path d="M-5-150h68v-8H-5z" fill="#F3DDB4"/>
    <path d="M4-158v-34h50v34z" fill="#EBC690"/><g fill="#7A4B25">${rep(3, (i) => `<path d="M${9 + i * 15}-160v-16a5 6 0 0 1 10 0v16z"/>`)}</g>
    <path d="M0-192h58v-6H0z" fill="#F3DDB4"/><path d="M13-198v-20h32v20z" fill="#EBC690"/><path d="M20-200v-9a4 5 0 0 1 8 0v9zM31-200v-9a4 5 0 0 1 8 0v9z" fill="#7A4B25"/>
    <path d="M13-218q16-24 32 0z" fill="#D9A066"/><path d="M27.500-230h3v-14h-3z" fill="#6B5B3A"/><path d="M29-244l12 5-12 6z" fill="#3E7C74"/><circle cx="29" cy="-248" r="4" fill="#3E7C74"/></g>`,

  alcazar: `<g>${palm(-66, -8, 1.25)}${palm(78, -8, 1)}
    <path d="M-98 0v-62h196V0z" fill="#C9573A"/><path d="M-98 0v-12h196V0z" fill="#A94529"/>
    <g fill="#C9573A">${rep(8, (i) => `<path d="M${-98 + i * 26}-60v-12l7-8 7 8v12z"/>`)}</g>
    <path d="M-40 0v-92h80V0z" fill="#DD7350"/><g fill="#DD7350">${rep(4, (i) => `<path d="M${-40 + i * 22}-90v-11l7-8 7 8v11z"/>`)}</g>
    <path d="M-20 0v-36a20 22 0 0 1 40 0V0z" fill="#F7E6C6"/><path d="M-14 0v-34a14 17 0 0 1 28 0V0z" fill="#5A2A1C"/>
    <path d="M-15-84h30v20h-30z" fill="#F7E6C6"/><path d="M-9-69q0-9 7-9l2-3 3 3q6 1 6 9z" fill="#E0A526"/>
    <g fill="#5A2A1C">${rep(2, (i) => `<path d="M${-76 + i * 142}-26v-12a5 6 0 0 1 10 0v12z"/>`)}</g></g>`,

  'santa-cruz': `<g>
    <path d="M-90 0v-84h58V0z" fill="#FFFDF6"/><path d="M-95-84l34-24 34 24z" fill="#C4653C"/><path d="M-90 0v-10h58V0z" fill="#E9B23C"/>
    <path d="M-32 0v-112h56V0z" fill="#F6D98F"/><path d="M-37-112l33-22 33 22z" fill="#B65732"/><path d="M-32 0v-10h56V0z" fill="#C4653C"/>
    <path d="M34 0v-78h56V0z" fill="#FFFDF6"/><path d="M29-78l33-22 33 22z" fill="#C4653C"/><path d="M34 0v-10h56V0z" fill="#3D7FA6"/>
    <g fill="#3E6B57"><path d="M-80-66h14v22h-14zM-56-66h14v22h-14zM-18-94h12v22h-12zM0-94h12v22H0zM46-60h12v20H46zM68-60h12v20H68z"/></g>
    <path d="M-68 0v-26a8 9 0 0 1 16 0V0zM-13 0v-30a9 10 0 0 1 18 0V0zM54 0v-24a8 9 0 0 1 16 0V0z" fill="#7A4B25"/>
    <g fill="none" stroke="#3B3A36" stroke-width="2.500"><path d="M-22-64h38M-22-64v9M-14-64v9M-6-64v9M2-64v9M10-64v9M16-64v9M-22-55h38"/></g>
    <g fill="#D8436B"><circle cx="-16" cy="-56" r="5"/><circle cx="-5" cy="-54" r="6"/><circle cx="8" cy="-56" r="5"/><circle cx="-73" cy="-42" r="5"/><circle cx="-49" cy="-42" r="5"/><circle cx="74" cy="-38" r="5"/></g>
    ${tree(28, 6, 0.95, true)}</g>`,

  break: `<g><ellipse cx="0" cy="-8" rx="88" ry="17" fill="#B98046"/><ellipse cx="0" cy="-13" rx="88" ry="17" fill="#D8A167"/>
    <path d="M-64-14l-7-64h40l-7 64q-13 6-26 0z" fill="#F2B632"/><path d="M-72-78h42l-1.500 14h-39z" fill="#FFF8E6"/><circle cx="-62" cy="-80" r="8" fill="#FFF8E6"/><circle cx="-50" cy="-83" r="9" fill="#FFF8E6"/><circle cx="-39" cy="-80" r="8" fill="#FFF8E6"/>
    <ellipse cx="30" cy="-17" rx="50" ry="12" fill="#fff"/><ellipse cx="30" cy="-19" rx="38" ry="8" fill="#DCE9EF"/>
    <path d="M-2-22q32-26 62-1-30 9-62 1z" fill="#E7B04A"/><path d="M4-24q26-16 48-2" fill="none" stroke="#C97F2C" stroke-width="3"/>
    <path d="M40-22l14-40" stroke="#8A5E38" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="-50" r="8" fill="#6E8F3A"/><circle cx="52" cy="-51" r="2.500" fill="#C9412F"/><circle cx="45" cy="-36" r="8" fill="#7FA044"/></g>`,

  'plaza-espana': `<g>
    <path d="M-100-8q0-66 100-66t100 66v-26q0-62-100-62t-100 62z" fill="#D98A55"/>
    <path d="M-92-22q6-46 92-46t92 46" fill="none" stroke="#7A3F22" stroke-width="13" stroke-dasharray="7 6"/>
    <path d="M-100-34q0-62 100-62t100 62" fill="none" stroke="#F5DDB0" stroke-width="5"/>
    ${[-92, 92].map((x) => `<g transform="translate(${x} 0)"><path d="M-13 0v-116h26V0z" fill="#D07C48"/><path d="M4 0v-116h9V0z" fill="#B76537"/><path d="M-16-116h32v-6h-32zM-16-62h32v-5h-32z" fill="#F5DDB0"/><path d="M-10-122v-26h20v26z" fill="#D98A55"/><path d="M-4-124v-14a4 5 0 0 1 8 0v14zM-5-76v-20a5 6 0 0 1 10 0v20z" fill="#6A351C"/><path d="M-11-148q11-22 22 0z" fill="#3D7FA6"/><path d="M-1-158h2v-16h-2z" fill="#6B5B3A"/></g>`).join('')}
    <path d="M-28-60v-44h56v44z" fill="#D98A55"/><path d="M-32-104L0-126l32 22z" fill="#C06C3D"/><path d="M-20-62v-22a5 6 0 0 1 10 0v22zM-5-62v-22a5 6 0 0 1 10 0v22zM10-62v-22a5 6 0 0 1 10 0v22z" fill="#6A351C"/>
    <path d="M-78 2q0-34 78-34t78 34" fill="none" stroke="#79BBD3" stroke-width="13"/><path d="M-10-24q10-14 20 0v-8q-10-13-20 0z" fill="#F5DDB0" stroke="#3D7FA6" stroke-width="2.500"/>
    <ellipse cx="0" cy="-2" rx="24" ry="8" fill="#F5DDB0"/><ellipse cx="0" cy="-4" rx="18" ry="5" fill="#79BBD3"/><path d="M0-4q-9-20-13-6M0-4q9-20 13-6M0-4v-19" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>`,

  pilatos: `<g><path d="M-88 0v-104H88V0z" fill="#F8EBD0"/><path d="M-94-104H94v-9H-94z" fill="#C4653C"/>
    <path d="M-88-58H88v5H-88z" fill="#D9B981"/>
    ${rep(4, (i) => `<path d="M${-78 + i * 42} 0v-28a15 17 0 0 1 30 0V0z" fill="#A9784A"/><path d="M${-73 + i * 42}-66v-14a10 11 0 0 1 20 0v14z" fill="#A9784A"/>`)}
    <g fill="#fff">${rep(5, (i) => `<path d="M${-87 + i * 42}-30h7V0h-7z"/>`)}</g>
    ${rep(5, (i) => `<g transform="translate(${-83.5 + i * 42} -4)"><path d="M-5-10h10V4H-5z" fill="#2F7E9B"/><path d="M0-8l4 5-4 5-4-5z" fill="#F0B93A"/></g>`)}
    <path d="M-20 4h40l-5-9h-30z" fill="#CDD3D2"/><path d="M-5-5h10v-16H-5z" fill="#E5E9E7"/><ellipse cx="0" cy="-22" rx="17" ry="6" fill="#CDD3D2"/><circle cx="0" cy="-33" r="7" fill="#E5E9E7"/><path d="M-6-37q6-11 12 0z" fill="#B7C0BE"/></g>`,

  setas: `<g>
    ${[-62, 4, 66].map((x, i) => `<path d="M${x - 9} 0q2-34-13-${i === 1 ? 70 : 52}h44q-15 ${i === 1 ? 36 : 18}-13 ${i === 1 ? 70 : 52}z" fill="#C99C5E"/>`).join('')}
    <path d="M-108-62q8-34 46-32 14-30 66-28 46-2 58 26 42-4 46 28-20 18-52 12-20 14-52 12-34 4-54-10-36 10-58-8z" fill="#E6C48E" stroke="#B98A4C" stroke-width="3"/>
    <g fill="none" stroke="#B98A4C" stroke-width="3"><path d="M-92-78q44 6 92-4t98-6M-100-64q50 14 104 6t104-8M-54-100q50 10 112-4"/><path d="M-80-86l6 34M-58-95l4 42M-36-102l2 50M-12-116l0 64M12-121l-2 74M36-120l-4 72M58-104l-2 54M80-96l2 46M96-88l0 36"/></g>
    <circle cx="-22" cy="-6" r="4.500" fill="#3D7FA6"/><path d="M-26 6v-7h8v7z" fill="#3D7FA6"/><circle cx="34" cy="-4" r="4.500" fill="#C9412F"/><path d="M30 8v-7h8v7z" fill="#C9412F"/></g>`,

  triana: `<g><path d="M-86 0v-66H70V0z" fill="#FFF6E0"/><path d="M-92-66H76v-8H-92z" fill="#C4653C"/><path d="M-52-74h88v-20q-44-24-88 0z" fill="#FFF6E0"/><path d="M-54-93q46-26 92 0" fill="none" stroke="#C4653C" stroke-width="6"/>
    <path d="M-34-78h52v-13h-52z" fill="#2F7E9B"/><path d="M-29-84.500h42" stroke="#fff" stroke-width="3" stroke-dasharray="5 3"/>
    ${rep(3, (i) => `<path d="M${-78 + i * 50} 0v-32a17 18 0 0 1 34 0V0z" fill="#7C4A2A"/><path d="M${-81 + i * 50}-34h40l5 14h-50z" fill="${['#C9412F', '#3E8E62', '#E0A526'][i]}"/><path d="M${-73 + i * 50}-34l-3 14M${-61 + i * 50}-34v14M${-49 + i * 50}-34l3 14" stroke="#fff" stroke-width="5"/>`)}
    <g transform="translate(86 2) scale(.85)"><path d="M-17-8q-9-22 9-34v-9h16v9q18 12 9 34-17 10-34 0z" fill="#fff" stroke="#2F6F9B" stroke-width="2.500"/><path d="M-19-22q19 9 38 0" fill="none" stroke="#2F6F9B" stroke-width="4"/><circle cx="0" cy="-32" r="4" fill="#F0B93A"/><path d="M-10-10q10 5 20 0" fill="none" stroke="#F0B93A" stroke-width="3"/></g></g>`,

  'plaza-cuba': `<g>${palm(-74, -4, 1.35)}${palm(76, -4, 1.2)}
    <path d="M-52-6v-52h104v52h-16a36 34 0 0 0-72 0z" fill="#D9CDB4"/><path d="M-60-58h120v-10H-60z" fill="#F1E7D0"/><path d="M-60-58h120v4H-60z" fill="#B9AB8D"/>
    <g fill="none" stroke="#6B7F88" stroke-width="3">${rep(4, (i) => `<path d="M${-45 + i * 30}-68v-30"/>`)}</g><g fill="#F0B93A">${rep(4, (i) => `<circle cx="${-45 + i * 30}" cy="-101" r="6"/>`)}</g>
    <path d="M-34-4q8-7 17 0t17 0 17 0 17 0" fill="none" stroke="#5FA9C6" stroke-width="6" stroke-linecap="round"/><path d="M-34 5q8-7 17 0t17 0 17 0 17 0" fill="none" stroke="#86C5DB" stroke-width="6" stroke-linecap="round"/></g>`,

  betis: `<g>${[['#E9B23C', 92], ['#FFFDF6', 118], ['#D9745A', 100], ['#7FB3C8', 126], ['#F6D98F', 96]].map(([c, h], i) => {
    const x = -100 + i * 40;
    const top = -Number(h);
    return `<path d="M${x} 0v${top}h40V0z" fill="${c}"/><path d="M${x - 2} ${top}h44v-7h-44z" fill="#B65732"/>${[0, 1].map((r) => `<path d="M${x + 7} ${top + 14 + r * 32}h9v18h-9zM${x + 24} ${top + 14 + r * 32}h9v18h-9z" fill="#4C6A61"/><path d="M${x + 4} ${top + 33 + r * 32}h32" stroke="#3B3A36" stroke-width="2.500"/>`).join('')}<path d="M${x + 13} 0v-17a7 8 0 0 1 14 0V0z" fill="#7A4B25"/>`;
  }).join('')}<path d="M-104 0h208v11h-208z" fill="#CBB58A"/><path d="M-104 6h208" stroke="#A98F5E" stroke-width="2" stroke-dasharray="16 3"/></g>`,

  'santa-ana': `<g><path d="M-98 0v-74l58-32 58 32V0z" fill="#C98A55"/><path d="M-102-72l62-36 62 36v-9l-62-36-62 36z" fill="#A8602F"/>
    <path d="M-60 0v-34q0-20 20-26 20 6 20 26V0z" fill="#F1DDB3"/><path d="M-53 0v-32q0-15 13-20 13 5 13 20V0z" fill="#5E3519"/><circle cx="-40" cy="-80" r="9" fill="#8FB8CF" stroke="#F1DDB3" stroke-width="4"/>
    <path d="M-92 0v-50h9V0zM2 0v-50h9V0z" fill="#B57440"/>
    <path d="M26 0v-140h48V0z" fill="#B9713C"/><path d="M62 0v-140h12V0z" fill="#9C5B2C"/><path d="M22-140h56v-7H22zM22-88h56v-6H22z" fill="#F1DDB3"/>
    <path d="M32-98v-24a7 8 0 0 1 14 0v24zM54-98v-24a7 8 0 0 1 14 0v24zM42-28v-24a7 8 0 0 1 14 0v24z" fill="#5E3519"/>
    <path d="M30-147v-30h40v30z" fill="#2F7E9B"/><path d="M30-162h40" stroke="#F0D79C" stroke-width="4" stroke-dasharray="6 4"/><path d="M42-150v-16a7 8 0 0 1 14 0v16z" fill="#123F52"/><path d="M27-177h46L50-206z" fill="#2F6F9B"/><path d="M48.500-204h3v-20h-3zM43-218h14v3H43z" fill="#6B5B3A"/></g>`,

  marineros: `<g><path d="M-78 0v-104H78V0z" fill="#FFFDF6"/><path d="M-78 0v-104h9V0zM69 0v-104h9V0zM-84-104H84v-9H-84z" fill="#E0A93A"/>
    <path d="M-40-113q4-30 40-32 36 2 40 32z" fill="#FFFDF6"/><path d="M-43-113q4-33 43-35 39 2 43 35" fill="none" stroke="#E0A93A" stroke-width="7"/>
    <path d="M-20-147v-34h40v34z" fill="#FFFDF6"/><path d="M-24-181h48L0-201z" fill="#E0A93A"/><path d="M-9-150v-18a9 9 0 0 1 18 0v18z" fill="#7B94A0"/><path d="M-6-153q6-20 12 0z" fill="#B88A2D"/><path d="M-1.500-199h3v-18h-3zM-6-212h12v3H-6z" fill="#6B5B3A"/>
    <path d="M-20 0v-50a20 22 0 0 1 40 0V0z" fill="#E0A93A"/><path d="M-14 0v-48a14 16 0 0 1 28 0V0z" fill="#2E6B4F"/><path d="M0-62V0" stroke="#1D4A36" stroke-width="2"/>
    <g fill="none" stroke="#2E6B4F" stroke-width="5" stroke-linecap="round"><circle cx="0" cy="-126" r="4"/><path d="M0-121v26M-8-114H8M-14-104q3 11 14 11t14-11"/></g>
    ${[-48, 48].map((x) => `<g transform="translate(${x} 0)"><path d="M-14-26v-46h28v46z" fill="#2F7E9B" stroke="#F0B93A" stroke-width="4"/><circle cx="0" cy="-57" r="6" fill="#F7E6C6"/><path d="M-9-29q1-20 9-20t9 20z" fill="${x < 0 ? '#7C3FA0' : '#3E8E62'}"/></g>`).join('')}</g>`,

  altozano: `<g><path d="M-14-26q58-34 116 0v14q-58-34-116 0z" fill="#5C7F74"/><path d="M-14-28q58-34 116 0" fill="none" stroke="#E9DDBE" stroke-width="9"/><g fill="none" stroke="#3F6157" stroke-width="5"><circle cx="10" cy="-12" r="11"/><circle cx="44" cy="-18" r="14"/><circle cx="78" cy="-12" r="11"/></g><path d="M-10 8q9-7 18 0t18 0 18 0 18 0 18 0 18 0" fill="none" stroke="#5FA9C6" stroke-width="6" stroke-linecap="round"/>
    <path d="M-88 0v-70h52V0z" fill="#B9653A"/><path d="M-46 0v-70h10V0z" fill="#9A4F2A"/><path d="M-92-70h60v-7h-60z" fill="#F1DDB3"/><path d="M-73 0v-32a11 12 0 0 1 22 0V0z" fill="#5E2F18"/><path d="M-84-50h44" stroke="#2F7E9B" stroke-width="6" stroke-dasharray="7 3"/>
    <path d="M-86-77q2-38 24-40 22 2 24 40z" fill="#E8D7AE"/><path d="M-82-92l40 0M-78-104h32" stroke="#2F7E9B" stroke-width="6" stroke-dasharray="6 4"/><path d="M-68-117v-14h12v14z" fill="#B9653A"/><path d="M-70-131q8-13 16 0z" fill="#2F7E9B"/><path d="M-63.500-137h3v-18h-3zM-69-150h14v3h-14z" fill="#6B5B3A"/>
    <path d="M-36 0v-112h22V0z" fill="#C6764A"/><path d="M-39-112h28v-6h-28z" fill="#F1DDB3"/><path d="M-33-118v-26h16v26z" fill="#C6764A"/><path d="M-29-120v-13a4 5 0 0 1 8 0v13zM-30-78v-16a5 6 0 0 1 10 0v16z" fill="#5E2F18"/><path d="M-36-144q11-20 22 0z" fill="#2F7E9B"/></g>`,
};

/** El fondo: río, puente, parque y adornos. Lienzo de 1000 × 1360, norte arriba. */
const SEVILLE = `
  <path d="M215-400C130-60 330 210 262 480 215 690 300 860 372 1010 430 1140 410 1500 440 1800H-600V-400z" fill="#F6E7CB"/>
  <path d="M215-400C130-60 330 210 262 480 215 690 300 860 372 1010 430 1140 410 1500 440 1800" fill="none" stroke="#5FA9C6" stroke-width="118"/>
  <path d="M215-400C130-60 330 210 262 480 215 690 300 860 372 1010 430 1140 410 1500 440 1800" fill="none" stroke="#86C5DB" stroke-width="102"/>
  <g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"><path d="M232 120q12-9 24 0t24 0M250 330q12-9 24 0t24 0M236 760q12-9 24 0t24 0M330 1000q12-9 24 0t24 0M392 1230q12-9 24 0t24 0"/></g>
  <path d="M560 1010Q720 900 905 1000 1010 1100 940 1240 800 1340 610 1290 500 1160 560 1010z" fill="#BFD9A3"/>
  <g>${[[600, 1060], [566, 1130], [600, 1240], [925, 1050], [950, 1130], [905, 1220], [690, 1280], [810, 1290], [655, 1000]].map(([x, y], i) => tree(x, y, 1 + (i % 3) * 0.15)).join('')}</g>
  <g>${[[620, 470], [900, 480], [560, 330], [600, 640], [90, 800], [60, 400], [140, 330], [480, 960], [945, 905], [120, 1010]].map(([x, y], i) => (i % 3 === 0 ? palm(x, y, 0.8) : tree(x, y, 0.85, true))).join('')}</g>
  <g fill="#fff" stroke="#E3CFA6" stroke-width="2">${[[640, 210], [690, 190], [920, 190], [960, 240], [585, 415], [640, 560], [930, 620], [50, 540], [95, 520], [60, 940], [160, 1060], [110, 1160], [520, 1090], [505, 1230], [180, 200], [90, 170]].map(([x, y]) => `<path d="M${x - 17} ${y}v-24h34v24z"/><path d="M${x - 21} ${y - 24}l21-15 21 15z" fill="#D88B5E" stroke="none"/><path d="M${x - 4} ${y}v-11h8v11z" fill="#B0764A" stroke="none"/>`).join('')}</g>
  <g transform="translate(400 905)"><path d="M-26 0v-74h52V0z" fill="#F0D79C"/><path d="M8 0v-74h18V0z" fill="#DDBB72"/><g fill="#F0D79C">${rep(4, (i) => `<path d="M${-28 + i * 15}-72v-12h9v12z"/>`)}</g><path d="M-14-84v-26h28v26z" fill="#F0D79C"/><path d="M-9-110v-14H9v14z" fill="#F0D79C"/><path d="M-9-124q9-15 18 0z" fill="#E0A526"/><path d="M-13-32v-14a4 5 0 0 1 8 0v14zM5-32v-14a4 5 0 0 1 8 0v14z" fill="#8F6436"/></g>
  <g transform="translate(372 1100) rotate(6)"><path d="M-44 0h88l-13 21h-62z" fill="#C9573A"/><path d="M-32-15h58V0h-58z" fill="#fff"/><path d="M-26-11h9v7h-9zM-10-11h9v7h-9zM6-11h9v7H6z" fill="#3D7FA6"/></g>
  <g transform="translate(247 610)"><path d="M-96 14q96-46 192 0v20q-96-46-192 0z" fill="#5C7F74"/><path d="M-96 12q96-46 192 0" fill="none" stroke="#E9DDBE" stroke-width="16"/><g fill="none" stroke="#3F6157" stroke-width="5"><circle cx="-46" cy="22" r="13"/><circle cx="0" cy="17" r="13"/><circle cx="46" cy="22" r="13"/></g></g>
  <g transform="translate(905 85)"><circle r="42" fill="#fff" stroke="#D9B981" stroke-width="4"/><path d="M0-33L10 0 0 33-10 0z" fill="#E3CFA6"/><path d="M0-33L10 0h-20z" fill="#C4653C"/></g>
  <text x="905" y="152" class="deco small">N</text>
  <text transform="translate(292 830) rotate(66)" class="deco river">Guadalquivir</text><text x="100" y="880" class="deco">TRIANA</text>`;

const house = ([x, y]: number[]): string => `<path d="M${x - 17} ${y}v-24h34v24z"/><path d="M${x - 21} ${y - 24}l21-15 21 15z" fill="#D88B5E" stroke="none"/><path d="M${x - 4} ${y}v-11h8v11z" fill="#B0764A" stroke="none"/>`;

/** Triana: el río a la derecha, del puente de San Telmo al de Triana. */
const RIVER = 'M900 1800C860 1500 800 1300 812 1080 826 860 850 740 770 560 690 390 640 300 600 120 570-20 520-200 500-400';
const TRIANA = `
  <path d="${RIVER}H1700V1800z" fill="#F6E7CB"/>
  <path d="${RIVER}" fill="none" stroke="#5FA9C6" stroke-width="128"/><path d="${RIVER}" fill="none" stroke="#86C5DB" stroke-width="112"/>
  <g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"><path d="M570 60q12-9 24 0t24 0M690 420q12-9 24 0t24 0M800 700q12-9 24 0t24 0M785 960q12-9 24 0t24 0M810 1290q12-9 24 0t24 0"/></g>
  <g fill="#fff" stroke="#E3CFA6" stroke-width="2">${[[90, 120], [140, 150], [85, 420], [130, 445], [70, 990], [120, 1020], [260, 1040], [310, 1015], [420, 1090], [95, 1200], [150, 1230], [300, 1230], [610, 640], [880, 330], [930, 350], [900, 640], [950, 620], [940, 1040], [905, 130], [850, 150]].map(house).join('')}</g>
  <g>${[[110, 560], [480, 1000], [380, 1160], [200, 1130], [560, 420], [930, 240], [940, 730], [905, 1000], [960, 1290], [60, 310], [820, 260]].map(([x, y], i) => (i % 3 === 1 ? palm(x, y, 0.85) : tree(x, y, 0.9, true))).join('')}</g>
  <g transform="translate(622 262)"><path d="M-120 6q120-52 240 0v20q-120-52-240 0z" fill="#5C7F74"/><path d="M-120 4q120-52 240 0" fill="none" stroke="#E9DDBE" stroke-width="17"/><g fill="none" stroke="#3F6157" stroke-width="5"><circle cx="-56" cy="18" r="14"/><circle cx="0" cy="9" r="17"/><circle cx="56" cy="18" r="14"/></g></g>
  <g transform="translate(812 1170)"><path d="M-130 4h270v18h-270z" fill="#B9AB8D"/><path d="M-130-8h270V6h-270z" fill="#F1E7D0"/><path d="M-62 22h22v26h-22zM40 22h22v26H40z" fill="#CFC2A4"/></g>
  <g transform="translate(925 900) scale(1.150)"><path d="M-26 0v-74h52V0z" fill="#F0D79C"/><path d="M8 0v-74h18V0z" fill="#DDBB72"/><g fill="#F0D79C">${rep(4, (i) => `<path d="M${-28 + i * 15}-72v-12h9v12z"/>`)}</g><path d="M-14-84v-26h28v26z" fill="#F0D79C"/><path d="M-9-110v-14H9v14z" fill="#F0D79C"/><path d="M-9-124q9-15 18 0z" fill="#E0A526"/><path d="M-13-32v-14a4 5 0 0 1 8 0v14zM5-32v-14a4 5 0 0 1 8 0v14z" fill="#8F6436"/></g>
  <g transform="translate(905 560) scale(.55)">${ART.giralda}</g>
  <g transform="translate(835 800) rotate(-6)"><path d="M-40 0h80l-12 19h-56z" fill="#C9573A"/><path d="M-29-14h52V0h-52z" fill="#fff"/><path d="M-23-10h8v6h-8zM-8-10h8v6h-8zM7-10h8v6H7z" fill="#3D7FA6"/></g>
  <g transform="translate(70 1310)"><circle r="34" fill="#fff" stroke="#D9B981" stroke-width="4"/><path d="M0-27L8 0 0 27-8 0z" fill="#E3CFA6"/><path d="M0-27L8 0H-8z" fill="#C4653C"/></g><text x="70" y="1262" class="deco small">N</text>
  <text x="905" y="930" class="deco tiny">Torre del Oro</text><text x="905" y="590" class="deco tiny">Giralda</text>
  <text transform="translate(735 545) rotate(63)" class="deco river">Guadalquivir</text><text x="215" y="1310" class="deco">TRIANA</text>`;

export const SCENES = { seville: SEVILLE, triana: TRIANA };
