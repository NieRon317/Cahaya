// js/riwayat.js - Tab Cetak Invoice (daftar invoice keluar)
FILE_VERSI["riwayat"] = "v11";
let invoiceAkanBatal = null;
let pendingBatalInvoice = { sig: "", id: "" };

// ---------- cetak invoice (daftar) ----------
async function loadRiwayat() {
    let tbody = document.getElementById("tabel-riwayat-body");
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;">Memuat data...</td></tr>';
    try {
        let result = await kirimPost({ aksi: "riwayat_keluar" });
        if (!sesi) return;
        if (result.status === "success") {
            globalRiwayat = result.riwayat || [];
            debug("RIWAYAT OK: " + globalRiwayat.length + " invoice");
            renderRiwayat();
        } else {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:red;">Gagal: ' + esc(result.message) + '</td></tr>';
        }
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:red;">Gagal terhubung ke Google Sheets.</td></tr>';
        debug("RIWAYAT error: " + error.message);
    }
}

function renderRiwayat() {
    let tbody = document.getElementById("tabel-riwayat-body");
    let cari = document.getElementById("cari-riwayat").value.trim().toLowerCase();
    let dari = document.getElementById("tgl-dari").value;
    let sampai = document.getElementById("tgl-sampai").value;

    let hasil = globalRiwayat.filter(inv => {
        let tgl = (inv.tanggal || "").substring(0, 10);
        if (dari && tgl < dari) return false;
        if (sampai && tgl > sampai) return false;
        if (cari) {
            let teks = (inv.no_invoice + " " + inv.pelanggan + " " + inv.tipe + " " +
                inv.items.map(i => i.nama).join(" ")).toLowerCase();
            if (teks.indexOf(cari) === -1) return false;
        }
        return true;
    });

    if (hasil.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;">Tidak ada invoice yang cocok.</td></tr>';
        return;
    }

    tbody.innerHTML = "";
    hasil.forEach(inv => {
        let idx = globalRiwayat.indexOf(inv);
        let tr = document.createElement("tr");
        let batal = inv.status === "Batal";
        if (batal) tr.className = "baris-nonaktif";
        tr.innerHTML = `
            <td><strong>${esc(inv.no_invoice)}</strong></td>
            <td>${esc(inv.tanggal)}</td>
            <td>${esc(inv.pelanggan)}</td>
            <td>${esc(inv.tipe)}</td>
            <td class="num">${inv.items.length}</td>
            <td class="num">${rp(inv.total)}</td>
            <td>${batal ? '<span class="bdg abu">Batal</span>' : '<span class="bdg hijau">Aktif</span>'}</td>
            <td class="aksi-cell">
                <button class="btn btn-small" onclick="bukaDokumen(globalRiwayat[${idx}], 'invoice')">🖨️ Invoice</button>
                <button class="btn btn-small btn-teal" onclick="bukaDokumen(globalRiwayat[${idx}], 'sj')">🚚 Surat Jalan</button>
                ${punyaIzin("batal_invoice") && inv.bisa_batal ? `<button class="btn btn-small btn-danger" onclick="bukaBatalInvoice(${idx})">Batalkan</button>` : ''}
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function batalInvoiceChecklist() {
    return Array.from(document.querySelectorAll("#batal-invoice-tahap-cek input[type=checkbox]"));
}

function bukaBatalInvoice(i) {
    let inv = globalRiwayat[i];
    if (!punyaMenu("cetak_invoice") || !punyaIzin("batal_invoice") || !inv || !inv.bisa_batal) return;
    invoiceAkanBatal = inv;
    document.getElementById("batal-invoice-ringkas").textContent =
        inv.no_invoice + " — " + inv.pelanggan + ". Barang: " +
        inv.items.map(it => it.nama + " " + it.jumlah + " " + (it.satuan || "Pcs")).join("; ");
    document.getElementById("batal-invoice-nomor").textContent = inv.no_invoice;
    document.getElementById("batal-invoice-alasan").value = "";
    document.getElementById("batal-invoice-password").value = "";
    batalInvoiceChecklist().forEach(c => { c.checked = false; });
    document.getElementById("batal-invoice-tahap-cek").style.display = "block";
    document.getElementById("batal-invoice-tahap-password").style.display = "none";
    hapusPesanForm("dlg-batal-invoice");
    batalInvoiceCekSiap();
    bukaDlg("batal-invoice");
}

function batalInvoiceCekSiap() {
    let alasan = document.getElementById("batal-invoice-alasan").value.trim();
    document.getElementById("btn-batal-lanjut").disabled =
        !invoiceAkanBatal || alasan.length < 5 || !batalInvoiceChecklist().every(c => c.checked);
}

function batalInvoiceLanjut() {
    batalInvoiceCekSiap();
    if (document.getElementById("btn-batal-lanjut").disabled) return;
    document.getElementById("batal-invoice-tahap-cek").style.display = "none";
    document.getElementById("batal-invoice-tahap-password").style.display = "block";
    document.getElementById("batal-invoice-password").focus();
}

function batalInvoiceKembali() {
    document.getElementById("batal-invoice-password").value = "";
    document.getElementById("batal-invoice-tahap-password").style.display = "none";
    document.getElementById("batal-invoice-tahap-cek").style.display = "block";
}

async function simpanBatalInvoice(event) {
    event.preventDefault();
    if (!invoiceAkanBatal || !batalInvoiceChecklist().every(c => c.checked)) return;
    let payload = {
        aksi: "batal_invoice", no_invoice: invoiceAkanBatal.no_invoice,
        alasan: document.getElementById("batal-invoice-alasan").value.trim(),
        pernyataan: batalInvoiceChecklist().map(c => c.checked),
        password: document.getElementById("batal-invoice-password").value
    };
    let sig = JSON.stringify({ no_invoice: payload.no_invoice, alasan: payload.alasan });
    if (pendingBatalInvoice.sig !== sig) pendingBatalInvoice = { sig: sig, id: buatId() };
    payload.request_id = pendingBatalInvoice.id;
    let btn = document.getElementById("btn-batal-simpan");
    btn.disabled = true; btn.textContent = "Membatalkan...";
    try {
        let res = await kirimPost(payload);
        if (!sesi) return;
        if (res.status === "success") {
            pendingBatalInvoice = { sig: "", id: "" };
            invoiceAkanBatal = null;
            document.getElementById("batal-invoice-password").value = "";
            tutupDlg("batal-invoice");
            showStatus(res.message, "success");
            await loadRiwayat();
            if (punyaMenu("stok_gudang") || punyaMenu("barang_keluar")) loadData();
        } else {
            document.getElementById("batal-invoice-password").value = "";
            pesanForm("dlg-batal-invoice", res.message || "Pembatalan gagal.", "error", 0);
        }
    } catch (e) {
        document.getElementById("batal-invoice-password").value = "";
        pesanForm("dlg-batal-invoice", pesanKoneksi(e), "error", 0);
    } finally {
        btn.disabled = false; btn.textContent = "Batalkan Invoice";
    }
}

function resetFilterRiwayat() {
    document.getElementById("cari-riwayat").value = "";
    document.getElementById("tgl-dari").value = "";
    document.getElementById("tgl-sampai").value = "";
    renderRiwayat();
}
