// Imposta automaticamente l'URL corretto: localhost per lo sviluppo, Render per la produzione
const BASE_URL = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') 
    ? "http://localhost:10000" 
    : "https://safetydata-backend.onrender.com";

let globalAnalysisData = null;

// Funzione di sicurezza: converte caratteri speciali HTML in testo semplice
function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// --- AGGIORNAMENTO CREDITI ---
async function aggiornaCrediti() {
    const token = localStorage.getItem('luxusToken');
    const creditsSpan = document.getElementById('userCredits');
    if (!token || !creditsSpan) return;
    try {
        const res = await fetch(`${BASE_URL}/api/user-info`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
            const data = await res.json();
            if (data.credits !== undefined) {
                creditsSpan.innerText = data.credits;
            }
        }
    } catch (err) { 
        console.error("Errore crediti:", err); 
    }
}

// --- LOGICA PITTOGRAMMI GHS (CLP Compliance) ---
// --- LOGICA PITTOGRAMMI GHS (Mirata per Candele) ---
function generaIconeGHS(listaH) {
    let html = "";
    
    const hasGHS05 = listaH.some(h => h === 'H318' || h === 'H314');
    const hasGHS07 = listaH.some(h => ['H317', 'H315', 'H319'].includes(h));
    const hasGHS08 = listaH.some(h => h === 'H360' || h === 'H361');
    const hasGHS09 = listaH.some(h => ['H400', 'H410', 'H411'].includes(h));

    if (hasGHS05) html += `<div style="text-align:center;"><img src="icons/ghs05.png" style="height:60px;"><br><small style="font-size:8px;">GHS05</small></div>`;
    if (hasGHS07) html += `<div style="text-align:center;"><img src="icons/ghs07.png" style="height:60px;"><br><small style="font-size:8px;">GHS07</small></div>`;
    if (hasGHS08) html += `<div style="text-align:center;"><img src="icons/ghs08.png" style="height:60px;"><br><small style="font-size:8px;">GHS08</small></div>`;
    if (hasGHS09) html += `<div style="text-align:center;"><img src="icons/ghs09.png" style="height:60px;"><br><small style="font-size:8px;">GHS09</small></div>`;
    
    return html;
}

