// js/report.js - Tab Report + cetak report
FILE_VERSI["report"] = "v11";

// ---------- report (admin) ----------
let reportData = null;
let reportBulananData = null;
let reportTahunanData = null;
let reportSubmenu = "planning";
let jejakBarangDimuat = false;
let reportMode = "jual";      // "jual" = penjualan saja | "lain" = pemakaian, rusak, retur (tanpa penjualan)
let reportUrut = "laris";
let reportCari = "";
let reportLimit = 60;
const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function bukaSubReport(id) {
    if (!["planning", "bulanan", "tahunan", "jejak"].includes(id)) return;
    reportSubmenu = id;
    ["planning", "bulanan", "tahunan", "jejak"].forEach(n => {
        let aktif = n === id;
        let tombol = document.getElementById("subbtn-" + n);
        let panel = document.getElementById("subreport-" + n);
        tombol.classList.toggle("active", aktif);
        tombol.setAttribute("aria-selected", aktif ? "true" : "false");
        panel.hidden = !aktif;
        panel.classList.toggle("active", aktif);
    });
    if (id === "planning" && !reportData) loadReport(false);
    if (id === "jejak" && !jejakBarangDimuat) loadPilihanJejak();
}

async function loadPilihanJejak() {
    let pilih = document.getElementById("jejak-sku");
    pilih.innerHTML = '<option value="">Memuat daftar barang...</option>';
    try {
        let res = await kirimPost({ aksi: "report_jejak_hpp" });
        if (!sesi) return;
        if (res.status !== "success") { pilih.innerHTML = '<option value="">Gagal memuat barang</option>'; return; }
        pilih.innerHTML = '<option value="">Pilih barang</option>' + (res.barang || []).map(b =>
            `<option value="${esc(b.sku)}">${esc(b.sku)} — ${esc(b.nama)}</option>`).join("");
        jejakBarangDimuat = true;
    } catch (e) { pilih.innerHTML = '<option value="">Gagal terhubung</option>'; }
}

async function loadJejakHpp() {
    let sku = document.getElementById("jejak-sku").value;
    let box = document.getElementById("jejak-isi");
    if (!sku) { box.textContent = "Pilih barang terlebih dahulu."; return; }
    box.textContent = "Menghitung jejak stok dan HPP...";
    try {
        let res = await kirimPost({ aksi: "report_jejak_hpp", sku: sku });
        if (!sesi || document.getElementById("jejak-sku").value !== sku) return;
        if (res.status !== "success") { box.textContent = res.message || "Gagal memuat jejak."; return; }
        box.innerHTML = htmlJejakHpp(res);
    } catch (e) { box.textContent = "Gagal terhubung ke server."; }
}

