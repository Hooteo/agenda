// Una frase al giorno, a rotazione. Ognuno può riscriverla nella propria pagina.
const PHRASES = [
  "Un passo piccolo oggi vale più di un passo grande rimandato.", "Non serve fare tutto: serve fare la prossima cosa.",
  "La costanza arriva dove l'entusiasmo si ferma.", "Trattati con la stessa gentilezza che riservi agli altri.",
  "Ogni giorno è una pagina nuova: scrivila a modo tuo.", "Anche riposare fa parte del cammino.",
  "Quello che curi, cresce.", "Hai già superato giorni che sembravano impossibili.",
  "Fatto con calma è sempre fatto.", "Oggi scegli una cosa importante e proteggila.",
  "La fiducia si costruisce mantenendo le piccole promesse fatte a te.", "Non devi essere pronta o pronto: basta iniziare.",
  "Le buone abitudini sono regali al te di domani.", "Dire un no può essere un sì a ciò che conta.",
  "Rallentare non è fermarsi.", "Cerca un motivo per sorridere: spesso è già lì.",
  "Il progresso ama la pazienza.", "Ogni sforzo lascia una traccia, anche quando non la vedi.",
  "Respira: non tutto è urgente.", "Sii curioso di quello che oggi può insegnarti.",
  "Le giornate storte raddrizzano la prospettiva.", "Metti energia dove hai scelta, e lascia andare il resto.",
  "Un obiettivo scritto è già un po' più vicino.", "La tua strada non deve somigliare a quella di nessuno.",
  "Festeggia anche i traguardi minuscoli.", "Chiedere aiuto è una forma di coraggio.",
  "Quello che ieri era difficile oggi è esperienza.", "Fai spazio a ciò che ti fa stare bene.",
  "Non contare le cadute, conta le ripartenze.", "La bellezza sta anche nelle cose ordinarie.",
  "Oggi basta il tuo meglio di oggi.",
];
export const phraseFor = (day) => PHRASES[Math.floor(Date.parse(day) / 864e5) % PHRASES.length];
