"""Dall'italiano alle parole inglesi con cui cercare le icone (più termini separati da virgola)."""
_TEXT = """
ospedale=hospital|ambulatorio=hospital,stethoscope|medico=stethoscope,health worker|dottore=stethoscope,health worker
dottoressa=stethoscope,health worker|infermiera=health worker,nurse|infermiere=health worker,nurse|visita=stethoscope,clipboard
dentista=tooth,dentist|dente=tooth|farmacia=pharmacy,pill|farmaco=pill|medicina=pill,medicine|pillola=pill|vaccino=syringe
siringa=syringe|sangue=blood|analisi=test tube,microscope|cuore=heart|salute=health,heart|terapia=pill,medical|occhiali=glasses
occhio=eye|oculista=eye,glasses|psicologo=brain|cervello=brain|gravidanza=pregnant|fisioterapia=massage|massaggio=massage
lavoro=briefcase,work|ufficio=office,briefcase|riunione=meeting,calendar|computer=laptop,computer|telefono=phone|chiamata=phone
reperibilita=phone,alarm|turno=clock,calendar|notte=moon,night|giorno=sun|mattina=sunrise,sun|sera=sunset,moon|pomeriggio=sun
ferie=beach,island|vacanza=beach,island,luggage|riposo=bed,couch|dormire=bed,sleeping|letto=bed|divano=couch|festivo=party
straordinario=clock,money|scuola=school|studio=books,book|studiare=books,book|universita=graduation,university|esame=memo,graduation
corso=graduation,teacher|lezione=teacher,school|insegnante=teacher|libro=book|leggere=book|biblioteca=library,books|scrivere=pencil
casa=house,home|pulizie=broom,cleaning|pulire=broom,cleaning|lavatrice=washing machine|bucato=washing machine|stirare=iron
cucina=cooking,kitchen|cucinare=cooking|giardino=garden,plant|pianta=plant|fiore=flower|albero=tree|riparazione=wrench,tools
attrezzo=tools,hammer|martello=hammer|bolletta=receipt,invoice|soldi=money|denaro=money|banca=bank|euro=euro|spesa=shopping cart
shopping=shopping|negozio=store,shop|mercato=store,shopping|supermercato=shopping cart|regalo=gift|vestito=dress,clothes
scarpa=shoe|parrucchiere=scissors,haircut|capelli=haircut,scissors|estetista=nail,lipstick|unghie=nail|trucco=lipstick
palestra=dumbbell,lifting weights,biceps,running|allenamento=dumbbell,running|sport=running,trophy,soccer|corsa=running|correre=running
camminare=walking|camminata=walking|passeggiata=walking,hiking|bicicletta=bicycle|bici=bicycle|nuoto=swimming|piscina=swimming
yoga=yoga,lotus|pilates=yoga|calcio=soccer|tennis=tennis|padel=tennis|pallavolo=volleyball|basket=basketball|danza=dancing
ballo=dancing|montagna=mountain|escursione=hiking,mountain|sci=ski|neve=snow|mare=beach,wave|spiaggia=beach|sole=sun
pioggia=rain|viaggio=airplane,luggage|aereo=airplane|valigia=luggage|treno=train|autobus=bus|macchina=car|auto=car|moto=motorcycle
meccanico=wrench,car|benzina=fuel|nave=ship|albergo=hotel|hotel=hotel|campeggio=camping,tent|mappa=map
ristorante=restaurant,fork knife|cena=fork knife,restaurant|pranzo=fork knife,food|colazione=croissant,coffee|pizza=pizza
caffe=coffee|bar=coffee,cocktail|aperitivo=cocktail,wine|birra=beer|vino=wine|torta=cake|dolce=cake|gelato=ice cream|pane=bread
frutta=apple,fruit|mela=apple|verdura=vegetable,carrot|insalata=salad|carne=meat|pesce=fish|pasta=spaghetti|acqua=water,droplet
festa=party,balloon|compleanno=birthday,cake|natale=christmas|matrimonio=wedding,ring|amore=heart|famiglia=family
bambino=child,baby|bambina=girl,child|neonato=baby|mamma=woman,mother|papa=man,father|nonna=old woman|nonno=old man
amico=people,friends|amica=people,friends|coppia=couple,heart|persona=person|cane=dog|gatto=cat|animale=paw,dog
veterinario=paw,stethoscope|cavallo=horse|uccello=bird|musica=music|concerto=microphone,music|canto=microphone|chitarra=guitar
pianoforte=piano|cinema=cinema,film|film=film,clapper|televisione=television|serie=television|teatro=theater,performing arts
gioco=game|videogioco=video game|foto=camera|arte=palette,art|disegno=palette,pencil|pittura=palette|museo=museum,classical building
chiesa=church|messa=church|comune=classical building|documento=document,page|avvocato=scale,balance|posta=mail,envelope
email=mail|lettera=envelope|pacco=package|sveglia=alarm clock|orologio=clock|calendario=calendar|importante=star,exclamation
urgente=alarm,exclamation|stella=star|fuoco=fire|idea=light bulb|luce=light bulb|chiave=key|sicurezza=shield,lock|polizia=police
pompiere=fire engine,firefighter|ambulanza=ambulance|operaio=construction worker|cantiere=construction|fabbrica=factory
magazzino=package,warehouse|cameriere=restaurant,tray|cuoco=cook,chef|autista=car,truck|camion=truck|consegna=truck,package
volontariato=handshake,heart|incontro=handshake,people|colloquio=handshake,briefcase|obiettivo=target|progetto=rocket,clipboard
"""
WORDS = dict(pair.split("=") for line in _TEXT.strip().splitlines() for pair in line.split("|"))
