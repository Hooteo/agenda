# Agenda

Agenda e diario personale da usare soprattutto su iPad: si installa sul proprio server con Docker e si entra con Google.

- **Calendario** mensile e settimanale: si tocca una casella e si scrive. `15:30 dentista` diventa un impegno con orario. Cose da fare da spuntare, ripetizioni (anche dal lunedì al venerdì, nei giorni scelti, oppure ogni 2, 3 o 6 mesi per le bollette), note, colori, spostamento col dito, ricerca.
- **Etichette personali** per impegni ed eventi: nome, colore e icona a scelta, cercata in italiano.
- **Calendario condiviso** tra tutte le persone invitate, accanto a quello personale.
- **Giorno**: colonna degli orari, eventi con inizio e fine come lavoro, palestra o corsi, anche ripetuti (si aggiungono anche dal calendario), frase del giorno, umore, menù, sport o riposo, acqua, note.
- **Mese**: spese, obiettivi, cose preferite, grafico dell'umore, scheda di allenamento e dieta (PDF o foto), oroscopo da scrivere o incollare.
- **Spese** con categorie (anche personali), budget e spese fisse mensili.
- **Film, serie e libri** con ricerca del titolo (Wikidata e Open Library, senza chiavi) e voto fino a 5 stelle, anche mezze.
- **Locali e ristoranti**, **feste e viaggi**, **vision board**, **obiettivi dell'anno**.
- **Aspetto da diario**: pagine che si girano, un gattino che dorme e un cagnolino che, toccando il gattino, viene a svegliarlo; si spengono dalle impostazioni.
- 366 frasi motivazionali, una al giorno: classici di pubblico dominio, proverbi e frasi originali.
- Pagina pubblica con termini e privacy su `/termini` (`app/static/terms.html`): leggila e adattala prima di aprire l'app ad altre persone.
- Esportazione in CSV e JSON, backup giornaliero, tema chiaro e scuro.

## Provarla sul proprio PC

Serve [Docker](https://docs.docker.com/get-docker/). Copia `.env.example` in `.env` e imposta:

```ini
BASE_URL=http://localhost:8000
ADMIN_EMAILS=nome@gmail.com
DEV_LOGIN=1
```

Poi avvia e apri <http://localhost:8000>. Con `DEV_LOGIN=1` si entra scrivendo solo l'email, senza Google: va bene unicamente per le prove.

```sh
docker compose up -d --build
```

## Metterla online

### 1. Dominio e HTTPS

Google accetta solo indirizzi `https://` con un dominio (oppure `localhost`), quindi l'indirizzo IP di casa non basta. Due possibilità:

- **Hai già un reverse proxy** (Nginx Proxy Manager, Traefik, Caddy…): puntalo a `127.0.0.1:8000`. Se gira in un container o su un'altra macchina imposta anche `BIND=0.0.0.0` nel file `.env`.
- **Non ce l'hai**: fai puntare il dominio al server, apri le porte 80 e 443, compila `DOMAIN` e usa il Caddy incluso, che ottiene da solo il certificato.

### 2. Credenziali Google

1. Apri la [Google Cloud Console](https://console.cloud.google.com/) e crea un progetto.
2. Configura la schermata di consenso OAuth: tipo **Esterno**, nome dell'app e la tua email. Bastano i permessi `openid`, `email` e `profile`.
3. In **Credenziali** crea un **ID client OAuth** di tipo **Applicazione web**.
4. In **URI di reindirizzamento autorizzati** inserisci `https://IL-TUO-DOMINIO/auth/callback`.
5. Copia ID client e segreto nel file `.env`.
6. Finché l'app Google è in modalità di test possono entrare solo gli utenti di test che elenchi lì. Per evitarlo, pubblicala dalla stessa schermata.

### 3. Avvio

Nel file `.env` imposta `BASE_URL`, `ADMIN_EMAILS` e `DEV_LOGIN=0`, poi:

```sh
docker compose up -d --build                  # con il tuo proxy
docker compose --profile https up -d --build  # con il Caddy incluso
```

Entra con l'indirizzo indicato in `ADMIN_EMAILS` e invita gli altri da **Impostazioni › Persone**. Chi non è invitato non può entrare.

### Con Portainer

Al posto del passaggio 3, su un ambiente Docker standalone (non Swarm):

1. Se il repository è privato, crea su GitHub un token *fine-grained* limitato a questo repository, con il solo permesso **Contents: Read-only**.
2. In Portainer: **Stacks › Add stack › Repository**. Inserisci l'indirizzo del repository, `refs/heads/main` come riferimento e `docker-compose.portainer.yml` come percorso del compose. Per un repository privato attiva l'autenticazione con utente GitHub e token.
3. In **Environment variables** aggiungi `BASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `ADMIN_EMAILS`. Facoltativa: `PORT`, se la 8000 è già occupata.
4. Avvia con **Deploy the stack** e punta il reverse proxy a `http://IP-DEL-SERVER:8000`. Non aprire quella porta verso Internet.

### 4. Sull'iPad

Apri l'indirizzo in Safari, tocca **Condividi › Aggiungi alla schermata Home**. Con Apple Pencil si può scrivere a mano nei campi di testo: l'iPad converte la scrittura (**Impostazioni › Apple Pencil**).

## Backup

Il database viene copiato all'avvio e ogni 24 ore in `/data/backups`. Le foto e i PDF stanno in `/data/files` e non fanno parte di quella copia. Per salvare tutto fuori dal server:

```sh
docker compose exec agenda python -m app.backup
docker compose cp agenda:/data ./copia-agenda
```

Per ripristinare un backup (sostituisci il nome del file):

```sh
docker compose stop agenda
docker compose run --rm agenda sh -c "rm -f /data/agenda.db-wal /data/agenda.db-shm && cp /data/backups/agenda-AAAAMMGG-HHMMSS.db /data/agenda.db"
docker compose start agenda
```

## Privacy

Ogni persona vede solo i propri dati, più il calendario condiviso. L'amministratore gestisce gli inviti e dall'app non vede i dati altrui, ma chi ha accesso al server può leggere il database, che non è cifrato. Il servizio non contatta siti esterni, a parte Google per l'accesso e [Iconify](https://iconify.design) quando si cerca un'icona per un'etichetta: riceve dal server solo la parola cercata.

Le icone vengono da Fluent Emoji e Tabler (MIT), Flat Color Icons (MIT) e Material Design Icons (Apache 2.0).

## Sviluppo

Python 3.13, FastAPI e SQLite; interfaccia in JavaScript senza passaggi di compilazione.

```sh
pip install -r requirements-dev.txt
python -m pytest
```

A ogni push GitHub Actions esegue i test e prova l'immagine Docker. Con un tag `v*` (per esempio `v1.0.0`) la pubblica su `ghcr.io`.
