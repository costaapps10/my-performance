'use strict';
// Utilidades y biblioteca de ejercicios
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const day = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d, 12); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate()+n); return iso(d); };
const monday = s => addDays(s, -((day(s).getDay()+6)%7));
const daysBetween = (a, b) => Math.round((day(b)-day(a))/864e5);
const fdate = (s, o = {day:'numeric', month:'short'}) => day(s).toLocaleDateString('es-ES', o);
const DAYS = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
const MUSCLES = ['Pecho','Espalda','Piernas','Hombros','Bíceps','Tríceps','Abdominales','Glúteos'];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const sum = a => a.reduce((x,y) => x+y, 0);
const hm = sec => { const m = Math.round((sec||0)/60); return m < 60 ? `${m} min` : `${Math.floor(m/60)} h ${pad(m%60)}`; };
const clock = sec => { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec/3600); return (h ? h+':' : '') + pad(Math.floor(sec%3600/60)) + ':' + pad(sec%60); };

// id, nombre, músculo, máquina, incremento kg, explicación
const LIBRARY = [
['press-maquina','Press de pecho en máquina','Pecho','Máquina de press',2.5,'Espalda apoyada y escápulas juntas. Empuja sin bloquear los codos y baja controlando.'],
['press-banca','Press de banca','Pecho','Barra y banco',2.5,'Pies firmes, baja la barra al pecho con los codos algo cerrados y empuja en vertical.'],
['press-inclinado','Press inclinado con mancuernas','Pecho','Mancuernas',2,'Banco a 30-45°. Baja hasta sentir estiramiento y junta arriba sin chocar.'],
['aperturas','Aperturas (contractora)','Pecho','Contractora',2.5,'Codos ligeramente flexionados, junta los brazos apretando el pecho.'],
['fondos','Fondos en paralelas','Tríceps','Paralelas',2.5,'Cuerpo estable, baja hasta unos 90° de codo. Anota solo el lastre.'],
['triceps-polea','Extensión de tríceps en polea','Tríceps','Polea alta',2.5,'Codos pegados al cuerpo; extiende por completo y vuelve despacio.'],
['frances','Press francés','Tríceps','Barra Z',2,'Brazos verticales, dobla solo los codos.'],
['jalon','Jalón al pecho','Espalda','Polea alta',2.5,'Lleva la barra a la parte alta del pecho bajando los codos.'],
['remo-maquina','Remo sentado','Espalda','Polea baja',2.5,'Tronco quieto, lleva el agarre al abdomen y junta las escápulas.'],
['remo-barra','Remo con barra','Espalda','Barra',2.5,'Cadera atrás y espalda neutra; tira hacia el ombligo.'],
['dominadas','Dominadas','Espalda','Barra fija',2.5,'Desde brazos extendidos hasta la barbilla por encima. Anota solo el lastre.'],
['peso-muerto','Peso muerto','Espalda','Barra',5,'Barra pegada al cuerpo, espalda neutra; empuja el suelo y extiende la cadera.'],
['curl-barra','Curl con barra','Bíceps','Barra Z',2,'Codos quietos, sin balanceo.'],
['curl-manc','Curl con mancuernas','Bíceps','Mancuernas',1,'Gira la muñeca al subir y baja en dos segundos.'],
['curl-martillo','Curl martillo','Bíceps','Mancuernas',1,'Agarre neutro, sin mover los codos.'],
['sentadilla','Sentadilla','Piernas','Barra y rack',5,'Pies al ancho de hombros, rodillas siguiendo las puntas, espalda neutra.'],
['prensa','Prensa de piernas','Piernas','Prensa',5,'Baja sin despegar la zona lumbar y no bloquees las rodillas arriba.'],
['ext-cuad','Extensión de cuádriceps','Piernas','Máquina de extensión',2.5,'Sube controlando y aguanta un instante arriba.'],
['curl-femoral','Curl femoral','Piernas','Máquina de femoral',2.5,'Cadera pegada al asiento; flexiona sin impulso.'],
['rdl','Peso muerto rumano','Piernas','Barra',2.5,'Rodillas algo flexionadas, lleva la cadera atrás hasta notar los isquios.'],
['gemelos','Elevación de gemelos','Piernas','Máquina de gemelos',5,'Recorrido completo, pausa arriba y abajo.'],
['hip-thrust','Hip thrust','Piernas','Barra y banco',5,'Sube la cadera apretando glúteos sin arquear la espalda.'],
['press-militar','Press militar','Hombros','Barra',2,'Glúteos y abdomen firmes; empuja por encima de la cabeza.'],
['press-hombro','Press de hombros en máquina','Hombros','Máquina de hombro',2.5,'Espalda apoyada; empuja sin encoger el cuello.'],
['elev-lat','Elevaciones laterales','Hombros','Mancuernas',1,'Sube hasta la altura del hombro con codos suaves.'],
['face-pull','Face pull','Hombros','Polea con cuerda',2.5,'Tira hacia la cara separando las manos.'],
['crunch-polea','Crunch en polea','Abdominales','Polea alta',2.5,'Enrolla el tronco; la cadera no se mueve.'],
['elev-piernas','Elevación de piernas','Abdominales','Barra fija',1,'Sube con control, sin balancearte.'],
['plancha','Plancha (segundos como repeticiones)','Abdominales','Suelo',0,'Cuerpo en línea, abdomen y glúteos activos. Anota los segundos.']
].map(([id,name,muscle,machine,step,desc]) => ({id,name,muscle,machine,step,desc}));

const item = (exId, sets=3, reps=12, rest=90) => ({exId, sets, reps, rest});
function examplePlan() {
  const routines = [
    {id:'pecho', name:'Pecho y tríceps', items:['press-maquina','press-inclinado','aperturas','triceps-polea','frances'].map(x=>item(x))},
    {id:'espalda', name:'Espalda y bíceps', items:['jalon','remo-maquina','remo-barra','curl-barra','curl-martillo'].map(x=>item(x))},
    {id:'piernas', name:'Piernas', items:['sentadilla','prensa','ext-cuad','curl-femoral','gemelos'].map(x=>item(x,3,12,120))},
    {id:'hombros', name:'Hombros y abdominales', items:['press-hombro','elev-lat','face-pull','crunch-polea','elev-piernas'].map(x=>item(x,3,12,60))}
  ];
  return {routines, week:['pecho','espalda','rest','piernas','hombros','optional','rest'], overrides:{}};
}
