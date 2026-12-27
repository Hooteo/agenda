// Una frase al giorno, a rotazione. Ognuno può riscriverla nella propria pagina.
// Tre fonti senza vincoli: classici di pubblico dominio (tradotti qui), proverbi popolari e frasi scritte per l'agenda.
const CLASSICS = `
Non è perché le cose sono difficili che non osiamo: è perché non osiamo che sono difficili. — Seneca
Nessun vento è favorevole a chi non sa a quale porto vuole andare. — Seneca
Mentre rimandiamo, la vita passa. — Seneca
Non abbiamo poco tempo: ne perdiamo molto. — Seneca
Considera ogni giorno come una vita intera. — Seneca
La vita, se sai usarla, è lunga. — Seneca
È l'animo che devi cambiare, non il cielo sotto cui vivi. — Seneca
Cogli l'attimo. — Orazio
Chi ha cominciato è già a metà dell'opera: osa, comincia. — Orazio
C'è una misura in tutte le cose. — Orazio
Nei momenti difficili ricordati di conservare l'animo sereno. — Orazio
Non disperare di nulla. — Orazio
Se oggi va male, non sarà sempre così. — Orazio
L'amore vince ogni cosa. — Virgilio
La fortuna aiuta chi osa. — Virgilio
Possono, perché credono di potere. — Virgilio
Forse un giorno sarà bello ricordare anche questo. — Virgilio
La goccia scava la pietra. — Ovidio
Sii paziente e forte: un giorno questa fatica ti sarà utile. — Ovidio
Fatti non foste a viver come bruti, ma per seguir virtute e canoscenza. — Dante
Se tu segui tua stella, non puoi fallire a glorioso porto. — Dante
E quindi uscimmo a riveder le stelle. — Dante
L'amor che move il sole e l'altre stelle. — Dante
Perder tempo a chi più sa più spiace. — Dante
Sta come torre ferma, che non crolla già mai la cima per soffiar di venti. — Dante
Chi vuol esser lieto, sia: di doman non c'è certezza. — Lorenzo de' Medici
Scava dentro di te: lì è la fonte del bene, e sgorga sempre se continui a scavare. — Marco Aurelio
Ciò che ostacola il cammino diventa cammino. — Marco Aurelio
L'anima prende il colore dei suoi pensieri. — Marco Aurelio
Non vivere come se avessi davanti diecimila anni. — Marco Aurelio
La miglior risposta a chi ti fa un torto è non diventare come lui. — Marco Aurelio
Non sono le cose a turbarci, ma i giudizi che ne diamo. — Epitteto
Nessuna cosa grande nasce all'improvviso, nemmeno un grappolo d'uva. — Epitteto
Un viaggio di mille miglia comincia con un passo. — Laozi
Chi vince gli altri è forte, chi vince sé stesso è potente. — Laozi
Sbagliare e non correggersi: questo è il vero errore. — Confucio
Una giornata bene spesa dà lieto dormire. — Leonardo da Vinci
Il giorno di oggi è allievo di quello di ieri. — Publilio Siro
Vince due volte chi sa vincere sé stesso nella vittoria. — Publilio Siro
La pazienza nasconde grandi ricchezze. — Publilio Siro
Chi aiuta in fretta aiuta due volte. — Publilio Siro
Chi è paziente e forte si rende felice da sé. — Publilio Siro
Non si entra due volte nello stesso fiume. — Eraclito`;

