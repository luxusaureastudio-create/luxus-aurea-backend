const fs = require('fs');
const path = require('path');

// --- CONFIGURAZIONE ---
// Il tuo substances.json esistente (quello che usa già migrate-ifra.js)
const EXISTING_PATH = path.join(__dirname, 'frontend', 'substances.json');
// Il nuovo file con i dati IFRA estratti dal PDF ufficiale (mettilo nella root del backend)
const NEW_DATA_PATH = path.join(__dirname, 'ifra_import_ready.json');
// Dove scrivere il risultato: NON sovrascrive substances.json, crea un file nuovo da controllare prima
const OUTPUT_PATH = path.join(__dirname, 'frontend', 'substances.updated.json');

function normalizeCas(cas) {
    return (cas || '').trim();
}

function main() {
    console.log('--- 🔄 Merge dati IFRA ufficiali dentro substances.json ---\n');

    const existingRaw = fs.readFileSync(EXISTING_PATH, 'utf-8');
    const existing = JSON.parse(existingRaw); // { cas: { nome, cat12, ...altri campi } }

    const newDataRaw = fs.readFileSync(NEW_DATA_PATH, 'utf-8');
    const newData = JSON.parse(newDataRaw); // lista di oggetti con cas_numbers (array), ifraCat12, cat12_status, name

    // Costruisce una mappa CAS -> voce ufficiale, espandendo le sostanze con più CAS number
    const officialByCas = {};
    for (const entry of newData) {
        for (const cas of entry.cas_numbers) {
            const key = normalizeCas(cas);
            if (!key) continue;
            officialByCas[key] = entry;
        }
    }

    let aggiornate = 0;
    let saltate_null = 0;
    let non_trovate_nel_json_ufficiale = 0;
    const dettaglioSaltate = [];
    const dettaglioAggiornate = [];

    const merged = { ...existing };

    for (const cas in existing) {
        const key = normalizeCas(cas);
        const official = officialByCas[key];

        if (!official) {
            non_trovate_nel_json_ufficiale++;
            continue; // sostanza tua non presente nell'estrazione ufficiale: la lasci invariata
        }

        if (official.ifraCat12 === null || official.ifraCat12 === undefined) {
            // Dato incompleto (es. SPECIFICATION_ONLY o NEEDS_REVIEW): NON sovrascrive, segnala e basta
            saltate_null++;
            dettaglioSaltate.push(`${cas} (${official.name}) - stato: ${official.cat12_status}`);
            continue;
        }

        const vecchioValore = merged[cas].cat12;
        merged[cas] = {
            ...merged[cas],
            cat12: official.ifraCat12
            // NOTA: il campo nome/nomi non viene toccato in nessun caso.
            // Un CAS può avere più sinonimi (nomi da SDS diverse) e questo script
            // si occupa solo del valore numerico cat12, mai della nomenclatura.
        };
        aggiornate++;
        if (vecchioValore !== official.ifraCat12) {
            dettaglioAggiornate.push(`${cas} (${official.name}): ${vecchioValore} -> ${official.ifraCat12}`);
        }
    }

    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(merged, null, 2), 'utf-8');

    console.log(`✅ Sostanze aggiornate con dato ufficiale: ${aggiornate}`);
    console.log(`⚠️  Sostanze saltate (dato ufficiale incompleto, valore lasciato invariato): ${saltate_null}`);
    console.log(`ℹ️  Sostanze tue non presenti nell'estrazione ufficiale (lasciate invariate): ${non_trovate_nel_json_ufficiale}`);
    console.log(`\n📄 File scritto: ${OUTPUT_PATH}`);
    console.log('   Controllalo prima di sostituirlo a substances.json.\n');

    if (dettaglioSaltate.length) {
        console.log('--- Sostanze da controllare a mano (valore non toccato) ---');
        dettaglioSaltate.forEach(l => console.log('  ' + l));
    }

    if (dettaglioAggiornate.length) {
        console.log('\n--- Valori cat12 effettivamente cambiati rispetto a prima ---');
        dettaglioAggiornate.slice(0, 30).forEach(l => console.log('  ' + l));
        if (dettaglioAggiornate.length > 30) {
            console.log(`  ... e altri ${dettaglioAggiornate.length - 30}`);
        }
    }
}

main();