function angkaJejak(n) { return Number(n || 0).toLocaleString("id-ID", { maximumFractionDigits: 4 }); }
function uangJejak(n) { return Number(n || 0).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function htmlJejakHpp(d) {
    let baris = (d.jejak || []).map((e, i) => {
        let jenis = e.jenis === "saldo_awal" ? "Saldo awal" : e.jenis === "masuk" ? "Barang masuk" :
            (e.tipe_keluar || "Barang keluar");
        let waktu = e.waktu || (e.jenis === "saldo_awal" ? "Sebelum transaksi baru" : "—");
        let tgl = e.tanggal || "—";
        let status = e.batal ? "Batal (tidak dihitung)" : e.selisih ? "⚠ HPP berbeda" : "Aktif";
        let warna = e.batal ? "jejak-netral" : e.jenis === "saldo_awal" ? "jejak-netral" :
            e.jenis === "masuk" ? "jejak-masuk" : e.tipe_keluar === "Penjualan" ? "jejak-jual" :
            e.tipe_keluar === "Rusak / Hilang" ? "jejak-rusak" : "jejak-netral";
        return `<tr class="${warna}"><td>${i + 1}</td><td>${esc(waktu)}</td><td>${esc(tgl)}</td><td>${esc(jenis)}</td>
          <td>${esc(e.nomor)}</td><td>${esc(e.pihak || "")}</td><td class="num">${e.qty_masuk ? angkaJejak(e.qty_masuk) : "—"}</td>
          <td class="num">${e.qty_keluar ? angkaJejak(e.qty_keluar) : "—"}</td><td class="num">${e.jenis === "masuk" ? uangJejak(e.harga) : "—"}</td>
          <td class="num">${angkaJejak(e.stok_sebelum)} → ${angkaJejak(e.stok_sesudah)}</td>
          <td class="num">${uangJejak(e.hpp_sebelum)} → ${uangJejak(e.hpp_sesudah)}</td>
          <td class="num">${e.hpp_tercatat === null ? "—" : uangJejak(e.hpp_tercatat)}</td><td>${e.selisih ? `<span class="jejak-status-beda">${esc(status)}</span>` : esc(status)}</td></tr>`;
    }).join("");
    let arsip = (d.bukti_arsip || []).map(a => `<tr><td>${esc(a.tanggal || "—")}</td><td>${esc(a.nomor)}</td><td>${esc(a.pemasok)}</td><td class="num">${angkaJejak(a.jumlah)}</td><td class="num">${uangJejak(a.harga)}</td></tr>`).join("");
    let peringatan = (d.peringatan || []).map(p => `<p class="panel-info" style="background:#fff3cd;color:#664d03;">${esc(p)}</p>`).join("");
    let master = d.master ? `Master_Stok: ${angkaJejak(d.master.stok)} unit, HPP ${uangJejak(d.master.hpp)}.` : "SKU belum ada di Master_Stok.";
    return `${peringatan}<p><b>${esc(d.sku)} — ${esc(d.nama)}</b> • Diperbarui ${esc(d.diperbarui)} WIB</p>
      <p>Hasil jejak: <b>${angkaJejak(d.hitung.stok)} unit</b>, HPP rata-rata <b>Rp${uangJejak(d.hitung.hpp)}</b>. ${esc(master)}</p>
      <p class="catatan-kecil">Urutan berdasarkan waktu input, bukan tanggal invoice. HPP barang keluar adalah HPP sebelum stok berkurang. Baris Batal ditampilkan tetapi tidak mengubah stok/HPP. Selisih menandai HPP tersimpan yang berbeda dari hasil hitung; periksa sumbernya sebelum koreksi.</p>
      <div class="jejak-table-wrap"><table class="jejak-table"><thead><tr><th>No</th><th>Waktu input</th><th>Tanggal invoice</th><th>Jenis</th><th>Invoice / sumber</th><th>Pemasok / pembeli</th><th class="num">Masuk</th><th class="num">Keluar</th><th class="num">Harga beli</th><th class="num">Stok sebelum → sesudah</th><th class="num">HPP sebelum → sesudah</th><th class="num">HPP tercatat</th><th>Status</th></tr></thead><tbody>${baris || '<tr><td colspan="13">Belum ada transaksi.</td></tr>'}</tbody></table></div>
      <h4>Bukti pembelian lama di arsip</h4><p class="catatan-kecil">Untuk memeriksa asal saldo awal. Baris arsip dapat juga tercatat ulang sebagai invoice baru, sehingga tidak dijumlahkan lagi pada jejak di atas.</p>
      <div class="jejak-table-wrap"><table><thead><tr><th>Tanggal</th><th>Invoice</th><th>Pemasok</th><th class="num">Jumlah</th><th class="num">Harga beli/unit</th></tr></thead><tbody>${arsip || '<tr><td colspan="5">Tidak ada baris arsip untuk barang ini.</td></tr>'}</tbody></table></div>`;
}

function kompak(n) {
    n = Number(n) || 0;
    let a = Math.abs(n);
    let f = (x, suf) => (Math.round(x * 10) / 10).toString().replace(".", ",") + suf;
    if (a >= 1e9) return f(n / 1e9, " M");
    if (a >= 1e6) return f(n / 1e6, " jt");
    if (a >= 1e3) return f(n / 1e3, " rb");
    return (Math.round(n * 10) / 10).toString().replace(".", ",");
}
function niceMax(v) {
    if (!(v > 0)) return 1;
    let e = Math.pow(10, Math.floor(Math.log10(v)));
    let f = v / e;
    let steps = [1, 2, 4, 6, 8, 10];
    let nf = steps.find(x => f <= x) || 10;
    return nf * e;
}
function labelBulan(key, pendek) {
    let p = key.split("-");
    let nm = BLN[parseInt(p[1], 10) - 1];
    return pendek ? nm : nm + " " + p[0].slice(2);
}

function barChartSVG(labels, values, opt) {
    opt = opt || {};
    let mini = !!opt.mini;
    let W = opt.w || (mini ? 300 : 1000), H = opt.h || (mini ? 130 : 320);
    let m = mini ? { l: 6, r: 6, t: 18, b: 20 } : { l: 64, r: 16, t: 24, b: 40 };
    let fmt = opt.fmt || kompak;
    let nice = niceMax(Math.max.apply(null, values.concat([0])));
    let iw = W - m.l - m.r, ih = H - m.t - m.b;
    let n = values.length, slot = iw / n, bw = slot * (mini ? 0.7 : 0.6);
    let fs = opt.fs || (mini ? 8 : 11);

    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;margin:0 auto" role="img" font-family="Segoe UI, Arial, sans-serif">`;
    if (!mini) {
        for (let i = 0; i <= 4; i++) {
            let y = m.t + ih - ih * i / 4;
            s += `<line x1="${m.l}" y1="${y}" x2="${W - m.r}" y2="${y}" stroke="#e5e8eb"/>`;
            s += `<text x="${m.l - 8}" y="${y + 4}" text-anchor="end" font-size="${fs}" fill="#777">${esc(fmt(nice * i / 4))}</text>`;
        }
    } else {
        s += `<line x1="${m.l}" y1="${m.t + ih}" x2="${W - m.r}" y2="${m.t + ih}" stroke="#cfd5da"/>`;
    }
    values.forEach((v, i) => {
        let h = nice > 0 ? ih * v / nice : 0;
        let x = m.l + slot * i + (slot - bw) / 2;
        let y = m.t + ih - h;
        let akhir = (i === n - 1);   // bulan berjalan (belum penuh)
        let warna = akhir ? "#9fc9ec" : (opt.warna || "#3498db");
        let judul = esc((opt.judulLabel ? opt.judulLabel[i] : labels[i]) + ": " + (opt.tip ? opt.tip(v) : fmt(v)));
        s += `<rect x="${x}" y="${y}" width="${bw}" height="${Math.max(h, v > 0 ? 1 : 0)}" fill="${warna}" rx="2" ${akhir ? 'stroke="#2c7fb8" stroke-dasharray="3 2"' : ""}><title>${judul}</title></rect>`;
        if (v > 0) s += `<text x="${x + bw / 2}" y="${y - 4}" text-anchor="middle" font-size="${fs}" fill="#333">${esc(fmt(v))}</text>`;
        s += `<text x="${m.l + slot * i + slot / 2}" y="${H - (mini ? 6 : 16)}" text-anchor="middle" font-size="${fs}" fill="${akhir ? "#2c7fb8" : "#666"}">${esc(labels[i])}</text>`;
    });
    return s + "</svg>";
}

async function loadReport(segar) {
    let box = document.getElementById("report-isi");
    box.innerHTML = '<div class="report-loading">⏳ Menghitung report... (pertama kali bisa beberapa detik)</div>';
    try {
        let res = await kirimPost({ aksi: "report", segar: !!segar });
        if (!sesi) return;
        if (res.status === "success") {
            reportData = res;
            renderReport();
        } else {
            box.innerHTML = '<div class="report-loading" style="color:#c0392b;">' + esc(res.message || "Gagal memuat report") + '</div>';
        }
    } catch (error) {
        box.innerHTML = '<div class="report-loading" style="color:#c0392b;">Gagal terhubung ke Google Sheets.</div>';
        debug("REPORT error: " + error.message);
    }
}

function renderReport() {
    let d = reportData;
    if (!d) return;
    let n = d.bulan.length;
    let rp13 = d.penjualan_rp;
    let labels = d.bulan.map(k => labelBulan(k, false));

    let pelRows = (d.top_pelanggan || []).map((p, i) => `
        <tr><td>${i + 1}</td><td>${esc(p.nama)}</td><td class="num">${p.invoice}</td><td class="num">${rp(p.total)}</td></tr>`).join("");

    document.getElementById("report-isi").innerHTML = `
        <div class="rep-bar">
            <span>Diperbarui: ${esc(d.diperbarui)} WIB • bulan ${esc(labels[n - 1])} belum penuh (batang paling kanan, putus-putus)</span>
            <span style="display:flex;gap:8px;"><button class="btn btn-small" onclick="cetakReport()">🖨️ Cetak Report</button><button class="btn btn-small btn-gray" onclick="loadReport(true)">🔄 Muat ulang</button></span>
        </div>

        <div class="kpi-grid">${kpiReportHTML(d)}</div>

        <div class="rep-box">
            <h4>💰 Total Penjualan per Bulan (Rp)</h4>
            ${barChartSVG(labels, rp13, { fmt: kompak, tip: v => rp(v) })}
        </div>

        <h3 style="margin-top:28px;">📦 Jumlah Item Terjual per Barang per Bulan</h3>
        <div class="rep-controls">
            <label><input type="radio" name="rep-mode" value="jual" ${reportMode === "jual" ? "checked" : ""} onchange="setReportMode(this.value)"> Penjualan saja</label>
            <label><input type="radio" name="rep-mode" value="lain" ${reportMode === "lain" ? "checked" : ""} onchange="setReportMode(this.value)"> Pemakaian, rusak, retur (tanpa penjualan)</label>
            <select id="rep-urut" onchange="setReportUrut(this.value)">
                <option value="laris" ${reportUrut === "laris" ? "selected" : ""}>Urut: Terlaris (12 bln termasuk bulan ini)</option>
                <option value="restock" ${reportUrut === "restock" ? "selected" : ""}>Urut: Paling perlu restock</option>
                <option value="nama" ${reportUrut === "nama" ? "selected" : ""}>Urut: Nama A–Z</option>
            </select>
            <input type="text" id="rep-cari" placeholder="Cari barang..." value="${esc(reportCari)}" oninput="setReportCari(this.value)">
        </div>
        <div id="rep-grid" class="rep-grid"></div>

        <h3 style="margin-top:28px;">🏆 Top 10 Pelanggan (13 bulan, tipe Penjualan)</h3>
        <table>
            <thead><tr><th style="width:50px;">No</th><th>Pelanggan</th><th class="num">Invoice</th><th class="num">Total Penjualan</th></tr></thead>
            <tbody>${pelRows || '<tr><td colspan="4" style="text-align:center;">Belum ada data.</td></tr>'}</tbody>
        </table>
    `;
    renderBarangGrid();
}

function setReportMode(v) { reportMode = v; reportLimit = 60; renderBarangGrid(); }
function setReportUrut(v) { reportUrut = v; reportLimit = 60; renderBarangGrid(); }
function setReportCari(v) { reportCari = v; reportLimit = 60; renderBarangGrid(); }
function tampilSemuaBarang() { reportLimit = 100000; renderBarangGrid(); }

function kpiReportHTML(d) {
    let n = d.bulan.length;
    let rp13 = d.penjualan_rp;
    let labels = d.bulan.map(k => labelBulan(k, false));
    let ini = rp13[n - 1], lalu = rp13[n - 2];
    let total12 = rp13.slice(0, n - 1).reduce((x, y) => x + y, 0);   // 12 bulan PENUH, tanpa bulan berjalan
    let rata = total12 / (n - 1);
    return `
        <div class="kpi"><div class="kpi-label">Penjualan bulan berjalan (${esc(labels[n - 1])})</div><div class="kpi-val">${rp(ini)}</div><div class="kpi-sub">belum penuh • ${d.jumlah_invoice[n - 1]} invoice</div></div>
        <div class="kpi"><div class="kpi-label">Penjualan bulan lalu (${esc(labels[n - 2])})</div><div class="kpi-val">${rp(lalu)}</div><div class="kpi-sub">${d.jumlah_invoice[n - 2]} invoice</div></div>
        <div class="kpi"><div class="kpi-label">Rata-rata per bulan (12 bln penuh)</div><div class="kpi-val">${rp(Math.round(rata))}</div><div class="kpi-sub">${esc(labels[0])} – ${esc(labels[n - 2])}</div></div>
        <div class="kpi"><div class="kpi-label">Total 12 bulan penuh</div><div class="kpi-val">${rp(total12)}</div><div class="kpi-sub">${esc(labels[0])} – ${esc(labels[n - 2])}, tidak termasuk bulan berjalan. Dengan bulan berjalan: ${rp(total12 + ini)}</div></div>`;
}

function badgeCover(x) {
    if (x.cover === null) {
        return x.b.stok > 0 ? '<span class="bdg abu">tidak ada penjualan 3 bln terakhir</span>' : '<span class="bdg abu">stok kosong</span>';
    }
    let t = (Math.round(x.cover * 10) / 10).toString().replace(".", ",");
    if (x.cover < 1) return `<span class="bdg merah">⚠️ cukup ±${t} bln, segera restock</span>`;
    if (x.cover < 2) return `<span class="bdg kuning">cukup ±${t} bln, siap-siap restock</span>`;
    return `<span class="bdg hijau">cukup ±${t} bln</span>`;
}

// daftar barang sesuai pilihan (mode, urutan, pencarian) - dipakai layar & cetak
function susunDaftarBarang() {
    let d = reportData;
    let n = d.bulan.length;
    let cari = reportCari.trim().toLowerCase();

    let list = d.barang.map(b => {
        let arr = reportMode === "jual" ? b.jual : b.lain;
        let total12 = 0;
        for (let i = Math.max(0, n - 12); i < n; i++) total12 += arr[i]; // 12 bulan terakhir, termasuk bulan berjalan
        let avg3 = (arr[n - 2] + arr[n - 3] + arr[n - 4]) / 3;                   // 3 bulan penuh terakhir
        let avgJual = (b.jual[n - 2] + b.jual[n - 3] + b.jual[n - 4]) / 3;       // perkiraan stok cukup SELALU dari penjualan
        return { b: b, arr: arr, total12: total12, ini: arr[n - 1], avg3: avg3, cover: avgJual > 0 ? b.stok / avgJual : null };
    }).filter(x => !cari || String(x.b.nama).toLowerCase().indexOf(cari) >= 0 || String(x.b.sku).toLowerCase().indexOf(cari) >= 0);

    if (reportUrut === "nama") {
        list.sort((p, q) => String(p.b.nama).localeCompare(String(q.b.nama)));
    } else if (reportUrut === "restock") {
        list.sort((p, q) => (p.cover === null ? 1e9 : p.cover) - (q.cover === null ? 1e9 : q.cover));
    } else {
        list.sort((p, q) => (q.total12 - p.total12) || (q.ini - p.ini) || String(p.b.nama).localeCompare(String(q.b.nama)));
    }
    return list;
}

function kartuBarangHTML(x) {
    let d = reportData;
    let labelPendek = d.bulan.map(k => labelBulan(k, true));
    let labelPenuh = d.bulan.map(k => labelBulan(k, false));
    // badge "stok cukup" hanya relevan untuk mode penjualan
    let badge = reportMode === "jual" ? "&nbsp; " + badgeCover(x) : "";
    return `
        <div class="rep-card">
            <div class="rep-card-head"><strong>${esc(x.b.nama)}</strong><span class="rep-unit">${esc(x.b.satuan)}</span></div>
            ${barChartSVG(labelPendek, x.arr, { mini: true, fmt: kompak, judulLabel: labelPenuh, tip: v => kompak(v) + " " + x.b.satuan })}
            <div class="rep-stat">Total 12 bln termasuk bulan ini: <b>${kompak(x.total12)}</b> • Bulan ini: <b>${kompak(x.ini)}</b> • Rata-rata 3 bln: <b>${kompak(x.avg3)}</b>/bln</div>
            <div class="rep-stat">Stok sekarang: <b>${kompak(x.b.stok)}</b> ${esc(x.b.satuan)}${badge}</div>
        </div>`;
}

function renderBarangGrid() {
    let d = reportData;
    let grid = document.getElementById("rep-grid");
    if (!d || !grid) return;

    let list = susunDaftarBarang();
    if (list.length === 0) {
        grid.innerHTML = '<div class="report-loading" style="grid-column:1/-1;">Tidak ada barang yang cocok.</div>';
        return;
    }
    let tampil = list.slice(0, reportLimit);
    grid.innerHTML = tampil.map(kartuBarangHTML).join("");
    if (list.length > tampil.length) {
        grid.innerHTML += `<div style="grid-column:1/-1;text-align:center;"><button class="btn btn-small" onclick="tampilSemuaBarang()">Tampilkan semua (${list.length} barang)</button></div>`;
    }
}

// ---------- cetak report ----------
function htmlReportCetak() {
    let d = reportData;
    let n = d.bulan.length;
    let labels = d.bulan.map(k => labelBulan(k, false));
    let list = susunDaftarBarang();
    let modeTxt = reportMode === "jual" ? "Penjualan saja" : "Pemakaian, rusak, retur (tanpa penjualan)";
    let urutTxt = { laris: "Terlaris (12 bln termasuk bulan ini)", restock: "Paling perlu restock", nama: "Nama A–Z" }[reportUrut] || "";
    let cariTxt = reportCari.trim() ? " • Pencarian: \"" + esc(reportCari.trim()) + "\"" : "";

    let barisBulan = d.bulan.map((k, i) => `
        <tr><td>${esc(labels[i])}${i === n - 1 ? " (berjalan)" : ""}</td><td class="num">${rp(d.penjualan_rp[i])}</td><td class="num">${d.jumlah_invoice[i]}</td></tr>`).join("");
    let barisPel = (d.top_pelanggan || []).map((p, i) => `
        <tr><td>${i + 1}</td><td>${esc(p.nama)}</td><td class="num">${p.invoice}</td><td class="num">${rp(p.total)}</td></tr>`).join("");

    return `
        <div class="rp-doc">
            <div class="rp-head">
                <div><h1>${esc(NAMA_TOKO)}</h1><div class="sub">Laporan Penjualan &amp; Planning Stok</div></div>
                <div class="rp-meta">Dicetak: ${esc(tglCetak(hariIniWIB()))}<br>Data diperbarui: ${esc(d.diperbarui)} WIB</div>
            </div>

            <div class="kpi-grid">${kpiReportHTML(d)}</div>

            <h2>Total Penjualan per Bulan (Rp)</h2>
            ${barChartSVG(labels, d.penjualan_rp, { fmt: kompak, tip: v => rp(v), w: 720, h: 300, fs: 12 })}
            <div class="rp-info">Batang paling kanan = bulan berjalan (belum penuh). Hanya tipe Penjualan.</div>
            <table>
                <thead><tr><th>Bulan</th><th class="num">Total Penjualan</th><th class="num">Jumlah Invoice</th></tr></thead>
                <tbody>${barisBulan}</tbody>
            </table>

            <h2 class="baru-halaman">Jumlah Item per Barang per Bulan</h2>
            <div class="rp-info">Tampilan: <b>${esc(modeTxt)}</b> • Urut: ${esc(urutTxt)}${cariTxt} • ${list.length} barang</div>
            <div class="rep-grid">${list.map(kartuBarangHTML).join("") || "Tidak ada barang yang cocok."}</div>

            <h2>Top 10 Pelanggan (13 bulan, tipe Penjualan)</h2>
            <table>
                <thead><tr><th style="width:40px;">No</th><th>Pelanggan</th><th class="num">Invoice</th><th class="num">Total Penjualan</th></tr></thead>
                <tbody>${barisPel || '<tr><td colspan="4" style="text-align:center;">Belum ada data.</td></tr>'}</tbody>
            </table>
        </div>`;
}

function cetakReport() {
    if (!reportData) { alert("Report belum dimuat."); return; }
    document.getElementById("invoice-isi").innerHTML = htmlReportCetak();
    document.title = "Report Penjualan " + hariIniWIB();
    document.getElementById("modal-invoice").style.display = "block";
}

function siapkanPilihanBulanan() {
    let pilih = document.getElementById("bulanan-bulan");
    if (pilih.options.length) return;
    const nama = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    pilih.innerHTML = nama.map((n, i) => `<option value="${i + 1}">${n}</option>`).join("");
    let kini = hariIniWIB().split("-");
    pilih.value = String(Number(kini[1]));
    document.getElementById("bulanan-tahun").value = kini[0];
    document.getElementById("tahunan-tahun").value = kini[0];
}

async function loadReportBulanan() {
    siapkanPilihanBulanan();
    let bulan = Number(document.getElementById("bulanan-bulan").value);
    let tahun = Number(document.getElementById("bulanan-tahun").value);
    let box = document.getElementById("bulanan-isi");
    reportBulananData = null;
    document.getElementById("btn-cetak-bulanan").disabled = true;
    box.textContent = "Menghitung laporan bulanan...";
    try {
        let res = await kirimPost({ aksi: "report_bulanan", bulan, tahun });
        if (!sesi) return;
        if (res.status !== "success") { box.textContent = res.message || "Gagal memuat laporan."; return; }
        if (!res.pembelian) { box.textContent = "Server belum memuat laporan pembelian. Pasang build terbaru."; return; }
        reportBulananData = res;
        box.innerHTML = htmlReportBulanan(res);
        document.getElementById("btn-cetak-bulanan").disabled = false;
    } catch (e) { box.textContent = "Gagal terhubung ke server."; }
}

function htmlReportBulanan(d) {
    let nama = tglCetak(d.bulan + "-01").replace(/^1 /, "");
    let p = d.pembelian;
    let barisBarang = d.barang.map((b, i) => `<tr><td>${i + 1}</td><td>${esc(b.sku)}</td><td>${esc(b.nama)}</td><td class="num">${b.jumlah}</td><td>${esc(b.satuan)}</td><td class="num">${rp(b.total)}</td></tr>`).join("");
    let barisPelanggan = d.pelanggan.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.nama)}</td><td class="num">${p.invoice}</td><td class="num">${rp(p.total)}</td></tr>`).join("");
    let barisInvoice = d.invoice.map((v, i) => `<tr><td>${i + 1}</td><td>${esc(tglCetak(v.tanggal))}</td><td>${esc(v.no_invoice)}</td><td>${esc(v.pelanggan)}</td><td class="num">${v.jumlah_item}</td><td class="num">${rp(v.total)}</td></tr>`).join("");
    let barisBeli = p.barang.map((b, i) => `<tr><td>${i + 1}</td><td>${esc(b.sku)}</td><td>${esc(b.nama)}</td><td class="num">${b.jumlah}</td><td>${esc(b.satuan)}</td><td class="num">${rp(b.total)}</td></tr>`).join("");
    let barisPemasok = p.pemasok.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.nama)}</td><td class="num">${s.invoice}</td><td class="num">${rp(s.total)}</td></tr>`).join("");
    let barisInvBeli = p.invoice.map((v, i) => `<tr><td>${i + 1}</td><td>${esc(tglCetak(v.tanggal))}</td><td>${esc(v.no_invoice)}</td><td>${esc(v.supplier)}</td><td class="num">${v.jumlah_item}</td><td class="num">${rp(v.total)}</td></tr>`).join("");
    return `<div class="rp-doc"><section class="rp-bagian"><div class="rp-head"><div><h1>${esc(NAMA_TOKO)}</h1><div class="sub">Laporan Penjualan Bulanan — ${esc(nama)}</div></div><div class="rp-meta">Data diperbarui: ${esc(d.diperbarui)} WIB</div></div>
      ${d.berjalan ? '<p class="rp-info">Bulan berjalan: data sampai saat laporan dibuat.</p>' : ''}
      <h2>Penjualan</h2>
      <table><tbody><tr><th>Total penjualan</th><td class="num">${rp(d.total)}</td><th>Jumlah invoice</th><td class="num">${d.jumlah_invoice}</td></tr>
      <tr><th>Jumlah pembeli</th><td class="num">${d.jumlah_pelanggan}</td><th>Rata-rata per invoice</th><td class="num">${rp(d.rata_invoice)}</td></tr>
      <tr><th>Jumlah barang terjual</th><td class="num">${d.jumlah_barang}</td><th>Jenis barang terjual</th><td class="num">${d.jenis_barang}</td></tr></tbody></table>
      <h2>Barang terjual</h2><table><thead><tr><th>No</th><th>SKU</th><th>Barang</th><th class="num">Jumlah</th><th>Satuan</th><th class="num">Nilai</th></tr></thead><tbody>${barisBarang || '<tr><td colspan="6">Tidak ada penjualan.</td></tr>'}</tbody></table>
      <h2>Pembeli</h2><table><thead><tr><th>No</th><th>Pembeli</th><th class="num">Invoice</th><th class="num">Total</th></tr></thead><tbody>${barisPelanggan || '<tr><td colspan="4">Tidak ada penjualan.</td></tr>'}</tbody></table>
      <h2>Daftar invoice penjualan</h2><table><thead><tr><th>No</th><th>Tanggal</th><th>Nomor invoice</th><th>Pembeli</th><th class="num">Jumlah barang</th><th class="num">Total</th></tr></thead><tbody>${barisInvoice || '<tr><td colspan="6">Tidak ada penjualan.</td></tr>'}</tbody></table>
      <p class="rp-info">Hanya invoice penjualan aktif, termasuk yang belum dibayar. Periode memakai tanggal invoice.</p>
      </section><section class="rp-bagian rp-halaman-baru"><div class="rp-head"><div><h1>${esc(NAMA_TOKO)}</h1><div class="sub">Laporan Pembelian Bulanan — ${esc(nama)}</div></div><div class="rp-meta">Data diperbarui: ${esc(d.diperbarui)} WIB</div></div>
      ${d.berjalan ? '<p class="rp-info">Bulan berjalan: data sampai saat laporan dibuat.</p>' : ''}
      <h2>Pembelian</h2>
      <table><tbody><tr><th>Total pembelian</th><td class="num">${rp(p.total)}</td><th>Jumlah invoice</th><td class="num">${p.jumlah_invoice}</td></tr>
      <tr><th>Jumlah pemasok</th><td class="num">${p.jumlah_pemasok}</td><th>Jumlah barang dibeli</th><td class="num">${p.jumlah_barang}</td></tr>
      <tr><th>Jenis barang dibeli</th><td class="num">${p.jenis_barang}</td><td colspan="2"></td></tr></tbody></table>
      <h2>Barang dibeli</h2><table><thead><tr><th>No</th><th>SKU</th><th>Barang</th><th class="num">Jumlah</th><th>Satuan</th><th class="num">Nilai</th></tr></thead><tbody>${barisBeli || '<tr><td colspan="6">Tidak ada pembelian.</td></tr>'}</tbody></table>
      <h2>Pemasok</h2><table><thead><tr><th>No</th><th>Pemasok</th><th class="num">Invoice</th><th class="num">Total</th></tr></thead><tbody>${barisPemasok || '<tr><td colspan="4">Tidak ada pembelian.</td></tr>'}</tbody></table>
      <h2>Daftar invoice pembelian</h2><table><thead><tr><th>No</th><th>Tanggal</th><th>Nomor invoice</th><th>Pemasok</th><th class="num">Jumlah barang</th><th class="num">Total</th></tr></thead><tbody>${barisInvBeli || '<tr><td colspan="6">Tidak ada pembelian.</td></tr>'}</tbody></table>
      <p class="rp-info">Pembelian mencakup arsip lama${p.termasuk_stok_awal ? ', termasuk stok awal' : ''}; transaksi yang juga tercatat di invoice baru dihitung sekali. ${p.tanggal_pengganti ? 'Jika tanggal invoice pembelian kosong, dipakai tanggal input/arsip. ' : ''}Nilai penjualan dikurangi pembelian bukan laba.</p></section>${htmlKeuanganBulanan(d, nama)}</div>`;
}

