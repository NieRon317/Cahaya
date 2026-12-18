// js/riwayat.js - Tab Cetak Invoice (daftar invoice keluar)
FILE_VERSI["riwayat"] = "v11";
let invoiceAkanBatal = null;
let pendingBatalInvoice = { sig: "", id: "" };
let riwayatMode = "terakhir", riwayatPermintaan = 0, riwayatCariAktif = null;

// ---------- cetak invoice (daftar) ----------
async function ambilDaftarRiwayat(payload, mode) {
    let nomor = ++riwayatPermintaan;
    let tbody = document.getElementById("tabel-riwayat-body");
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;">Memuat invoice...</td></tr>';
    try {
        let result = await kirimPost(payload);
        if (!sesi || nomor !== riwayatPermintaan) return;
        if (result.status === "success") {
            riwayatMode = mode;
            riwayatCariAktif = mode === "cari" ? payload : null;
            globalRiwayat = result.riwayat || [];
            document.getElementById("riwayat-keterangan").textContent = mode === "terakhir" ?
                "10 transaksi terakhir berdasarkan waktu dicatat." :
                "Hasil pencarian: " + globalRiwayat.length + " invoice.";
            renderRiwayat();
        } else {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:red;">Gagal: ' + esc(result.message) + '</td></tr>';
        }
    } catch (error) {
        if (nomor !== riwayatPermintaan) return;
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:red;">Gagal terhubung ke Google Sheets.</td></tr>';
    }
}

function loadRiwayat() { return ambilDaftarRiwayat({ aksi: "riwayat_terakhir" }, "terakhir"); }

function cariRiwayat() {
    return ambilDaftarRiwayat({ aksi: "riwayat_cari",
        cari: document.getElementById("cari-riwayat").value.trim(),
        dari: document.getElementById("tgl-dari").value,
        sampai: document.getElementById("tgl-sampai").value }, "cari");
}

function refreshRiwayat() {
    return riwayatMode === "cari" && riwayatCariAktif ?
        ambilDaftarRiwayat(riwayatCariAktif, "cari") : loadRiwayat();
}

function renderRiwayat() {
    let tbody = document.getElementById("tabel-riwayat-body");
    if (globalRiwayat.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;">Tidak ada invoice yang cocok.</td></tr>';
        return;
    }

    tbody.innerHTML = "";
    globalRiwayat.forEach((inv, idx) => {
        let tr = document.createElement("tr");
        let batal = inv.status === "Batal";
        if (batal) tr.className = "baris-nonaktif";
        tr.innerHTML = `
            <td><strong>${esc(inv.no_invoice)}</strong></td>
            <td>${esc(inv.tanggal)}</td>
            <td>${esc(inv.pelanggan)}</td>
            <td>${esc(inv.tipe)}</td>
            <td class="num">${Number(inv.jumlah_item) || 0}</td>
            <td class="num">${rp(inv.total)}</td>
            <td>${batal ? '<span class="bdg abu">Batal</span>' : '<span class="bdg hijau">Aktif</span>'}</td>
            <td class="aksi-cell">
                <button class="btn btn-small" onclick="bukaDokumenRiwayat(${idx}, 'invoice')">🖨️ Invoice</button>
                <button class="btn btn-small btn-teal" onclick="bukaDokumenRiwayat(${idx}, 'sj')">🚚 Surat Jalan</button>
                ${punyaIzin("batal_invoice") && inv.bisa_batal ? `<button class="btn btn-small btn-danger" onclick="bukaBatalInvoice(${idx})">Batalkan</button>` : ''}
            </td>
        `;
        tbody.appendChild(tr);
    });
}

async function ambilDetailRiwayat(no) {
    try {
        let res = await kirimPost({ aksi: "riwayat_detail", no_invoice: no });
        if (!sesi) return null;
        if (res.status !== "success") { showStatus(res.message || "Gagal memuat invoice.", "error"); return null; }
        return res.invoice;
    } catch (e) { showStatus(pesanKoneksi(e), "error"); return null; }
}

async function bukaDokumenRiwayat(i, jenis) {
    let ringkas = globalRiwayat[i]; if (!ringkas) return;
    let inv = await ambilDetailRiwayat(ringkas.no_invoice);
    if (inv) bukaDokumen(inv, jenis);
}

function batalInvoiceChecklist() {
    return Array.from(document.querySelectorAll("#batal-invoice-tahap-cek input[type=checkbox]"));
}

async function bukaBatalInvoice(i) {
    let ringkas = globalRiwayat[i];
    if (!punyaMenu("cetak_invoice") || !punyaIzin("batal_invoice") || !ringkas || !ringkas.bisa_batal) return;
    let inv = await ambilDetailRiwayat(ringkas.no_invoice);
    if (!inv) return;
    if (!inv.bisa_batal) { showStatus("Invoice tidak dapat dibatalkan lagi.", "error"); return; }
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
            await refreshRiwayat();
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
    return loadRiwayat();
}
