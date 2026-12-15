// js/stok.js - Tab Stok Gudang + dropdown barang
FILE_VERSI["stok"] = "v11";
let dataStokGudang = [];
let urutanStok = "nama";

function aturUrutanStok(urutan) {
    if (!["nama", "sedikit", "banyak", "prioritas"].includes(urutan)) return;
    urutanStok = urutan;
    renderStokGudang();
}

function renderStokGudang() {
    let tbody = document.getElementById("tabel-stok-body");
    let tombolCetak = document.getElementById("btn-cetak-stok");
    tbody.innerHTML = "";
    if (dataStokGudang.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Belum ada data stok tersedia.</td></tr>';
        tombolCetak.disabled = true;
        return;
    }
    let namaUrut = (a, b) => String(a.nama_barang || "").localeCompare(String(b.nama_barang || ""), "id", { sensitivity: "base" });
    let tingkatStatus = { Habis: 0, Menipis: 1, Aman: 2 };
    [...dataStokGudang].sort((a, b) => {
        if (urutanStok === "sedikit") return (Number(a.stok) || 0) - (Number(b.stok) || 0) || namaUrut(a, b);
        if (urutanStok === "banyak") return (Number(b.stok) || 0) - (Number(a.stok) || 0) || namaUrut(a, b);
        if (urutanStok === "prioritas") return (tingkatStatus[a.status] ?? 3) - (tingkatStatus[b.status] ?? 3) ||
            (Number(a.stok) || 0) - (Number(b.stok) || 0) || namaUrut(a, b);
        return namaUrut(a, b);
    }).forEach(row => {
        let ikon = row.status === "Habis" ? "🔴" : (row.status === "Menipis" ? "🟡" : "🟢");
        let tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${esc(row.nama_barang) || '-'}</td>
            <td>${esc(row.kategori) || '-'}</td>
            <td class="num"><strong>${row.stok || 0}</strong></td>
            <td>${ikon} ${esc(row.status) || '-'}</td>
        `;
        tbody.appendChild(tr);
    });
    tombolCetak.disabled = false;
}

// ---------- load data stok ----------
async function loadData() {
    let tbodyStok = document.getElementById("tabel-stok-body");
    let tombolCetak = document.getElementById("btn-cetak-stok");
    let pilihanUrut = document.getElementById("urut-stok");
    dataStokGudang = [];
    tombolCetak.disabled = true;
    pilihanUrut.disabled = true;
    tbodyStok.innerHTML = '<tr><td colspan="4" style="text-align: center;">Memuat data...</td></tr>';

    try {
        let result = await kirimPost({ aksi: "data" });
        if (!sesi) return; // sudah logout

        if (result.status === "success") {
            globalListBarang = result.listBarang || [];
            segarkanDropdown();

            if (punyaMenu("barang_masuk") && document.getElementById("container-item-list").children.length === 0) tambahBarisItem();
            if (punyaMenu("barang_keluar") && document.getElementById("container-keluar-list").children.length === 0) tambahBarisKeluar();

            dataStokGudang = result.dataStok || [];
            renderStokGudang();
            pilihanUrut.disabled = dataStokGudang.length === 0;
            debug("DATA OK: " + (result.dataStok || []).length + " baris stok");
        } else {
            tbodyStok.innerHTML = '<tr><td colspan="4" style="text-align:center;color:red;">' + esc(result.message || "Gagal memuat data") + '</td></tr>';
        }
    } catch (error) {
        console.error("Error:", error);
        tbodyStok.innerHTML = '<tr><td colspan="4" style="text-align:center; color:red;">Gagal terhubung ke Google Sheets.</td></tr>';
        debug("DATA error: " + error.message);
    }
}

// ---------- cetak daftar stok yang sedang tampil ----------
function cetakStokGudang() {
    if (!punyaMenu("stok_gudang") || document.getElementById("btn-cetak-stok").disabled) return;
    let tanggal = tglCetak(hariIniWIB());
    let tabel = document.querySelector("#tab-stok table").outerHTML;
    document.getElementById("invoice-isi").innerHTML = `
        <div class="stok-cetak">
            <h2>Daftar Stok Gudang</h2>
            <p>Tanggal cetak: ${esc(tanggal)}</p>
            ${tabel}
        </div>`;
    document.title = "Stok Gudang " + hariIniWIB();
    document.getElementById("modal-invoice").style.display = "block";
}

// ---------- dropdown ----------
function opsiMasuk() {
    let h = '<option value="">-- Pilih Nama Barang --</option>';
    if (globalListBarang.length > 0) {
        globalListBarang.forEach(b => { h += `<option value="${esc(b.nama_barang)}">${esc(b.nama_barang)}</option>`; });
    } else {
        h += '<option value="" disabled>Data barang kosong</option>';
    }
    return h;
}
function opsiKeluar() {
    let h = '<option value="">-- Pilih Nama Barang --</option>';
    if (globalListBarang.length > 0) {
        globalListBarang.forEach(b => {
            let stok = Number(b.stok) || 0;
            h += `<option value="${esc(b.nama_barang)}" ${stok <= 0 ? "disabled" : ""}>${esc(b.nama_barang)} (stok: ${stok})</option>`;
        });
    } else {
        h += '<option value="" disabled>Data barang kosong</option>';
    }
    return h;
}
function segarkanDropdown() {
    document.querySelectorAll(".input-nama-barang").forEach(sel => {
        let v = sel.value; sel.innerHTML = opsiMasuk(); sel.value = v;
    });
    document.querySelectorAll(".keluar-barang").forEach(sel => {
        let v = sel.value; sel.innerHTML = opsiKeluar(); sel.value = v;
    });
}