const PROVERBS = `
A goccia a goccia si scava la pietra.
Al bisogno si conosce l'amico.
Al cuore non si comanda.
Anche il sole ha le sue macchie.
Arcobaleno porta il sereno.
Bisogna far buon viso a cattivo gioco.
Bisogna fare di necessità virtù.
Bisogna fare il pane con la farina che si ha.
Chi ben comincia è a metà dell'opera.
Chi bene semina, bene raccoglie.
Chi domanda non erra.
Chi ha tempo non aspetti tempo.
Chi la dura la vince.
Chi non comincia non finisce.
Chi non semina non raccoglie.
Chi si contenta gode.
Chi trova un amico trova un tesoro.
Chi va piano va sano e va lontano.
Chi vuol dell'acqua chiara vada alla fonte.
Chi vuole essere amato, divenga amabile.
Ciascuno è artefice della sua fortuna.
Col tempo e con la paglia maturano le nespole.
Con la pazienza la foglia di gelso diventa seta.
Cuor contento, gran talento.
Cuor contento il ciel l'aiuta.
Domandando si va a Roma.
Dopo la tempesta, il sole.
Dopo le fosche nuvole il sol splende più fulgido.
Finché c'è vita c'è speranza.
Il buon giorno si vede dal mattino.
Il mattino ha l'oro in bocca.
Il peggior passo è quello dell'uscio.
Il tempo scopre tutto, perché è galantuomo.
Il termine della notte è l'inizio del giorno.
Impara l'arte e mettila da parte.
L'allegria è il balsamo della vita.
L'allegria scaccia ogni male.
La fortuna aiuta gli audaci.
La notte porta consiglio.
La pazienza è la virtù dei forti.
La ruota della fortuna gira.
La speranza è sempre verde.
La speranza è il sogno di chi è desto.
La speranza infonde coraggio.
Niente è più bello di una faccia allegra.
Non bisogna fasciarsi il capo prima di romperselo.
Non c'è male senza bene.
Non è tutto oro quel che luccica.
Non fare il passo più lungo della gamba.
Non rimandare a domani quello che puoi fare oggi.
Non si finisce mai di imparare.
Non si legge mai libro senza imparare qualcosa.
Ogni fatica merita ricompensa.
Patti chiari, amicizia lunga.
Per essere amabili, bisogna amare.
Per imparare qualche cosa, non è mai troppo tardi.
Quando si è in ballo bisogna ballare.
Quello che non avviene oggi, può avvenire domani.
Ride bene chi ride ultimo.
Roma non fu fatta in un giorno.
Sbagliando s'impara.
Tentar non nuoce.
Tutto è bene quel che finisce bene.
Un'oncia di allegria vale più di una libbra di tristezza.
Un buon principio va sempre a buon fine.
Volere è potere.`;