// --- UPLOAD E ANALISI IA ---
async function uploadPDF() {
    const fileInput = document.getElementById('pdfUpload');
    const btn = document.getElementById('uploadBtn');
    const token = localStorage.getItem('luxusToken');

    if (!fileInput.files[0]) return alert("Seleziona un file PDF.");
    if (!token) return alert("Devi effettuare l'accesso per analizzare i PDF.");

    btn.innerText = "ANALISI IN CORSO... ⏳";
    btn.disabled = true;

    const formData = new FormData();
    formData.append('sds_file', fileInput.files[0]);

    try {
        const response = await fetch(`${BASE_URL}/api/analyze-pdf`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` },
            body: formData
        });
        const data = await response.json();
        
        if (response.ok) {
            let sostanzeTrovate = Array.isArray(data.analysis) ? data.analysis : (data.analysis?.components || []);
            globalAnalysisData = { analysis: sostanzeTrovate };
            
            alert("✅ Analisi IA completata con successo!");
            
            const preflight = document.getElementById('preflight');
            const listDiv = document.getElementById('preflightList');
            
            if(preflight && listDiv) {
                preflight.style.display = 'block';
                listDiv.innerHTML = sostanzeTrovate.map(s => `
    <div style="padding:10px; border-bottom:1px solid #eee;">
        <strong>${escapeHTML((s.nome || "Sconosciuto").toUpperCase())}</strong> (CAS: ${escapeHTML(s.cas || "N/D")}) - <span style="color:#b59a5b;">${(s.concentrazione_min !== undefined && s.concentrazione_min !== null && Number(s.concentrazione_min) !== Number(s.concentrazione)) ? `${s.concentrazione_min}–${s.concentrazione || 0}%` : `${s.concentrazione || 0}%`}</span>
    </div>`).join('');
            }
            
            document.getElementById('analyzeBtn').disabled = false;
            aggiornaCrediti(); // Aggiorna i crediti mostrati dopo averne speso 1
        } else {
            alert("Errore: " + (data.error || "Sconosciuto"));
        }
    } catch (error) {
        alert("Errore di connessione al server.");
        console.error(error);
    } finally {
        btn.innerText = "ANALIZZA PDF CON IA";
        btn.disabled = false;
    }
}

// --- CALCOLO CONFORMITÀ E REPORT FINALE ---
async function runAnalysis() {
    if (!globalAnalysisData) return alert("Devi prima completare l'analisi del PDF!");

    const resultsDiv = document.getElementById('results');
    const sostanze = globalAnalysisData.analysis || [];
    const targetUso = parseFloat(document.getElementById('targetPerc').value) || 10;
    const prezzoFragranza = parseFloat(document.getElementById('priceKg').value) || 0;
    const costoFinale = (prezzoFragranza * targetUso) / 100;

    const token = localStorage.getItem('luxusToken');
    const ifraCategoria = document.getElementById('ifraCategory').value;

    let labelsGrafico = [];
    let datiGrafico = [];
    sostanze.forEach(s => {
        const concProdotto = (s.concentrazione * targetUso) / 100;
        labelsGrafico.push(s.nome);
        datiGrafico.push(concProdotto);
    });

    let isSafe = true;
    let allergeniEtichetta = [];
    let listaH_finali = [];
    let scattaUFI = false;
    let hasRepro = false;
    let containsEndocrine = false;
    let motiviNonConformita = [];
    let notaCalcolo = '';
    let avvisiLettura = [];
    let frasiH = [];
    let frasiP = [];
    let avvertenza = '';
    let categoriaH317 = '';

    try {
        const compRes = await fetch(`${BASE_URL}/api/calculate-compliance`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ sostanze, targetUso, ifraCategoria })
        });
        if (compRes.ok) {
            const comp = await compRes.json();
            isSafe = comp.isSafe;
            allergeniEtichetta = comp.allergeniEtichetta || [];
            listaH_finali = comp.listaH_finali || [];
            scattaUFI = comp.scattaUFI;
            hasRepro = comp.hasRepro;
            containsEndocrine = comp.containsEndocrine;
            motiviNonConformita = comp.motiviNonConformita || [];
            notaCalcolo = comp.notaCalcolo || '';
            avvisiLettura = comp.avvisiLettura || [];
            frasiH = comp.frasiH || [];
            frasiP = comp.frasiP || [];
            avvertenza = comp.avvertenza || '';
            categoriaH317 = comp.categoriaH317 || '';
        } else {
            alert("Errore nel calcolo della conformità. Riprova.");
            return;
        }
    } catch (e) {
        console.error("Errore chiamata calcolo conformità", e);
        alert("Errore di connessione durante il calcolo di conformità.");
        return;
    }

    let pittogrammiHTML = generaIconeGHS(listaH_finali);

    let frasiEtichetta = [];
    if (allergeniEtichetta.length > 0) {
        if (listaH_finali.includes('H317')) {
            // Miscela classificata H317: si indicano le sostanze sensibilizzanti (CLP art. 18)
            frasiEtichetta.push(`<strong>CONTIENE:</strong> ${allergeniEtichetta.map(escapeHTML).join(', ')}.`);
        } else {
            // Miscela non classificata H317: frase EUH208
            frasiEtichetta.push(`<strong>CONTIENE:</strong> ${allergeniEtichetta.map(escapeHTML).join(', ')}. <span style="font-style:italic;">Può provocare una reazione allergica.</span>`);
        }
    }
    if (frasiP.length > 0) {
        frasiEtichetta.push(frasiP.map(p => `<strong>${escapeHTML(p.codice)}</strong> ${escapeHTML(p.testo)}`).join('<br>'));
    }
    if (containsEndocrine) frasiEtichetta.push(`<strong style="color:#b91c1c;">⚠️ CONTIENE INTERFERENTI ENDOCRINI (Reg. 2023/707)</strong>`);

    const colori = ['#b59a5b', '#1e293b', '#475569', '#94a3b8', '#cbd5e1', '#e2e8f0'];
resultsDiv.innerHTML = `
        <div style="background:white; padding:40px; border:1.5px solid #000; font-family:Arial; margin-top:30px; color:#1e293b;">
            <h2 style="text-align:center; text-transform:uppercase; margin-bottom:20px;">Report Tecnico di Conformità</h2>
            ${containsEndocrine ? `<div style="padding:15px; border:2px solid #b91c1c; text-align:center; margin-bottom:20px; background:#fef2f2; color:#b91c1c;"><strong>🚨 ALLERTA XXII ATP: INTERFERENTE ENDOCRINO 🚨</strong></div>` : ''}
            <div style="padding:15px; border:1px solid #000; text-align:center; margin-bottom:30px; background:${scattaUFI ? '#fef2f2' : '#fff'};"><strong style="font-size:13px; color:${scattaUFI ? '#b91c1c' : '#1e293b'}">${scattaUFI ? '⚠️ OBBLIGO NOTIFICA PCN / UFI' : 'NOTIFICA NON RICHIESTA'}</strong></div>
            <div style="display:flex; justify-content:space-between; margin-bottom:30px; font-weight:bold; border-bottom:1px solid #eee; padding-bottom:15px;">
                <span>ESITO IFRA: <b style="color:${isSafe ? 'green' : 'red'};">${isSafe ? 'CONFORME' : 'NON CONFORME'}</b></span>
                <span>COSTO: € ${costoFinale.toFixed(2)} / kg</span>
            </div>
            ${avvisiLettura.length ? `<div style="font-size:10px; color:#92400e; background:#fffbeb; border:1px solid #fcd34d; padding:8px; margin:-10px 0 20px 0;"><strong>Righe della SDS unite automaticamente:</strong><br>${avvisiLettura.map(escapeHTML).join('<br>')}</div>` : ''}
            ${notaCalcolo ? `<div style="font-size:10px; color:#475569; font-style:italic; margin:-15px 0 20px 0;">${escapeHTML(notaCalcolo)}</div>` : ''}
            ${!isSafe && motiviNonConformita.length ? `<div style="font-size:11px; color:#b91c1c; margin:-15px 0 25px 0;"><strong>Motivo:</strong><br>${motiviNonConformita.map(escapeHTML).join('<br>')}</div>` : ''}

            <div style="display:flex; flex-wrap:wrap; gap:40px; align-items:flex-start;">
                
                <div style="flex:1; min-width:250px;">
                    <canvas id="chartPie" style="max-height:160px;"></canvas>
                    <div id="legendaColori" style="margin-top:20px; font-size:10px; line-height:1.4;"></div>
                </div>

                <div style="flex:1.2; min-width:280px; border:1.5px solid #000; padding:15px;">
                    <h4 style="text-align:center; font-size:11px; margin-top:0;">CLP REG. 1272/2008</h4>
                    
                    <div style="display:flex; justify-content:center; gap:10px; margin:10px 0;">
                        ${pittogrammiHTML || '<span style="font-size:10px;">Nessun Pittogramma Richiesto</span>'}
                    </div>
                    
                    <div style="color:${listaH_finali.length ? '#b91c1c' : '#475569'}; font-weight:bold; text-align:center; font-size:12px; margin-bottom:10px;">
                        ${avvertenza ? `<div style="font-size:16px; letter-spacing:1px; margin-bottom:6px;">${escapeHTML(avvertenza)}</div>` : ''}
                        ${frasiH.length ? frasiH.map(h => `<div style="font-size:11px;">${escapeHTML(h.codice)}${h.codice === 'H317' && categoriaH317 ? ` (Skin Sens. ${escapeHTML(categoriaH317)})` : ''} ${escapeHTML(h.testo)}</div>`).join('') : (listaH_finali.join(', ') || 'NESSUN PERICOLO CLASSIFICATO')}
                    </div>
                    
                    <div style="font-size:10px; border-top:1px solid #000; padding-top:10px; margin-bottom:20px;">
                        ${frasiEtichetta.join('<br><br>')}
                    </div>
                    
                    <div style="border-top:1px dashed #ccc; padding-top:12px;">
                        <h4 style="text-align:center; font-size:10px; margin:0 0 10px 0; color:#64748b;">SICUREZZA CANDELA (EN 15494)</h4>
                        <div style="display:flex; justify-content:center; gap:12px;">
                            <img src="icons/warning-triangle.svg" style="height:30px;" title="Attenzione">
                            <img src="icons/no-unattended.png" style="height:30px;" title="Non lasciare incustodita">
                            <img src="icons/keep-away-pets.png" style="height:30px;" title="Tenere lontano da bambini e animali">
                            <img src="icons/distance-safety.png" style="height:30px;" title="Distanza tra candele">
                        </div>
                    </div>
                </div>
            </div>

            <div style="text-align:center; margin-top:30px;">
                <button onclick="salvaInArchivio()" style="background:#1e293b; color:white; padding:10px 20px; border:none; cursor:pointer; border-radius:8px;">SALVA IN ARCHIVIO</button>
            </div>

            <div style="text-align:center; margin-top:25px; padding-top:20px; border-top:1px dashed #ccc;">
                <p style="font-size:13px; color:#475569; margin-bottom:10px;">Vuoi ricevere le prossime guide CLP e gli aggiornamenti via email?</p>
                <form onsubmit="iscrivitiNewsletter(event)" style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    <input type="email" id="newsletterEmail" placeholder="La tua email" required style="padding:8px 12px; border:1px solid #cbd5e1; border-radius:6px; min-width:220px;">
                    <button type="submit" id="newsletterBtn" style="background:#b59a5b; color:white; padding:8px 20px; border:none; border-radius:6px; cursor:pointer; font-weight:bold;">ISCRIVIMI</button>
                </form>
                <p id="newsletterMsg" style="font-size:12px; margin-top:8px;"></p>
            </div>
        </div>
    `;

    const legDiv = document.getElementById('legendaColori');
    legDiv.innerHTML = labelsGrafico.slice(0,8).map((l, i) => `<div><span style="color:${colori[i % 6]}">■</span> ${escapeHTML(l)} (${datiGrafico[i].toFixed(2)}%)</div>`).join('');
    
    if (window.myPieChart) window.myPieChart.destroy();
    const ctx = document.getElementById('chartPie').getContext('2d');
    window.myPieChart = new Chart(ctx, { type: 'doughnut', data: { labels: labelsGrafico, datasets: [{ data: datiGrafico, backgroundColor: colori }] }, options: { cutout: '70%', plugins: { legend: { display: false } } } });
    resultsDiv.scrollIntoView({ behavior: 'smooth' });
}

// --- ISCRIZIONE NEWSLETTER ---
async function iscrivitiNewsletter(event) {
    event.preventDefault();
    const input = document.getElementById('newsletterEmail');
    const msgDiv = document.getElementById('newsletterMsg');
    const email = (input.value || '').trim();

    if (!email || !email.includes('@')) {
        msgDiv.innerText = 'Inserisci un indirizzo email valido.';
        msgDiv.style.color = '#b91c1c';
        return;
    }

    const btn = document.getElementById('newsletterBtn');
    btn.disabled = true;
    btn.innerText = 'INVIO...';

    try {
        const res = await fetch(`${BASE_URL}/api/newsletter-subscribe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
        });
        const data = await res.json();
        if (res.ok) {
            msgDiv.innerText = '✅ Iscrizione completata! Controlla la tua email.';
            msgDiv.style.color = 'green';
            input.value = '';
        } else {
            msgDiv.innerText = 'Errore: ' + (data.error || 'Riprova più tardi.');
            msgDiv.style.color = '#b91c1c';
        }
    } catch (err) {
        msgDiv.innerText = 'Errore di connessione. Riprova più tardi.';
        msgDiv.style.color = '#b91c1c';
    } finally {
        btn.disabled = false;
        btn.innerText = 'ISCRIVIMI';
    }
}