function htmlKeuanganBulanan(d, nama) {
    let k = d.keuangan;
    if (!k || k.status !== "success") return "";
    return `<section class="rp-bagian rp-halaman-baru"><div class="rp-head"><div><h1>${esc(NAMA_TOKO)}</h1><div class="sub">Biaya &amp; Keuntungan Bulanan — ${esc(nama)}</div></div><div class="rp-meta">Dibuat: ${esc(d.diperbarui)} WIB</div></div>
      <h2>Biaya &amp; Keuntungan</h2><table><tbody>
      <tr><th>Penjualan</th><td class="num">${rp(k.penjualan)}</td></tr>
      <tr><th>HPP barang terjual</th><td class="num">${rp(k.hpp)}</td></tr>
      <tr><th>Laba kotor</th><td class="num">${rp(k.laba_kotor)}</td></tr>
      <tr><th>Gaji</th><td class="num">${rp(k.gaji)}</td></tr>
      <tr><th>Biaya operasional</th><td class="num">${rp(k.biaya_lain)}</td></tr>
      <tr><th>Keuntungan setelah biaya tercatat</th><td class="num"><b>${rp(k.laba_setelah_biaya_tercatat)}</b></td></tr>
      </tbody></table><p class="rp-info">Penjualan dan HPP mengikuti tanggal invoice; gaji dan biaya mengikuti tanggal bayar. Pembelian stok serta pelunasan hutang tidak dikurangkan lagi dari keuntungan.</p></section>`;
}

