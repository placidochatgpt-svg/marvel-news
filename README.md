# Marvel News — sito pubblico
Questo repository contiene esclusivamente il sito e il feed destinato ai lettori. Non caricare archivi redazionali, chiavi o credenziali.

Usare branch `main`, GitHub Settings → Pages → Source: GitHub Actions. Il workflow Publish Marvel News valida `site/feed.json` e pubblica il contenuto della cartella `site`. Al primo avvio, usare Actions → Publish Marvel News → Run workflow se necessario. La pagina si aggiorna ogni 60 secondi quando aperta; non è il servizio che raccoglie le notizie.

Il feed iniziale è intenzionalmente vuoto. Il validatore controlla lo schema, non la veridicità delle notizie. Aggiornare solo con uno snapshot completo approvato. La v0.8 accetta anche immagini autorizzate in site/media/, con nomi SHA-256 e credito obbligatorio. Il validatore rifiuta file non referenziati, file mancanti o hash non corrispondenti. Il sito pubblico non contiene la redazione.

## v0.9
Il workflow pubblica `_site`, generato da `build_site.py` a partire da `site` validato. Non committare `_site`. L'archivio e le pagine statiche senza spoiler e le sitemap si generano automaticamente al deploy; il workflow giornaliero aggiorna la sitemap news. Inviare le sitemap a Search Console solo dopo il collaudo del sito online. Nessuna garanzia di indicizzazione. Per il sito esistente mantenere intatti feed e media.

## v1.0
Guida Jameson con tour di 10 tappe e FAQ locali nella home. Nessuna richiesta a servizi AI. Per un aggiornamento sostituire solo i file del template autorizzati, mantenendo feed e media.

## v1.1
Tipologie: Ufficiale (solo fonti ufficiali), Notizia, Rumor, Leak, Indiscrezione, Trailer, Smentita, Aggiornamento; Rumor, Leak e Indiscrezione sono segnalate come non confermate. Il campo "date" riporta l'orario di pubblicazione della fonte originale e il feed è ordinato dal più recente. Il validatore blocca riferimenti interni tramite impronte SHA-256, senza testo in chiaro.