// --- SALVATAGGIO IN ARCHIVIO ---
async function salvaInArchivio() {
    if (!globalAnalysisData) return alert("Nessun dato da salvare!");

    const inputNome = document.getElementById('fragName');
    const nomeFinale = (inputNome && inputNome.value.trim() !== "") ? inputNome.value.toUpperCase() : "SENZA NOME";
    
    const target = parseFloat(document.getElementById('targetPerc').value) || 10;
    const prezzoKg = parseFloat(document.getElementById('priceKg').value) || 0; // <-- AGGIUNGI QUESTA RIGA!
    let esitoFinale = document.getElementById('results').innerText.includes("NON CONFORME") ? "NON CONFORME" : "CONFORME";

    const reportData = {
        nomeFragranza: nomeFinale,
        esito: esitoFinale,
        target: target,
        prezzo: prezzoKg, // AGGIUNGI QUESTA RIGA PER SPEDIRLO!
        analisiCompleta: globalAnalysisData
    };

    try {
        const token = localStorage.getItem('luxusToken');
        if (!token) return alert("Devi essere loggato per salvare in archivio.");

        const res = await fetch(`${BASE_URL}/api/save-report`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify(reportData)
        });

        if (res.ok) {
            alert(`✅ Report "${nomeFinale}" salvato con successo!`);
            caricaArchivioDalServer();
        } else {
            const errData = await res.json();
            alert("Errore durante il salvataggio: " + (errData.error || "Errore del server"));
        }
    } catch (error) {
        console.error(error);
        alert("Errore di connessione.");
    }
}