const OURS = `
Un passo piccolo oggi vale più di un passo grande rimandato.
Non serve fare tutto: serve fare la prossima cosa.
La costanza arriva dove l'entusiasmo si ferma.
Trattati con la stessa gentilezza che riservi agli altri.
Ogni giorno è una pagina nuova: scrivila a modo tuo.
Anche riposare fa parte del cammino.
Quello che curi, cresce.
Hai già superato giorni che sembravano impossibili.
Fatto con calma è sempre fatto.
Oggi scegli una cosa importante e proteggila.
La fiducia si costruisce mantenendo le piccole promesse fatte a te.
Non serve sentirsi pronti: basta iniziare.
Le buone abitudini sono regali al te di domani.
Dire un no può essere un sì a ciò che conta.
Rallentare non è fermarsi.
Cerca un motivo per sorridere: spesso è già lì.
Il progresso ama la pazienza.
Ogni sforzo lascia una traccia, anche quando non la vedi.
Respira: non tutto è urgente.
Resta in ascolto: oggi può insegnarti qualcosa.
Le giornate storte raddrizzano la prospettiva.
Metti energia dove hai scelta, e lascia andare il resto.
Un obiettivo scritto è già un po' più vicino.
La tua strada non deve somigliare a quella di nessuno.
Festeggia anche i traguardi minuscoli.
Chiedere aiuto è una forma di coraggio.
Quello che ieri era difficile oggi è esperienza.
Fai spazio a ciò che ti fa stare bene.
Non contare le cadute, conta le ripartenze.
La bellezza sta anche nelle cose ordinarie.
Oggi basta il tuo meglio di oggi.
Una cosa fatta bene vale più di dieci cominciate.
Non devi correre: devi solo non smettere.
Ogni inizio merita un po' di disordine.
Quello che ripeti ogni giorno ti costruisce.
Il momento perfetto è quasi sempre adesso.
Lascia che la curiosità arrivi prima della paura.
Il confronto più utile è con la persona che eri ieri.
Se il passo è troppo grande, dividilo in due.
Un giorno lento è comunque un giorno avanti.
Le radici crescono in silenzio.
Prenditi sul serio, ma non troppo.
Ciò che oggi pesa, domani ti avrà reso più forte.
Metti in agenda anche la felicità.
Il primo tentativo serve a imparare il secondo.
Chi si prende cura di sé ha più da dare agli altri.
Non tutte le tempeste arrivano per distruggere: alcune puliscono il cielo.
Scegli il progresso, non la perfezione.
Un grazie detto oggi scalda più giorni.
Ogni sì che dici con convinzione apre una porta.
Hai il diritto di cambiare idea e anche direzione.
La calma è una forza, non un'attesa.
Quando non sai cosa fare, fai una cosa gentile.
Anche il mare è fatto di gocce.
Non aspettare il lunedì: anche oggi è un buon giorno.
Il tempo che dedichi a imparare non è mai perso.
Ci sono vittorie che nessuno vede: valgono lo stesso.
Tieni vicino chi ti alleggerisce le giornate.
Finire è una soddisfazione che ti spetta.
La stanchezza chiede riposo, non rinuncia.
Un'idea piccola curata bene diventa grande.
Semplifica: quello che resta è l'essenziale.
Le cose belle hanno bisogno del loro tempo.
Oggi puoi essere il motivo del sorriso di qualcuno.
Non sei in ritardo: hai il tuo ritmo.
Ogni ostacolo aggirato è una strada in più che conosci.
Guarda quanta strada hai già fatto.
Il futuro si prepara a piccole dosi.
Se cadi, prendi appunti e rialzati.
Fai pace con quello che non puoi controllare.
Nessun fiore sboccia tutto l'anno: vale anche per te.
La gentilezza non occupa posto e riempie tutto.
Ciò che ti emoziona ti indica la direzione.
Una pausa al momento giusto è già un passo avanti.
Difendi il tempo per le persone che ami.
Prova ancora, ma in un altro modo.
Le parole che dici a te contano: sceglile bene.
La luce entra anche dalle finestre piccole.
Oggi è un buon giorno per cominciare qualcosa.
Ogni pagina bianca è una possibilità.
Il corpo ti porta ovunque: ringrazialo muovendolo.
L'ordine fuori aiuta la calma dentro.
Non perdere di vista il perché.
Sbagliare vuol dire che ci stai provando.
Più ti alleni alla gratitudine, più motivi trovi.
Stai costruendo qualcosa, anche nei giorni in cui non sembra.
Il silenzio a volte è la risposta più chiara.
Porta con te solo i pensieri che ti servono.
Le cose fatte con il cuore si riconoscono.
La tua presenza vale più della tua perfezione.
Ogni mattina hai una nuova prima occasione.
Accetta i complimenti: te li sei meritati.
La fatica di oggi è la facilità di domani.
Un limite di ieri può essere il punto di partenza di oggi.
Ci vuole forza anche per essere dolci.
Fai una cosa alla volta, e falla con attenzione.
La felicità ha bisogno di spazio: libera un cassetto.
Quando il giorno è pieno, scegli cosa può aspettare.
Il mondo ha bisogno anche del tuo modo di fare le cose.
Non spegnere la tua voce per abbassare il rumore degli altri.
A volte la cosa più produttiva è dormire bene.
Ogni persona che incontri sa qualcosa che tu non sai.
L'entusiasmo è contagioso: diffondilo.
Vai avanti, anche a passi da formica.
Le decisioni piccole cambiano le giornate, le giornate cambiano la vita.
Un errore ammesso è già mezzo risolto.
Se oggi piove, domani l'aria sarà più pulita.
Non rimpicciolirti per entrare dove non c'è posto per te.
Il meglio può ancora arrivare: lascia aperta la porta.
Vai a testa alta per quello che hai affrontato e che nessuno sa.
Ascoltare è un regalo che non costa nulla.
Allenati a notare quello che va bene.
Il traguardo è bello, ma è il viaggio che ti cambia.
Una risata al giorno è un ottimo programma.
Quello che lasci andare fa posto a quello che arriva.
Ogni abilità è stata un tempo un pasticcio.
Un minuto di coraggio può cambiare un anno.
La serenità si coltiva come un orto: un po' ogni giorno.
Anche le montagne si salgono un metro alla volta.
Mantieni la promessa più importante: quella con te.
Se ti sembra tanto, guarda solo il prossimo passo.
Le stelle ci sono anche quando è nuvolo.
Meglio imperfetto e fatto che perfetto e immaginato.
Sorridi allo specchio: comincia tutto da lì.
Il rispetto per te si vede da come usi il tuo tempo.
Una buona domanda vale più di una risposta veloce.
Oggi togli una cosa inutile dalla lista.
La vita succede anche tra un impegno e l'altro.
Ogni stagione ha la sua bellezza, anche le tue.
Dai alle cose il nome giusto e faranno meno paura.
Il talento apre la porta, l'impegno la tiene aperta.
Riparti ogni volta che serve: non c'è un limite.
Non avere fretta di arrivare dove non hai ancora scelto di andare.
Un ricordo bello è una piccola scorta di sole.
Il primo passo non ti porta dove vuoi, ma ti toglie da dove sei.
Chi ti vuole bene fa il tifo anche in silenzio.
Regalati dieci minuti senza schermo.
Le idee migliori arrivano spesso camminando.
Hai più risorse di quante ne ricordi nei giorni difficili.
Tieni il conto delle cose riuscite.
Il cambiamento comincia quando smetti di rimandarlo.
Coltiva amicizie che non hanno bisogno di spiegazioni.
Ogni sera puoi chiudere la giornata e perdonarla.
Punta in alto e cammina con i piedi per terra.
La creatività comincia dal permesso di sbagliare.
Scegli parole che costruiscono.
Quello che impari non te lo toglie nessuno.
Il tuo valore non dipende da una giornata storta.
Cerca il lato semplice delle cose complicate.
Un piano modesto seguito batte un piano perfetto dimenticato.
Oggi fai qualcosa di cui domani ti ringrazierai.
Le paure viste da vicino si rimpiccioliscono.
Ci sono giorni per correre e giorni per guardare il panorama.
La strada si vede meglio mentre la percorri.
Ogni volta che ricominci, sai qualcosa in più.
Metti amore nei dettagli.
Non aspettare l'ispirazione: falle trovare la porta aperta.
Una casa felice è fatta di piccoli gesti.
Dove c'è cura, c'è futuro.
Goditi il caffè finché è caldo e il momento finché c'è.
La fiducia cresce ogni volta che ci provi.
Oggi prova a fare una cosa per la prima volta.
Anche un gatto sa che dopo un buon riposo ci si stiracchia e si riparte.
Sii la persona che avresti voluto accanto.
Un problema scritto è già un po' più piccolo.
Fatti sorprendere da qualcosa di normale.
Il domani si costruisce con i ritagli di oggi.
Lascia un posto vuoto in agenda per l'imprevisto bello.
La perseveranza trasforma il difficile in familiare.
Proteggi la tua energia come proteggi il tuo telefono: ricaricala.
Vale la pena anche solo averci provato.
Ogni abbraccio accorcia una distanza.
Le grandi svolte spesso sembrano giornate qualunque.
Dai il meglio, poi dormi in pace.
Quello che fai con costanza parla per te.
Ricorda da dove hai cominciato e sorridi.
La semplicità è un lusso alla portata di tutti.
Non serve brillare sempre: basta non spegnersi.
Scrivi, cancella, riscrivi: anche la vita ammette le bozze.
Un piccolo ordine oggi è una grande calma domani.
Cammina accanto a chi ti fa crescere.
Se la meta è lontana, rendi bella la strada.
Ogni goccia di impegno riempie il bicchiere.
Quando qualcosa finisce, tieni quello che ti ha insegnato.
La pazienza non è aspettare: è continuare con fiducia.
Oggi concediti di fare meno, ma meglio.
La tua storia ha ancora molte pagine bianche.
C'è sempre un motivo piccolo per essere grati.
Le persone felici non hanno tutto: si accorgono di quello che hanno.
Impara a salutare i tuoi progressi, uno per uno.
Una scelta coraggiosa spesso all'inizio sembra solo scomoda.
Pensa in grande e comincia in piccolo.
Il buonumore è una forma di resistenza.
Ogni tanto alza gli occhi: c'è il cielo.
Fidati: anche i semi al buio stanno lavorando.
Quello che per te è naturale, per altri è un talento.
Oggi vai bene così come sei.
Un gesto gentile torna sempre da qualche parte.
Chi sa aspettare vede sbocciare.
Il segreto è tornare, ogni giorno, un'altra volta.
Quando hai finito, fermati a godertelo.
La strada giusta a volte comincia con un "e se provassi?".
Anche oggi puoi aggiungere una riga di cui essere felice.
Se non trovi il sole, accendi una luce.
Ogni alba è un invito.
Custodisci l'entusiasmo dei tuoi primi giorni.
Il tuo impegno è già una vittoria.
Apri le finestre: anche i pensieri hanno bisogno d'aria.
Una giornata no non cancella le cento giornate sì.
Chiediti cosa ti renderebbe felice stasera, e comincia da lì.
Il disordine di oggi può essere il cantiere di domani.
Fai la strada lunga, se è quella che ti piace.
Ogni lista ha bisogno anche di una cosa divertente.
Le tue domande ti portano più lontano delle tue certezze.
Chi sa ridere di sé viaggia più leggero.
Metti via il telefono e guarda chi hai davanti.
Un buon pranzo risolve più cose di quanto si creda.
Spegni la fretta, accendi la musica.
Ogni piccolo sì a te è un mattone di fiducia.
Quando ti senti in mezzo al guado, ricordati che metà è già passata.
La tenacia è entusiasmo che ha imparato ad aspettare.
Anche le foglie cadono per far posto a quelle nuove.
Fai domande, prova strade, tieni quello che funziona.
Il lunedì è solo un altro foglio bianco.
Non portare in salita le pietre di ieri.
Un pensiero buono al mattino colora il pomeriggio.
Se una porta non si apre, controlla se è la tua.
Le mani occupate calmano la testa.
Chi festeggia i piccoli passi non si stanca del cammino.
Il tuo ritmo è quello giusto se ti permette di continuare.
Un cane felice non rimanda le feste: fai come lui.
Riordina una cosa sola: spesso il resto segue.
La fortuna trova più facilmente chi si è messo in moto.
Dopo ogni curva la strada mostra qualcosa di nuovo.
Tratta gli imprevisti come ospiti: ascoltali, poi accompagnali alla porta.
Ogni gesto ripetuto con cura diventa mestiere.
Bevi un bicchiere d'acqua e riparti da qui.
Hai il permesso di essere felice anche se non è tutto a posto.
Le cose che contano raramente fanno rumore.
Scrivi tre cose belle di oggi: ne troverai una quarta.
Il coraggio cresce usandolo.
Anche il sentiero più bello ha qualche sasso.
Se non puoi fare molto, fai poco con amore.
Una telefonata a chi ami vale più di dieci promemoria.
Lascia che oggi sia semplice.
La mente si riposa quando le mani creano.
Ogni volta che scegli con calma, scegli meglio.
Il sole non chiede permesso per tornare: fallo anche tu.
Non tutto va risolto oggi: qualcosa va solo attraversato.
La meraviglia è gratis: basta fermarsi un momento.
Dove metti attenzione, nasce qualcosa.
Una parola gentile può raddrizzare un'intera giornata.
Le nuvole passano, il cielo resta.
Rimetti in ordine le priorità, non solo la scrivania.
Quello che oggi è un germoglio domani farà ombra.
Impegnati come se dipendesse da te e riposa come se bastasse così.
Un respiro profondo e poi avanti.`;

const lines = (text) => text.trim().split("\n");
export const PHRASES = [...lines(CLASSICS), ...lines(PROVERBS), ...lines(OURS)];
// A salti di 149, così classici, proverbi e frasi nuove si alternano e tornano solo dopo averle viste tutte.
export const phraseFor = (day) => PHRASES[(Math.floor(Date.parse(day) / 864e5) * 149) % PHRASES.length];
