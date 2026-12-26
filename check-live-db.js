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
        console.log("--- 🔎 Controllo del database usato DAVVERO dal server live ---\n");
        console.log("Sto usando MONGO_URI così come definita nell'ambiente (.env / Render).\n");

        // Stessa identica modalità di connessione di server.js
        await mongoose.connect(process.env.MONGO_URI);

        const nomeDatabaseReale = mongoose.connection.db.databaseName;
        console.log(`📌 Nome del database a cui ci si è collegati davvero: "${nomeDatabaseReale}"\n`);

        const Substance = mongoose.model('Substance', substanceSchema);

        const totale = await Substance.countDocuments({});
        console.log(`Totale documenti Substance in questo database: ${totale}\n`);

        const toluene = await Substance.findOne({ cas: '108-88-3' });
        if (toluene) {
            console.log(`Toluene (108-88-3) trovato qui: ifraCat12 = ${toluene.ifraCat12}`);
        } else {
            console.log("Toluene (108-88-3) NON TROVATO in questo database.");
        }

        // Facciamo vedere 3 sostanze a caso per farsi un'idea di cosa c'è qui dentro
        const esempio = await Substance.find({}).limit(3);
        console.log("\n--- Esempio di 3 documenti presenti qui ---");
        esempio.forEach(s => console.log(`  cas=${s.cas}  nome="${s.nome}"  ifraCat12=${s.ifraCat12}`));

        process.exit(0);
    } catch (err) {
        console.error("❌ Errore:", err);
        process.exit(1);
    }
}

check();