async function caricaArchivioDalServer() {
    const token = localStorage.getItem('luxusToken');
    const historyList = document.getElementById('historyList');
    if (!token || !historyList) return;
    try {
        const res = await fetch(`${BASE_URL}/api/my-archive`, { headers: { 'Authorization': `Bearer ${token}` } });
      if (res.ok) {
            const reports = await res.json();
            historyList.innerHTML = reports.length === 0 ? '<p>Nessun report in archivio.</p>' : reports.map(r => `
                <div style="padding:10px; border-bottom:1px solid #eee; cursor:pointer;" onclick='ripristinaDaArchivio(${JSON.stringify(r.analisiCompleta)}, ${r.target}, ${r.prezzo || 0})'>
                    <strong>${r.nomeFragranza}</strong><br><small>${r.esito} (${r.target}%) ${r.prezzo ? `- Costo: € ${r.prezzo}` : ''}</small>
                </div>`).join('');
        }
    } catch (err) { console.error("Errore caricamento archivio", err); }
}

async function svuotaArchivio() {
    if (!confirm("Sei sicuro di voler svuotare tutto l'archivio? Questa azione è irreversibile.")) return;
    const token = localStorage.getItem('luxusToken');
    try {
        const res = await fetch(`${BASE_URL}/api/svuota-archivio`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
        if (res.ok) { 
            caricaArchivioDalServer(); 
            alert("Archivio svuotato!"); 
        } else {
            alert("Impossibile svuotare l'archivio.");
        }
    } catch (err) { console.error(err); }
}

function ripristinaDaArchivio(dati, targetSalvato, prezzoSalvato) { 
    globalAnalysisData = dati; 
    
    // Rimette i valori salvati dentro le caselle di testo prima di calcolare
    document.getElementById('targetPerc').value = targetSalvato;
    document.getElementById('priceKg').value = prezzoSalvato;
    
    runAnalysis(); 
}

document.addEventListener('DOMContentLoaded', () => { 
    aggiornaCrediti(); 
    caricaArchivioDalServer(); 
});

function logout() { 
    localStorage.removeItem('luxusToken'); 
    window.location.href = 'login.html'; 
}

async function acquistaPacchetto(tipoPacchetto, prezzoScelto) {
    const token = localStorage.getItem('luxusToken');
    if (!token) return alert("Fai il login per acquistare.");
    const bodyPayload = { pacchetto: tipoPacchetto.toUpperCase(), importoPersonalizzato: prezzoScelto };
    try {
        const response = await fetch(`${BASE_URL}/api/create-checkout`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(bodyPayload)
        });
        const data = await response.json();
        if (response.ok && data.url) window.location.href = data.url; 
        else alert("Errore durante l'inizializzazione del pagamento.");
    } catch (err) { alert("Errore di connessione a Stripe."); }
}