function cetakReportBulanan() {
    if (!reportBulananData) return;
    document.getElementById("invoice-isi").innerHTML = htmlReportBulanan(reportBulananData);
    document.title = "Laporan Bulanan " + reportBulananData.bulan;
    document.getElementById("modal-invoice").style.display = "block";
}

async function loadReportTahunan() {
    let tahun = Number(document.getElementById("tahunan-tahun").value);
    let box = document.getElementById("tahunan-isi");
    reportTahunanData = null;
    document.getElementById("btn-cetak-tahunan").disabled = true;
    box.textContent = "Menghitung laporan tahunan...";
    try {
        let res = await kirimPost({ aksi: "report_tahunan", tahun });
        if (!sesi) return;
        if (res.status !== "success") { box.textContent = res.message || "Gagal memuat laporan."; return; }
        reportTahunanData = res;
        box.innerHTML = htmlReportTahunan(res);
        document.getElementById("btn-cetak-tahunan").disabled = false;
    } catch (e) { box.textContent = "Gagal terhubung ke server."; }
}

function htmlReportTahunan(d) {
    let j = d.penjualan, p = d.pembelian;
    let barisJual = j.bulanan.map((m, i) => {
        if (i >= d.bulan_sampai) return `<tr><td>${esc(BLN[i])}</td><td colspan="3">Belum berjalan</td></tr>`;
        let bulan = BLN[i] + (d.tahun_berjalan && i === d.bulan_sampai - 1 ? " (berjalan)" : "");
        return `<tr><td>${esc(bulan)}</td><td class="num">${rp(m.total)}</td><td class="num">${m.invoice}</td><td class="num">${m.jumlah_barang}</td></tr>`;
    }).join("");
    let barisBeli = p.bulanan.map((m, i) => {
        if (i >= d.bulan_sampai) return `<tr><td>${esc(BLN[i])}</td><td colspan="2">Belum berjalan</td></tr>`;
        let bulan = BLN[i] + (d.tahun_berjalan && i === d.bulan_sampai - 1 ? " (berjalan)" : "");
        return `<tr><td>${esc(bulan)}</td><td class="num">${rp(m.total)}</td><td class="num">${m.invoice}</td></tr>`;
    }).join("");
    let topBarang = j.top_barang.map((b, i) => `<tr><td>${i + 1}</td><td>${esc(b.nama)}</td><td class="num">${b.jumlah}</td></tr>`).join("");
    let topPelanggan = j.top_pelanggan.map((v, i) => `<tr><td>${i + 1}</td><td>${esc(v.nama)}</td><td class="num">${rp(v.total)}</td></tr>`).join("");
    let cakupan = d.tahun_berjalan ? `Tahun ${d.tahun} berjalan: data sampai ${esc(tglCetak(d.tanggal_sampai))} WIB. Bulan sesudahnya belum berjalan.` :
        `Data tahun ${d.tahun} menurut transaksi yang tercatat sampai ${esc(d.diperbarui)} WIB.`;
    return `<div class="rp-doc"><section class="rp-bagian"><div class="rp-head"><div><h1>${esc(NAMA_TOKO)}</h1><div class="sub">Laporan Penjualan Tahunan — ${d.tahun}</div></div><div class="rp-meta">Dibuat: ${esc(d.diperbarui)} WIB</div></div>
      <p class="rp-info">${cakupan} Angka 0 berarti tidak ada transaksi yang tercatat; data sebelum sistem aktif mungkin belum lengkap.</p>
      <table><thead><tr><th>Bulan</th><th class="num">Penjualan</th><th class="num">Invoice jual</th><th class="num">Barang terjual</th></tr></thead>
      <tbody>${barisJual}<tr><th>Total tercatat</th><th class="num">${rp(j.total)}</th><th class="num">${j.jumlah_invoice}</th><th class="num">${j.jumlah_barang}</th></tr></tbody></table>
      <p><b>Customer yang berbelanja: ${j.jumlah_pelanggan}</b></p>
      <h2>Top 10 barang terjual</h2><table><thead><tr><th>No</th><th>Barang</th><th class="num">Jumlah</th></tr></thead><tbody>${topBarang || '<tr><td colspan="3">Belum ada penjualan.</td></tr>'}</tbody></table>
      <h2>Top 5 customer</h2><table><thead><tr><th>No</th><th>Customer</th><th class="num">Total belanja</th></tr></thead><tbody>${topPelanggan || '<tr><td colspan="3">Belum ada penjualan.</td></tr>'}</tbody></table>
      <p class="rp-info">Penjualan hanya tipe Penjualan aktif. Periode memakai tanggal invoice.</p>
      </section><section class="rp-bagian rp-halaman-baru"><div class="rp-head"><div><h1>${esc(NAMA_TOKO)}</h1><div class="sub">Laporan Pembelian Tahunan — ${d.tahun}</div></div><div class="rp-meta">Dibuat: ${esc(d.diperbarui)} WIB</div></div>
      <p class="rp-info">${cakupan} Angka 0 berarti tidak ada transaksi yang tercatat; data sebelum sistem aktif mungkin belum lengkap.</p>
      <table><thead><tr><th>Bulan</th><th class="num">Pembelian</th><th class="num">Invoice beli</th></tr></thead>
      <tbody>${barisBeli}<tr><th>Total tercatat</th><th class="num">${rp(p.total)}</th><th class="num">${p.jumlah_invoice}</th></tr></tbody></table>
      <p class="rp-info">Pembelian termasuk ${p.termasuk_stok_awal ? 'stok awal dari arsip dan ' : ''}invoice masuk aktif; baris arsip yang juga ada di invoice baru dihitung sekali. Periode memakai tanggal invoice${p.tanggal_pengganti ? ', atau tanggal input/arsip jika tanggal invoice pembelian kosong' : ''}. Selisih penjualan dan pembelian bukan laba.</p></section>${htmlKeuanganTahunan(d, cakupan)}</div>`;
}

