// Tiga bagian Keuangan; semua aksi diperiksa lagi oleh server lewat Menu_Keuangan.
FILE_VERSI["keuangan"] = "v11";
let subKeuangan = "tagihan";
let hutangData = null, pegawaiData = null, gajiData = null, biayaData = null;
let pegawaiEditId = "", pegawaiDilihat = "", hutangDipilih = "";
let pendingHutang = { sig: "", id: "" }, pendingPegawai = { sig: "", id: "" };
let pendingStatusPegawai = { sig: "", id: "" }, pendingCashbon = { sig: "", id: "" };
let pendingGaji = { sig: "", id: "" }, pendingBiaya = { sig: "", id: "" };

function resetKeuangan() {
    subKeuangan = "tagihan";
    hutangData = pegawaiData = gajiData = biayaData = null;
    pegawaiEditId = pegawaiDilihat = hutangDipilih = "";
    ["hutang-isi", "gaji-biaya-isi", "pegawai-isi"].forEach(id => {
        let el = document.getElementById(id); if (el) el.innerHTML = "";
    });
}

function bukaSubKeuangan(id) {
    if (!["tagihan", "biaya", "pegawai"].includes(id)) return;
    subKeuangan = id;
    ["tagihan", "biaya", "pegawai"].forEach(n => {
        document.getElementById("keu-btn-" + n).classList.toggle("active", n === id);
        document.getElementById("keu-panel-" + n).hidden = n !== id;
    });
    if (id === "tagihan") { loadPiutang(); loadHutang(); }
    if (id === "biaya") renderBiaya();
    if (id === "pegawai") loadPegawai();
}

async function aksiKeuangan(payload, pending, pesanId, sukses) {
    let btn = document.querySelector("#" + pesanId + "-form button[type=submit]");
    if (btn) btn.disabled = true;
    try {
        let res = await kirimAman(payload, pending);
        if (!sesi) return;
        if (res.status !== "success") { showStatus(res.message || "Gagal menyimpan.", "error", 0); return; }
        pending.sig = ""; pending.id = "";
        showStatus(res.message || "Tersimpan.", "success");
        await sukses(res);
    } catch (e) { showStatus(pesanKoneksi(e), "error", 0); }
    finally { if (btn) btn.disabled = false; }
}

// ---------- Piutang & Hutang ----------
async function loadHutang() {
    let box = document.getElementById("hutang-isi"); box.textContent = "Memuat hutang...";
    try {
        let res = await kirimPost({ aksi: "hutang_daftar" });
        if (!sesi) return;
        if (res.status !== "success") { box.textContent = res.message || "Gagal memuat hutang."; return; }
        hutangData = res; renderHutang();
    } catch (e) { box.textContent = "Gagal terhubung ke server."; }
}

function renderHutang() {
    let d = hutangData, rows = d.hutang.map((h, i) => `<tr><td>${esc(h.nomor_supplier)}</td><td>${esc(tglCetak(h.tanggal))}</td>
      <td>${esc(h.supplier)}</td><td class="num">${rp(h.total)}</td><td>${esc(tglCetak(h.jatuh_tempo))}</td>
      <td>${h.terlambat ? '<span class="bdg merah">Terlambat</span>' : 'Belum jatuh tempo'}</td>
      <td><button class="btn btn-small" onclick="bukaBayarHutang(${i})">Catat pelunasan</button></td></tr>`).join("");
    document.getElementById("hutang-isi").innerHTML = `<div class="rep-bar"><span>${d.hutang.length} invoice belum lunas • Total hutang: <b>${rp(d.total)}</b> • Terlambat: <b>${rp(d.total_terlambat)}</b></span><button class="btn btn-small btn-gray" onclick="loadHutang()">Muat ulang</button></div>
      <div style="overflow-x:auto"><table><thead><tr><th>Invoice supplier</th><th>Tanggal</th><th>Supplier</th><th class="num">Total</th><th>Jatuh tempo</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${rows || '<tr><td colspan="7">Tidak ada hutang yang belum lunas.</td></tr>'}</tbody></table></div>
      <form id="hutang-form" class="form-card" style="display:none;margin-top:16px;max-width:520px" onsubmit="simpanHutang(event)">
        <h4 id="hutang-judul">Catat pelunasan</h4><div class="form-group"><label>Tanggal bayar</label><input id="hutang-tanggal" type="date" required></div>
        <p>Pelunasan dilakukan sekaligus sesuai total invoice.</p><button type="submit" class="btn">Simpan pelunasan</button>
        <button type="button" class="btn btn-gray" onclick="document.getElementById('hutang-form').style.display='none'">Tutup</button></form>`;
}

