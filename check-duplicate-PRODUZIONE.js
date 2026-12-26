const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'backend', '.env') });
const mongoose = require('mongoose');

const substanceSchema = new mongoose.Schema({
    cas: String,
    nome: String,
    scl: Number,
    ifraCat12: Number
});

async function check() {
    try {
        console.log("--- 🔎 Controllo duplicati nel database DI PRODUZIONE (test) ---\n");

        await mongoose.connect(process.env.MONGO_URI);
        const nomeDatabaseReale = mongoose.connection.db.databaseName;
        console.log(`📌 Database: "${nomeDatabaseReale}"\n`);

        const Substance = mongoose.model('Substance', substanceSchema);

        const tutte = await Substance.find({});
        console.log(`Totale documenti: ${tutte.length}\n`);

        const perCas = {};
        tutte.forEach(s => {
            if (!perCas[s.cas]) perCas[s.cas] = [];
            perCas[s.cas].push(s);
        });

        const duplicati = Object.entries(perCas).filter(([cas, docs]) => docs.length > 1);
        console.log(`CAS distinti: ${Object.keys(perCas).length}`);
        console.log(`CAS con più di un documento: ${duplicati.length}\n`);

        if (duplicati.length > 0) {
            console.log('--- Dettaglio duplicati ---');
            duplicati.forEach(([cas, docs]) => {
                console.log(`\nCAS "${cas}" (${docs.length} documenti):`);
                docs.forEach(d => {
                    console.log(`   _id=${d._id}  nome="${d.nome}"  ifraCat12=${d.ifraCat12}  lunghezza_cas=${(d.cas||'').length}`);
                });
            });
        }

        // Cerca ESATTAMENTE e anche con varianti nascoste (spazi, caratteri strani) per il Toluene
        console.log('\n--- Ricerca ESATTA per "108-88-3" ---');
        const esatta = await Substance.find({ cas: '108-88-3' });
        esatta.forEach(d => console.log(`   _id=${d._id}  nome="${d.nome}"  ifraCat12=${d.ifraCat12}`));

        console.log('\n--- Ricerca ampia (contiene "108-88-3" da qualche parte, anche con spazi/caratteri extra) ---');
        const ampia = await Substance.find({ cas: { $regex: '108-88-3' } });
        ampia.forEach(d => console.log(`   _id=${d._id}  cas="${d.cas}" (lunghezza=${d.cas.length})  nome="${d.nome}"  ifraCat12=${d.ifraCat12}`));

        process.exit(0);
    } catch (err) {
        console.error("❌ Errore:", err);
        process.exit(1);
    }
}

check();