function htmlKeuanganTahunan(d, cakupan) {
    let k = d.keuangan;
    if (!k || !k.bulanan || !k.total) return "";
    let baris = k.bulanan.map((m, i) => {
        if (i >= d.bulan_sampai) return `<tr><td>${esc(BLN[i])}</td><td colspan="5">Belum berjalan</td></tr>`;
        return `<tr><td>${esc(BLN[i])}</td><td class="num">${rp(m.penjualan)}</td><td class="num">${rp(m.hpp)}</td>
          <td class="num">${rp(m.gaji)}</td><td class="num">${rp(m.biaya_lain)}</td><td class="num">${rp(m.laba_setelah_biaya_tercatat)}</td></tr>`;
    }).join("");
    return `<section class="rp-bagian rp-halaman-baru"><div class="rp-head"><div><h1>${esc(NAMA_TOKO)}</h1><div class="sub">Biaya &amp; Keuntungan Tahunan — ${d.tahun}</div></div><div class="rp-meta">Dibuat: ${esc(d.diperbarui)} WIB</div></div>
      <p class="rp-info">${cakupan}</p><div style="overflow-x:auto"><table><thead><tr><th>Bulan</th><th class="num">Penjualan</th><th class="num">HPP</th><th class="num">Gaji</th><th class="num">Biaya</th><th class="num">Keuntungan</th></tr></thead>
      <tbody>${baris}<tr><th>Total tercatat</th><th class="num">${rp(k.total.penjualan)}</th><th class="num">${rp(k.total.hpp)}</th>
      <th class="num">${rp(k.total.gaji)}</th><th class="num">${rp(k.total.biaya_lain)}</th><th class="num">${rp(k.total.laba_setelah_biaya_tercatat)}</th></tr></tbody></table></div>
      <p class="rp-info">Keuntungan = penjualan − HPP − gaji − biaya operasional. Penjualan/HPP memakai tanggal invoice; gaji/biaya memakai tanggal bayar.</p></section>`;
}

function cetakReportTahunan() {
    if (!reportTahunanData) return;
    document.getElementById("invoice-isi").innerHTML = htmlReportTahunan(reportTahunanData);
    document.title = "Laporan Tahunan " + reportTahunanData.tahun;
    document.getElementById("modal-invoice").style.display = "block";
}
