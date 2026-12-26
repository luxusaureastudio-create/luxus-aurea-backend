const mongoose = require('mongoose');

// Incolla qui la stessa ATLAS_URI di migrate-ifra.js
const ATLAS_URI = "mongodb://luxusaureastudio_db_user:LuxusAurea2026@ac-tifiyf6-shard-00-00.moj9i1e.mongodb.net:27017,ac-tifiyf6-shard-00-01.moj9i1e.mongodb.net:27017,ac-tifiyf6-shard-00-02.moj9i1e.mongodb.net:27017/luxus_aurea?ssl=true&replicaSet=atlas-ns2m0l-shard-0&authSource=admin&appName=Cluster0";

const substanceSchema = new mongoose.Schema({
    cas: String,
    nome: String,
    scl: Number,
    ifraCat12: Number
});

async function check() {
    try {
        console.log("--- 🔎 Controllo duplicati nella collection Substance ---\n");

        const conn = await mongoose.createConnection(ATLAS_URI).asPromise();
        const Substance = conn.model('Substance', substanceSchema);

        const tutte = await Substance.find({});
        console.log(`Totale documenti nella collection: ${tutte.length}\n`);

        const perCas = {};
        tutte.forEach(s => {
            if (!perCas[s.cas]) perCas[s.cas] = [];
            perCas[s.cas].push(s);
        });

        const duplicati = Object.entries(perCas).filter(([cas, docs]) => docs.length > 1);

        console.log(`CAS distinti: ${Object.keys(perCas).length}`);
        console.log(`CAS con PIÙ DI UN documento (duplicati): ${duplicati.length}\n`);

        if (duplicati.length > 0) {
            console.log('--- Dettaglio duplicati ---');
            duplicati.forEach(([cas, docs]) => {
                console.log(`\nCAS ${cas} (${docs.length} documenti):`);
                docs.forEach(d => {
                    console.log(`   _id=${d._id}  nome="${d.nome}"  ifraCat12=${d.ifraCat12}`);
                });
            });
        }

        // Focus specifico sul Toluene
        console.log('\n--- Focus: Toluene (108-88-3) ---');
        const toluene = await Substance.find({ cas: '108-88-3' });
        toluene.forEach(d => {
            console.log(`   _id=${d._id}  nome="${d.nome}"  ifraCat12=${d.ifraCat12}`);
        });

        process.exit(0);
    } catch (err) {
        console.error("❌ Errore:", err);
        process.exit(1);
    }
}

check();