function bukaBayarHutang(i) {
    let h = hutangData && hutangData.hutang[i]; if (!h) return;
    hutangDipilih = h.id_masuk;
    document.getElementById("hutang-judul").textContent = "Lunasi " + h.nomor_supplier + " — " + rp(h.total);
    document.getElementById("hutang-tanggal").value = hariIniWIB();
    document.getElementById("hutang-tanggal").min = h.tanggal;
    document.getElementById("hutang-tanggal").max = hariIniWIB();
    document.getElementById("hutang-form").style.display = "block";
}

async function simpanHutang(e) {
    e.preventDefault(); if (!hutangDipilih) return;
    await aksiKeuangan({ aksi: "hutang_bayar", id_masuk: hutangDipilih,
        tanggal_bayar: document.getElementById("hutang-tanggal").value }, pendingHutang, "hutang",
    async () => { hutangDipilih = ""; await loadHutang(); });
}

// ---------- Pegawai & Cashbon ----------
async function loadPegawai() {
    let box = document.getElementById("pegawai-isi"); box.textContent = "Memuat pegawai...";
    try {
        let res = await kirimPost({ aksi: "pegawai_daftar" });
        if (!sesi) return;
        if (res.status !== "success") { box.textContent = res.message || "Gagal memuat pegawai."; return; }
        pegawaiData = res; gajiData = null; renderPegawai();
    } catch (e) { box.textContent = "Gagal terhubung ke server."; }
}

function opsiPegawai(aktifSaja) {
    return '<option value="">Pilih pegawai</option>' + ((pegawaiData && pegawaiData.pegawai) || [])
      .filter(p => !aktifSaja || p.aktif).map(p => `<option value="${esc(p.id)}">${esc(p.nama)} (${esc(p.id.slice(0, 12))})</option>`).join("");
}

