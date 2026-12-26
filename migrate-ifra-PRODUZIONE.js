const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'backend', '.env') });
const mongoose = require('mongoose');
const fs = require('fs');

const substanceSchema = new mongoose.Schema({
    cas: String,
    nome: String,
    scl: Number,
    ifraCat12: Number
});

async function migrateIfraProduzione() {
    try {
        console.log("--- 📦 Caricamento limiti IFRA reali nel database DI PRODUZIONE ---\n");
        console.log("Uso MONGO_URI dall'ambiente (.env / Render) — stesso database del server live.\n");

        const filePath = path.join(__dirname, 'frontend', 'substances.json');
        const raw = fs.readFileSync(filePath, 'utf-8');
        const sostanze = JSON.parse(raw);

        // IMPORTANTE: qui NON usiamo una stringa scritta a mano, usiamo esattamente
        // process.env.MONGO_URI, cioè lo stesso identico valore che usa server.js.
        await mongoose.connect(process.env.MONGO_URI);

        const nomeDatabaseReale = mongoose.connection.db.databaseName;
        console.log(`📌 Database a cui mi sono collegato: "${nomeDatabaseReale}"`);
        if (nomeDatabaseReale !== 'test') {
            console.log(`⚠️  Attenzione: non è "test" come previsto. Fermati e verifica prima di continuare.\n`);
        }
        console.log('');

        const Substance = mongoose.model('Substance', substanceSchema);

        let aggiornate = 0;
        for (const cas in sostanze) {
            const info = sostanze[cas];
            const risultato = await Substance.findOneAndUpdate(
                { cas: cas },
                { $set: { nome: info.nome, ifraCat12: info.cat12, scl: info.scl || 1.0 } },
                { upsert: true, new: true, setDefaultsOnInsert: true }
            );
            if (risultato) aggiornate++;
        }

        console.log(`✅ Completato! ${aggiornate} sostanze aggiornate/create nel database DI PRODUZIONE ("${nomeDatabaseReale}").`);

        // Verifica immediata sul Toluene
        const toluene = await Substance.findOne({ cas: '108-88-3' });
        console.log(`\n🔍 Verifica: Toluene (108-88-3) ora vale ifraCat12 = ${toluene ? toluene.ifraCat12 : 'NON TROVATO'}`);

        process.exit(0);
    } catch (err) {
        console.error("❌ Errore durante il caricamento:", err);
        process.exit(1);
    }
}

migrateIfraProduzione();