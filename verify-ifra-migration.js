const mongoose = require('mongoose');

// Stessa stringa di connessione usata da migrate-ifra.js
const ATLAS_URI = "mongodb://luxusaureastudio_db_user:LuxusAurea2026@ac-tifiyf6-shard-00-00.moj9i1e.mongodb.net:27017,ac-tifiyf6-shard-00-01.moj9i1e.mongodb.net:27017,ac-tifiyf6-shard-00-02.moj9i1e.mongodb.net:27017/luxus_aurea?ssl=true&replicaSet=atlas-ns2m0l-shard-0&authSource=admin&appName=Cluster0";

const substanceSchema = new mongoose.Schema({
    cas: String,
    nome: String,
    scl: Number,
    ifraCat12: Number
});

// Sostanze da verificare: quelle che sappiamo essere cambiate in questa sessione
const daControllare = [
    { cas: '108-88-3',  nome: 'Toluene',        atteso: 0 },
    { cas: '91-64-5',   nome: 'Coumarin',       atteso: 33 },
    { cas: '6485-40-1', nome: 'Carvone',        atteso: 17 },
    { cas: '6259-76-3', nome: 'Hexyl salicylate', atteso: 64 },
    { cas: '2563-07-7', nome: '2-Ethoxy-4-methylphenol', atteso: 4.2 },
    { cas: '106-22-9',  nome: 'Citronellol',    atteso: 100 },
    { cas: '78-70-6',   nome: 'Linalool',       atteso: 100 }, // specification, non toccato
];

async function verifica() {
    try {
        console.log("--- 🔍 Verifica valori IFRA nel database ---\n");

        const conn = await mongoose.createConnection(ATLAS_URI).asPromise();
        const Substance = conn.model('Substance', substanceSchema);

        let ok = 0, problemi = 0;

        for (const test of daControllare) {
            const doc = await Substance.findOne({ cas: test.cas });
            if (!doc) {
                console.log(`❌ CAS ${test.cas} (${test.nome}) — NON TROVATO nel database`);
                problemi++;
                continue;
            }
            const match = doc.ifraCat12 === test.atteso;
            const simbolo = match ? '✅' : '⚠️';
            console.log(`${simbolo} ${doc.nome || test.nome} (CAS ${test.cas}): valore nel DB = ${doc.ifraCat12}, atteso = ${test.atteso}`);
            if (match) ok++; else problemi++;
        }

        console.log(`\n--- Risultato: ${ok}/${daControllare.length} corretti ---`);
        if (problemi > 0) {
            console.log(`⚠️  ${problemi} valori da controllare manualmente.`);
        }

        process.exit(0);
    } catch (err) {
        console.error("❌ Errore durante la verifica:", err);
        process.exit(1);
    }
}

verifica();