function renderPegawai() {
    let d = pegawaiData, rows = d.pegawai.map((p, i) => `<tr class="${p.aktif ? '' : 'baris-nonaktif'}">
      <td>${esc(p.nama)}</td><td>${esc(p.hp || '—')}</td><td>${p.aktif ? 'Aktif' : 'Tidak aktif'}</td>
      <td class="num">${rp(p.saldo_cashbon)}</td><td><button class="btn btn-small" onclick="lihatPegawai(${i})">Riwayat</button>
      <button class="btn btn-small btn-gray" onclick="ubahPegawai(${i})">Ubah</button>
      <button class="btn btn-small ${p.aktif ? 'btn-danger' : 'btn-success'}" onclick="bukaStatusPegawai(${i})">${p.aktif ? 'Berhenti' : 'Masuk kembali'}</button></td></tr>`).join("");
    document.getElementById("pegawai-isi").innerHTML = `<p class="catatan-kecil">Data pegawai terpisah dari akun login. Nama wajib; data pribadi lain boleh kosong. Pegawai yang masuk kembali memakai ID yang sama.</p>
      <button class="btn btn-small" onclick="pegawaiBaru()">Tambah pegawai</button>
      <div style="overflow-x:auto;margin-top:14px"><table><thead><tr><th>Nama</th><th>HP</th><th>Status</th><th class="num">Saldo cashbon</th><th>Aksi</th></tr></thead><tbody>${rows || '<tr><td colspan="5">Belum ada pegawai.</td></tr>'}</tbody></table></div>
      <form id="pegawai-form" class="form-card" style="display:none;margin-top:16px" onsubmit="simpanPegawaiWeb(event)">
        <h4 id="pegawai-form-judul">Tambah pegawai</h4>
        <div class="invoice-header">
          <div class="form-group"><label>ID KTP (boleh kosong)</label><input id="pegawai-ktp" type="text" inputmode="numeric" maxlength="40"></div>
          <div class="form-group"><label>Nama *</label><input id="pegawai-nama" maxlength="150" required></div>
          <div class="form-group"><label>HP</label><input id="pegawai-hp" type="tel" maxlength="50"></div>
          <div class="form-group"><label>Alamat</label><input id="pegawai-alamat" maxlength="500"></div>
          <div class="form-group"><label>Tempat lahir</label><input id="pegawai-tempat-lahir" maxlength="100"></div>
          <div class="form-group"><label>Tanggal lahir</label><input id="pegawai-tanggal-lahir" type="date"></div>
          <div class="form-group"><label>Nomor keluarga yang bisa dihubungi</label><input id="pegawai-keluarga" type="tel" maxlength="100"></div>
          <div class="form-group" id="pegawai-mulai-wrap"><label>Tanggal mulai bekerja (boleh kosong)</label><input id="pegawai-mulai" type="date"></div>
        </div><button type="submit" class="btn">Simpan pegawai</button>
        <button type="button" class="btn btn-gray" onclick="document.getElementById('pegawai-form').style.display='none'">Tutup</button></form>
      <form id="pegawai-status-form" class="form-card" style="display:none;margin-top:16px;max-width:500px" onsubmit="simpanStatusPegawai(event)">
        <h4 id="pegawai-status-judul"></h4><div class="form-group"><label id="pegawai-status-label">Tanggal</label><input id="pegawai-status-tanggal" type="date" required></div>
        <button type="submit" class="btn">Simpan status</button><button type="button" class="btn btn-gray" onclick="document.getElementById('pegawai-status-form').style.display='none'">Tutup</button></form>
      <h4 style="margin-top:24px">Cashbon pegawai</h4>
      <form id="cashbon-form" class="form-card" onsubmit="simpanCashbonWeb(event)">
        <div class="invoice-header"><div class="form-group"><label>Pegawai</label><select id="cashbon-pegawai" required>${opsiPegawai(false)}</select></div>
          <div class="form-group"><label>Aksi</label><select id="cashbon-jenis"><option value="Berikan">Berikan cashbon</option><option value="Kembali">Catat pengembalian tunai</option></select></div>
          <div class="form-group"><label>Tanggal</label><input id="cashbon-tanggal" type="date" required></div>
          <div class="form-group"><label>Nominal (Rp)</label><input id="cashbon-nominal" type="number" min="0.01" step="0.01" required></div>
          <div class="form-group"><label>Catatan</label><input id="cashbon-catatan" maxlength="300"></div></div>
        <button type="submit" class="btn">Simpan cashbon</button></form>
      <h4 style="margin-top:24px">Catat gaji</h4><form id="gaji-form" class="form-card" onsubmit="simpanGajiWeb(event)">
        <div class="invoice-header"><div class="form-group"><label>Pegawai</label><select id="gaji-pegawai" onchange="hitungGajiWeb()" required>${opsiPegawai(false)}</select></div>
          <div class="form-group"><label>Periode gaji</label><input id="gaji-periode" type="month" required></div>
          <div class="form-group"><label>Tanggal bayar</label><input id="gaji-tanggal" type="date" required></div>
          <div class="form-group"><label>Gaji total (Rp)</label><input id="gaji-total" type="number" min="0.01" step="0.01" oninput="hitungGajiWeb()" required></div>
          <div class="form-group"><label>Potongan cashbon (Rp)</label><input id="gaji-potongan" type="number" min="0" step="0.01" value="0" oninput="hitungGajiWeb()" required><small id="gaji-saldo"></small></div>
          <div class="form-group"><label>Uang gaji dibayar</label><strong id="gaji-dibayar">Rp 0</strong></div>
          <div class="form-group"><label>Metode pembayaran</label><select id="gaji-metode"><option>Tunai</option><option>Transfer</option><option>Lainnya</option></select></div>
          <div class="form-group"><label>Catatan</label><input id="gaji-catatan" maxlength="300"></div></div>
        <button type="submit" class="btn">Simpan gaji</button></form>
      <h4 style="margin-top:24px">Daftar gaji per bulan</h4>
      <div class="rep-controls"><label>Bulan dan tahun <input id="gaji-filter" type="month" onchange="filterKeuanganBerubah('gaji')"></label>
        <button type="button" class="btn btn-small" onclick="loadGajiDaftar()">Tampilkan</button>
        <button type="button" class="btn btn-small btn-gray" id="gaji-print" onclick="cetakGaji()" disabled>Print</button></div>
      <div id="gaji-daftar-isi" class="catatan-kecil">Pilih bulan dan tahun, lalu tekan Tampilkan.</div>
      <div id="pegawai-detail" style="margin-top:18px"></div>`;
    document.getElementById("cashbon-tanggal").value = hariIniWIB();
    document.getElementById("cashbon-tanggal").max = hariIniWIB();
    document.getElementById("gaji-tanggal").value = hariIniWIB();
    document.getElementById("gaji-tanggal").max = hariIniWIB();
    document.getElementById("gaji-periode").value = hariIniWIB().slice(0, 7);
    document.getElementById("gaji-filter").max = hariIniWIB().slice(0, 7);
    hitungGajiWeb();
    if (pegawaiDilihat) tampilDetailPegawai();
}

function pegawaiBaru() {
    pegawaiEditId = "";
    let f = document.getElementById("pegawai-form"); f.reset(); f.style.display = "block";
    document.getElementById("pegawai-form-judul").textContent = "Tambah pegawai";
    document.getElementById("pegawai-mulai-wrap").hidden = false;
    document.getElementById("pegawai-mulai").required = false;
    document.getElementById("pegawai-mulai").value = hariIniWIB();
    document.getElementById("pegawai-mulai").max = hariIniWIB();
    f.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function ubahPegawai(i) {
    let p = pegawaiData && pegawaiData.pegawai[i]; if (!p) return;
    pegawaiEditId = p.id;
    document.getElementById("pegawai-form-judul").textContent = "Ubah data " + p.nama;
    ["ktp", "nama", "hp", "alamat", "tempat-lahir", "tanggal-lahir", "keluarga"].forEach((k, n) => {
        document.getElementById("pegawai-" + k).value = [p.id_ktp, p.nama, p.hp, p.alamat, p.tempat_lahir, p.tanggal_lahir, p.nomor_keluarga][n];
    });
    document.getElementById("pegawai-mulai-wrap").hidden = true;
    document.getElementById("pegawai-mulai").required = false;
    document.getElementById("pegawai-form").style.display = "block";
    document.getElementById("pegawai-form").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function simpanPegawaiWeb(e) {
    e.preventDefault();
    let val = id => document.getElementById("pegawai-" + id).value;
    await aksiKeuangan({ aksi: "pegawai_simpan", id: pegawaiEditId, id_ktp: val("ktp"), nama: val("nama"),
        hp: val("hp"), alamat: val("alamat"), tempat_lahir: val("tempat-lahir"),
        tanggal_lahir: val("tanggal-lahir"), nomor_keluarga: val("keluarga"), tanggal_mulai: val("mulai") },
        pendingPegawai, "pegawai", async () => { pegawaiEditId = ""; await loadPegawai(); });
}

let pegawaiStatusId = "", pegawaiStatusAktif = false;
function bukaStatusPegawai(i) {
    let p = pegawaiData && pegawaiData.pegawai[i]; if (!p) return;
    pegawaiStatusId = p.id; pegawaiStatusAktif = !p.aktif;
    document.getElementById("pegawai-status-judul").textContent = (p.aktif ? "Catat berhenti: " : "Aktifkan kembali: ") + p.nama;
    document.getElementById("pegawai-status-label").textContent = p.aktif ? "Tanggal mulai berhenti" : "Tanggal mulai kembali";
    document.getElementById("pegawai-status-tanggal").value = hariIniWIB();
    document.getElementById("pegawai-status-tanggal").max = hariIniWIB();
    document.getElementById("pegawai-status-form").style.display = "block";
}
async function simpanStatusPegawai(e) {
    e.preventDefault();
    await aksiKeuangan({ aksi: "pegawai_status", id: pegawaiStatusId, aktif: pegawaiStatusAktif,
        tanggal: document.getElementById("pegawai-status-tanggal").value }, pendingStatusPegawai, "pegawai-status",
        async () => { await loadPegawai(); });
}

async function simpanCashbonWeb(e) {
    e.preventDefault();
    let id = k => document.getElementById("cashbon-" + k).value;
    await aksiKeuangan({ aksi: "cashbon_simpan", id_pegawai: id("pegawai"), jenis: id("jenis"),
        tanggal: id("tanggal"), nominal: Number(id("nominal")), catatan: id("catatan") },
        pendingCashbon, "cashbon", async () => { await loadPegawai(); });
}

function lihatPegawai(i) {
    let p = pegawaiData && pegawaiData.pegawai[i]; if (!p) return;
    pegawaiDilihat = p.id;
    tampilDetailPegawai();
}

function tampilDetailPegawai() {
    let p = pegawaiData && pegawaiData.pegawai.find(x => x.id === pegawaiDilihat);
    let box = document.getElementById("pegawai-detail"); if (!p || !box) return;
    let kerja = p.masa_kerja.map(m => `<li>${esc(tglCetak(m.mulai) || 'Tanggal mulai belum diketahui')} – ${m.berhenti ? esc(tglCetak(m.berhenti)) : 'sekarang'}</li>`).join("");
    let cash = p.riwayat_cashbon.map(c => `<tr><td>${esc(tglCetak(c.tanggal))}</td><td>${esc(c.jenis)}</td><td class="num">${rp(c.nominal)}</td><td>${esc(c.catatan)}</td></tr>`).join("");
    box.innerHTML = `<div class="form-card"><h4>Riwayat ${esc(p.nama)}</h4><p>ID pegawai: ${esc(p.id)} • ID KTP: ${esc(p.id_ktp || '—')}</p>
      <p>Alamat: ${esc(p.alamat || '—')} • Tempat/tanggal lahir: ${esc(p.tempat_lahir || '—')} / ${esc(tglCetak(p.tanggal_lahir) || '—')}</p>
      <p>Nomor keluarga: ${esc(p.nomor_keluarga || '—')}</p><h4>Masa kerja</h4><ul>${kerja || '<li>Belum ada</li>'}</ul>
      <h4>Cashbon • sisa ${rp(p.saldo_cashbon)}</h4><div style="overflow-x:auto"><table><thead><tr><th>Tanggal</th><th>Aksi</th><th class="num">Nominal</th><th>Catatan</th></tr></thead><tbody>${cash || '<tr><td colspan="4">Belum ada cashbon.</td></tr>'}</tbody></table></div></div>`;
}

// ---------- Gaji: hanya daftar bulan yang diminta ----------
function hitungGajiWeb() {
    let total = Number(document.getElementById("gaji-total").value) || 0;
    let potong = Number(document.getElementById("gaji-potongan").value) || 0;
    document.getElementById("gaji-dibayar").textContent = rp(total - potong);
    let id = document.getElementById("gaji-pegawai").value;
    let p = pegawaiData && pegawaiData.pegawai.find(x => x.id === id);
    document.getElementById("gaji-saldo").textContent = "Saldo cashbon: " + rp(p ? p.saldo_cashbon : 0);
}

function filterKeuanganBerubah(jenis) {
    if (jenis === "gaji") gajiData = null; else biayaData = null;
    document.getElementById(jenis + "-print").disabled = true;
    document.getElementById(jenis + "-daftar-isi").textContent = "Tekan Tampilkan untuk memuat bulan yang dipilih.";
}

async function loadGajiDaftar() {
    let periode = document.getElementById("gaji-filter").value;
    if (!periode) { showStatus("Pilih bulan dan tahun gaji dulu.", "error"); return; }
    let box = document.getElementById("gaji-daftar-isi");
    gajiData = null; document.getElementById("gaji-print").disabled = true;
    box.textContent = "Memuat gaji bulan terpilih...";
    try {
        let res = await kirimPost({ aksi: "gaji_daftar", periode: periode });
        if (!sesi || document.getElementById("gaji-filter").value !== periode) return;
        if (res.status !== "success") { box.textContent = res.message || "Gagal memuat gaji."; return; }
        gajiData = res; renderGajiDaftar();
    } catch (e) { box.textContent = "Gagal terhubung ke server."; }
}

function renderGajiDaftar() {
    let d = gajiData;
    let rows = d.gaji.map(g => `<tr><td>${esc(tglCetak(g.tanggal))}</td><td>${esc(g.periode)}</td><td>${esc(g.nama)}</td>
      <td class="num">${rp(g.total)}</td><td class="num">${rp(g.potongan)}</td><td class="num">${rp(g.dibayar)}</td><td>${esc(g.metode)}</td></tr>`).join("");
    document.getElementById("gaji-daftar-isi").innerHTML = `<p>${d.gaji.length} pembayaran gaji • Total gaji <b>${rp(d.total)}</b> • Potongan cashbon ${rp(d.total_potongan)} • Uang dibayar ${rp(d.total_dibayar)}</p>
      <div style="overflow-x:auto"><table><thead><tr><th>Tanggal bayar</th><th>Periode gaji</th><th>Pegawai</th><th class="num">Gaji total</th><th class="num">Potongan cashbon</th><th class="num">Dibayar</th><th>Metode</th></tr></thead><tbody>${rows || '<tr><td colspan="7">Tidak ada gaji pada bulan ini.</td></tr>'}</tbody></table></div>`;
    document.getElementById("gaji-print").disabled = false;
}

async function simpanGajiWeb(e) {
    e.preventDefault(); let v = k => document.getElementById("gaji-" + k).value;
    await aksiKeuangan({ aksi: "gaji_simpan", id_pegawai: v("pegawai"), periode: v("periode"),
        tanggal: v("tanggal"), total: Number(v("total")), potongan: Number(v("potongan")),
        metode: v("metode"), catatan: v("catatan") }, pendingGaji, "gaji",
        async () => { await loadPegawai(); });
}

// ---------- Biaya: form langsung siap, daftar hanya bulan yang diminta ----------
function renderBiaya() {
    biayaData = null;
    document.getElementById("gaji-biaya-isi").innerHTML = `<p class="catatan-kecil">Catat biaya operasional saat sudah dibayar. Pembelian stok tetap lewat Barang Masuk; cashbon dan gaji ada di Pegawai.</p>
      <div class="form-card"><h4>Catat biaya</h4><form id="biaya-form" onsubmit="simpanBiayaWeb(event)">
        <div class="invoice-header"><div class="form-group"><label>Tanggal bayar</label><input id="biaya-tanggal" type="date" required></div>
          <div class="form-group"><label>Kategori</label><input id="biaya-kategori" list="biaya-kategori-pilihan" maxlength="80" required><datalist id="biaya-kategori-pilihan"><option value="Sewa"><option value="Listrik"><option value="Air"><option value="Internet"><option value="Ongkir"><option value="Transport"><option value="Perlengkapan"><option value="Lainnya"></datalist></div>
          <div class="form-group"><label>Penerima</label><input id="biaya-penerima" maxlength="150" required></div>
          <div class="form-group"><label>Nominal (Rp)</label><input id="biaya-nominal" type="number" min="0.01" step="0.01" required></div>
          <div class="form-group"><label>Metode pembayaran</label><select id="biaya-metode"><option>Tunai</option><option>Transfer</option><option>Lainnya</option></select></div>
          <div class="form-group"><label>Keterangan</label><input id="biaya-keterangan" maxlength="500"></div></div>
        <button type="submit" class="btn">Simpan biaya</button></form></div>
      <h4 style="margin-top:24px">Daftar biaya per bulan</h4>
      <div class="rep-controls"><label>Bulan dan tahun <input id="biaya-filter" type="month" onchange="filterKeuanganBerubah('biaya')"></label>
        <button type="button" class="btn btn-small" onclick="loadBiayaDaftar()">Tampilkan</button>
        <button type="button" class="btn btn-small btn-gray" id="biaya-print" onclick="cetakBiaya()" disabled>Print</button></div>
      <div id="biaya-daftar-isi" class="catatan-kecil">Pilih bulan dan tahun, lalu tekan Tampilkan.</div>`;
    document.getElementById("biaya-tanggal").value = hariIniWIB();
    document.getElementById("biaya-tanggal").max = hariIniWIB();
    document.getElementById("biaya-filter").max = hariIniWIB().slice(0, 7);
}

async function loadBiayaDaftar() {
    let periode = document.getElementById("biaya-filter").value;
    if (!periode) { showStatus("Pilih bulan dan tahun biaya dulu.", "error"); return; }
    let box = document.getElementById("biaya-daftar-isi");
    biayaData = null; document.getElementById("biaya-print").disabled = true;
    box.textContent = "Memuat biaya bulan terpilih...";
    try {
        let res = await kirimPost({ aksi: "biaya_daftar", periode: periode });
        if (!sesi || document.getElementById("biaya-filter").value !== periode) return;
        if (res.status !== "success") { box.textContent = res.message || "Gagal memuat biaya."; return; }
        biayaData = res; renderBiayaDaftar();
    } catch (e) { box.textContent = "Gagal terhubung ke server."; }
}

function renderBiayaDaftar() {
    let d = biayaData;
    let rows = d.biaya.map(b => `<tr><td>${esc(tglCetak(b.tanggal))}</td><td>${esc(b.kategori)}</td><td>${esc(b.penerima)}</td>
      <td class="num">${rp(b.nominal)}</td><td>${esc(b.metode)}</td><td>${esc(b.keterangan)}</td></tr>`).join("");
    document.getElementById("biaya-daftar-isi").innerHTML = `<p>${d.biaya.length} biaya • Total <b>${rp(d.total)}</b></p>
      <div style="overflow-x:auto"><table><thead><tr><th>Tanggal bayar</th><th>Kategori</th><th>Penerima</th><th class="num">Nominal</th><th>Metode</th><th>Keterangan</th></tr></thead><tbody>${rows || '<tr><td colspan="6">Tidak ada biaya pada bulan ini.</td></tr>'}</tbody></table></div>`;
    document.getElementById("biaya-print").disabled = false;
}

async function simpanBiayaWeb(e) {
    e.preventDefault(); let v = k => document.getElementById("biaya-" + k).value;
    await aksiKeuangan({ aksi: "biaya_simpan", tanggal: v("tanggal"), kategori: v("kategori"),
        penerima: v("penerima"), nominal: Number(v("nominal")), metode: v("metode"),
        keterangan: v("keterangan") }, pendingBiaya, "biaya", async () => { renderBiaya(); });
}

function bukaCetakKeuangan(judul, periode, tabel) {
    let nama = tglCetak(periode + "-01").replace(/^1 /, "");
    document.getElementById("invoice-isi").innerHTML = `<div class="rp-doc"><section class="rp-bagian"><div class="rp-head"><div><h1>${esc(NAMA_TOKO)}</h1><div class="sub">${esc(judul)} — ${esc(nama)}</div></div><div class="rp-meta">Dibuat: ${esc(tglCetak(hariIniWIB()))}</div></div>${tabel}</section></div>`;
    document.title = judul + " " + periode;
    document.getElementById("modal-invoice").style.display = "block";
}

function cetakGaji() {
    if (!gajiData) return;
    let d = gajiData;
    let rows = d.gaji.map((g, i) => `<tr><td>${i + 1}</td><td>${esc(tglCetak(g.tanggal))}</td><td>${esc(g.periode)}</td><td>${esc(g.nama)}</td>
      <td class="num">${rp(g.total)}</td><td class="num">${rp(g.potongan)}</td><td class="num">${rp(g.dibayar)}</td><td>${esc(g.metode)}</td></tr>`).join("");
    bukaCetakKeuangan("Daftar Gaji", d.periode, `<table><thead><tr><th>No</th><th>Tanggal bayar</th><th>Periode</th><th>Pegawai</th><th class="num">Gaji total</th><th class="num">Potong cashbon</th><th class="num">Dibayar</th><th>Metode</th></tr></thead><tbody>${rows || '<tr><td colspan="8">Tidak ada gaji.</td></tr>'}
      <tr><th colspan="4">Total</th><th class="num">${rp(d.total)}</th><th class="num">${rp(d.total_potongan)}</th><th class="num">${rp(d.total_dibayar)}</th><th></th></tr></tbody></table>`);
}

function cetakBiaya() {
    if (!biayaData) return;
    let d = biayaData;
    let rows = d.biaya.map((b, i) => `<tr><td>${i + 1}</td><td>${esc(tglCetak(b.tanggal))}</td><td>${esc(b.kategori)}</td><td>${esc(b.penerima)}</td>
      <td>${esc(b.keterangan)}</td><td>${esc(b.metode)}</td><td class="num">${rp(b.nominal)}</td></tr>`).join("");
    bukaCetakKeuangan("Daftar Biaya", d.periode, `<table><thead><tr><th>No</th><th>Tanggal bayar</th><th>Kategori</th><th>Penerima</th><th>Keterangan</th><th>Metode</th><th class="num">Nominal</th></tr></thead><tbody>${rows || '<tr><td colspan="7">Tidak ada biaya.</td></tr>'}
      <tr><th colspan="6">Total</th><th class="num">${rp(d.total)}</th></tr></tbody></table>`);
}
