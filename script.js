import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

// Konfigurasi Firebase (sama dengan panel member)
const firebaseConfig = {
  apiKey: "AIzaSyDMqHZJRirWCunxQQFXc3aL5M8N1wld6WM",
  authDomain: "klasemencrb.firebaseapp.com",
  projectId: "klasemencrb",
  storageBucket: "klasemencrb.firebasestorage.app",
  messagingSenderId: "703606806172",
  appId: "1:703606806172:web:3db31d6cbf75604b02bf59",
  measurementId: "G-44RRGYR8T9"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Referensi koleksi & dokumen
const colKlasemenRef = collection(db, "klasemen");
const colHadiahRef = collection(db, "hadiah_panel");
const docEventRef = doc(db, "config", "event");
const colAdminRef = collection(db, "admins");

// --- Local storage keys ---

const LS_KLASEMEN = "ceriabet_panel_klasemen_v1";
const LS_HADIAH = "ceriabet_panel_hadiah_v1";
const LS_EVENT = "ceriabet_panel_event_v1";
const LS_ADMIN = "ceriabet_panel_admin_v1";
const LS_CURRENT_ADMIN = "ceriabet_panel_current_admin_v1";

// --- State ---
let klasemenData = [];
let hadiahData = [];
let adminData = [];
let eventData = null;
let currentAdmin = null;

// --- Util ---
function saveToLS(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error("Gagal simpan localStorage", key, e);
  }
}

function loadFromLS(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    console.error("Gagal baca localStorage", key, e);
    return fallback;
  }
}

function formatRupiahSimple(numStr) {
  if (!numStr) return "";
  const digits = String(numStr).replace(/[^\d\-]/g, "");
  if (!digits) return "";
  const negative = digits.startsWith("-");
  let clean = negative ? digits.slice(1) : digits;
  const parts = [];
  while (clean.length > 3) {
    parts.unshift(clean.slice(-3));
    clean = clean.slice(0, -3);
  }
  if (clean) parts.unshift(clean);
  const result = parts.join(".");
  return (negative ? "-" : "") + "Rp " + result;
}

// --- Navigation ---
const navButtons = document.querySelectorAll(".nav-item");
const pages = document.querySelectorAll(".page");

navButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    navButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const pageId = btn.dataset.page;
    pages.forEach((p) => {
      p.classList.toggle("visible", p.id === `page-${pageId}`);
    });
  });
});

// --- Login logic ---
const loginOverlay = document.getElementById("loginOverlay");
const loginForm = document.getElementById("loginForm");
const loginUserInput = document.getElementById("loginUser");
const loginPassInput = document.getElementById("loginPass");
const btnLogin = document.getElementById("btnLogin");
const logoutBtn = document.getElementById("logoutBtn");
const currentAdminPill = document.getElementById("current-admin-pill");


function ensureDefaultAdmin() {
  if (!Array.isArray(adminData)) adminData = [];
  const hasDefault = adminData.some((a) => a.username === "admin");
  if (!hasDefault) {
    adminData.push({
      username: "admin",
      password: "johan1",
      note: "Default admin (ubah di Pengaturan Admin)",
      isDefault: true
    });
  }
}

function tryAutoLogin() {
  const saved = loadFromLS(LS_CURRENT_ADMIN, null);
  if (saved && saved.username) {
    currentAdmin = saved;
    loginOverlay.style.display = "none";
    updateCurrentAdminUI();
  } else {
    loginOverlay.style.display = "flex";
  }
}

function updateCurrentAdminUI() {
  if (currentAdmin?.username) {
    currentAdminPill.textContent = `Admin: ${currentAdmin.username}`;
  } else {
    currentAdminPill.textContent = "Admin: -";
  }
}

btnLogin.addEventListener("click", handleLogin);
loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  handleLogin();
});

function handleLogin() {
  const u = loginUserInput.value.trim();
  const p = loginPassInput.value;
  if (!u || !p) {
    alert("Isi username dan password.");
    return;
  }
  const found = adminData.find((a) => a.username === u && a.password === p);
  if (!found) {
    alert("Username atau password salah.");
    return;
  }
  currentAdmin = { username: found.username };
  saveToLS(LS_CURRENT_ADMIN, currentAdmin);
  updateCurrentAdminUI();
  loginOverlay.style.display = "none";
}

logoutBtn.addEventListener("click", () => {
  currentAdmin = null;
  saveToLS(LS_CURRENT_ADMIN, null);
  updateCurrentAdminUI();
  loginOverlay.style.display = "flex";
});

// --- KLASEMEN ---
const klasemenBody = document.getElementById("klasemenBody");
const klasemenCount = document.getElementById("klasemenCount");
const btnTambahDummy = document.getElementById("btnTambahDummy");
const btnExportCsv = document.getElementById("btnExportCsv");
const btnDownloadTemplate = document.getElementById("btnDownloadTemplate");
const inputImportCsv = document.getElementById("inputImportCsv");

const klasemenForm = document.getElementById("klasemenForm");
const editIndexInput = document.getElementById("editIndex");
const userIdInput = document.getElementById("userIdInput");
const winlossInput = document.getElementById("winlossInput");
const turnoverInput = document.getElementById("turnoverInput");
const keteranganInput = document.getElementById("keteranganInput");
const statusSelect = document.getElementById("statusSelect");
const brandInput = document.getElementById("brandInput");
const btnResetFormKlasemen = document.getElementById("btnResetFormKlasemen");
const btnSaveKlasemen = document.getElementById("btnSaveKlasemen");
const modeKlasemen = document.getElementById("modeKlasemen");


async 
function loadKlasemen() {
  getDocs(query(colKlasemenRef, orderBy("pos")))
    .then((snap) => {
      klasemenData = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        klasemenData.push({
          id: docSnap.id,
          ...data
        });
      });
      // pastikan urut berdasarkan pos
      klasemenData.sort((a, b) => (a.pos || 0) - (b.pos || 0));
      saveToLS(LS_KLASEMEN, klasemenData);
      renderKlasemenTable();
    })
    .catch((err) => {
      console.error("Gagal load klasemen dari Firestore, pakai data lokal.", err);
      klasemenData = loadFromLS(LS_KLASEMEN, []);
      if (!Array.isArray(klasemenData)) klasemenData = [];
      renderKlasemenTable();
    });
}


function saveKlasemen() {
  // simpan ke localStorage (cache)
  saveToLS(LS_KLASEMEN, klasemenData);
  renderKlasemenTable();
  // sinkron ke Firestore (async, tidak mengganggu UI)
  syncKlasemenToFirestore();
}

function syncKlasemenToFirestore() {
  getDocs(colKlasemenRef)
    .then((snap) => {
      const batch = writeBatch(db);

      // hapus semua dokumen lama
      snap.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });

      // tulis ulang berdasarkan data tabel saat ini
      klasemenData.forEach((row, idx) => {
        const pos = idx + 1;
        const data = {
          userId: row.userId || "",
          winloss: row.winloss || "",
          turnover: row.turnover || 0,
          turnoverFormatted: row.turnoverFormatted || "",
          keterangan: row.keterangan || "",
          status: row.status || "AKTIF",
          brand: row.brand || "CERIABET",
          pos
        };
        const docRef = doc(colKlasemenRef);
        batch.set(docRef, data);
      });

      return batch.commit();
    })
    .then(() => {
      console.log("Klasemen tersinkron ke Firestore.");
    })
    .catch((err) => {
      console.error("Gagal sync klasemen ke Firestore.", err);
    });
}

function renderKlasemenTable() {
  klasemenBody.innerHTML = "";
  klasemenData.forEach((row, idx) => {
    const tr = document.createElement("tr");
    const pos = idx + 1;
    tr.innerHTML = `
      <td>${pos}</td>
      <td>${row.userId || ""}</td>
      <td>${row.winloss || ""}</td>
      <td>${row.turnoverFormatted || ""}</td>
      <td>${row.keterangan || ""}</td>
      <td>
        <span class="status-pill ${
          row.status === "AKTIF" ? "status-aktif" : "status-nonaktif"
        }">${row.status || ""}</span>
      </td>
      <td>${row.brand || ""}</td>
      <td>
        <button class="btn pill secondary btn-edit" data-idx="${idx}">Edit</button>
        <button class="btn pill ghost btn-delete" data-idx="${idx}">Hapus</button>
      </td>
    `;
    klasemenBody.appendChild(tr);
  });
  klasemenCount.textContent = `Total entri: ${klasemenData.length}`;

  klasemenBody.querySelectorAll(".btn-edit").forEach((btn) =>
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.idx);
      fillKlasemenFormForEdit(i);
    })
  );
  klasemenBody.querySelectorAll(".btn-delete").forEach((btn) =>
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.idx);
      if (confirm("Hapus entri ini?")) {
        klasemenData.splice(i, 1);
        saveKlasemen();
        resetKlasemenForm();
      }
    })
  );
}

function resetKlasemenForm() {
  editIndexInput.value = -1;
  klasemenForm.reset();
  brandInput.value = "CERIABET";
  statusSelect.value = "AKTIF";
  modeKlasemen.textContent = "Mode: Tambah Baru";
}

function fillKlasemenFormForEdit(index) {
  const row = klasemenData[index];
  if (!row) return;
  editIndexInput.value = index;
  userIdInput.value = row.userId || "";
  winlossInput.value = row.winlossRaw || row.winloss || "";
  turnoverInput.value = row.turnoverRaw || "";
  keteranganInput.value = row.keterangan || "";
  statusSelect.value = row.status || "AKTIF";
  brandInput.value = row.brand || "CERIABET";
  modeKlasemen.textContent = "Mode: Edit";
}

btnResetFormKlasemen.addEventListener("click", () => {
  resetKlasemenForm();
});

btnSaveKlasemen.addEventListener("click", () => {
  const userId = userIdInput.value.trim();
  if (!userId) {
    alert("User ID wajib diisi.");
    return;
  }
  const winlossRaw = winlossInput.value.trim();
  const turnoverRaw = turnoverInput.value.trim();
  const keterangan = keteranganInput.value.trim();
  const status = statusSelect.value;
  const brand = brandInput.value.trim() || "CERIABET";

  const row = {
    userId,
    winlossRaw,
    winloss: winlossRaw,
    turnoverRaw,
    turnoverFormatted: formatRupiahSimple(turnoverRaw),
    keterangan,
    status,
    brand,
  };

  const idx = Number(editIndexInput.value);
  if (idx >= 0 && idx < klasemenData.length) {
    klasemenData[idx] = row;
  } else {
    klasemenData.push(row);
  }
  saveKlasemen();
  resetKlasemenForm();
});

btnTambahDummy.addEventListener("click", () => {
  if (!confirm("Tambah contoh 5 data klasemen? Data lama tidak dihapus.")) return;
  const dummy = [
    {
      userId: "CB00123",
      winlossRaw: "15000000",
      winloss: "+15.000.000",
      turnoverRaw: "350000000",
      turnoverFormatted: formatRupiahSimple("350000000"),
      keterangan: "Live Casino",
      status: "AKTIF",
      brand: "CERIABET",
    },
    {
      userId: "CB00456",
      winlossRaw: "-2500000",
      winloss: "-2.500.000",
      turnoverRaw: "290000000",
      turnoverFormatted: formatRupiahSimple("290000000"),
      keterangan: "Pragmatic Slot",
      status: "AKTIF",
      brand: "CERIABET",
    },
  ];
  klasemenData = klasemenData.concat(dummy);
  saveKlasemen();
});

// CSV helpers (Klasemen)
btnExportCsv.addEventListener("click", () => {
  if (!klasemenData.length) {
    alert("Belum ada data klasemen.");
    return;
  }
  const header = ["userId", "winloss", "turnover", "keterangan", "status", "brand"];
  const rows = klasemenData.map((r) => [
    r.userId || "",
    r.winlossRaw || r.winloss || "",
    r.turnoverRaw || "",
    r.keterangan || "",
    r.status || "",
    r.brand || "",
  ]);
  const all = [header].concat(rows);
  const csv = all.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "klasemen_ceriabet.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

btnDownloadTemplate.addEventListener("click", () => {
  const header = ["userId", "winloss", "turnover", "keterangan", "status", "brand"];
  const example = ["CB01234", "15000000", "250000000", "Live Casino / Slot Mix", "AKTIF", "CERIABET"];
  const csv = [header, example]
    .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "template_klasemen_ceriabet.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

inputImportCsv.addEventListener("change", () => {
  const file = inputImportCsv.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const text = e.target.result;
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      alert("File CSV kosong atau tidak valid.");
      return;
    }
    const rows = lines.slice(1).map((line) => {
      const parts = line.match(/("([^"]|"")*"|[^,]+)/g) || [];
      return parts.map((p) => {
        let v = p.trim();
        if (v.startsWith('"') && v.endsWith('"')) {
          v = v.slice(1, -1).replace(/""/g, '"');
        }
        return v;
      });
    });
    klasemenData = rows.map((cols) => {
      const [userId, winloss, turnover, ket, status, brand] = cols;
      return {
        userId: userId || "",
        winlossRaw: winloss || "",
        winloss: winloss || "",
        turnoverRaw: turnover || "",
        turnoverFormatted: formatRupiahSimple(turnover || ""),
        keterangan: ket || "",
        status: status || "AKTIF",
        brand: brand || "CERIABET",
      };
    });
    saveKlasemen();
    resetKlasemenForm();
    inputImportCsv.value = "";
  };
  reader.readAsText(file);
});

// --- HADIAH ---
const hadiahBody = document.getElementById("hadiahBody");
const hadiahCount = document.getElementById("hadiahCount");
const btnAddHadiahDummy = document.getElementById("btnAddHadiahDummy");
const btnExportHadiahCsv = document.getElementById("btnExportHadiahCsv");

const hadiahForm = document.getElementById("hadiahForm");
const editHadiahIndex = document.getElementById("editHadiahIndex");
const hadiahPosInput = document.getElementById("hadiahPosInput");
const hadiahNamaInput = document.getElementById("hadiahNamaInput");
const hadiahJenisInput = document.getElementById("hadiahJenisInput");
const hadiahNominalInput = document.getElementById("hadiahNominalInput");
const hadiahKetInput = document.getElementById("hadiahKetInput");
const btnResetHadiahForm = document.getElementById("btnResetHadiahForm");
const btnSaveHadiah = document.getElementById("btnSaveHadiah");
const modeHadiah = document.getElementById("modeHadiah");


function loadHadiah() {
  getDocs(query(colHadiahRef, orderBy("pos")))
    .then((snap) => {
      hadiahData = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        hadiahData.push({
          id: docSnap.id,
          ...data
        });
      });
      hadiahData.sort((a, b) => (a.pos || 0) - (b.pos || 0));
      saveToLS(LS_HADIAH, hadiahData);
      renderHadiahTable();
    })
    .catch((err) => {
      console.error("Gagal load hadiah dari Firestore, pakai data lokal.", err);
      hadiahData = loadFromLS(LS_HADIAH, []);
      if (!Array.isArray(hadiahData)) hadiahData = [];
      renderHadiahTable();
    });
}


function saveHadiah() {
  saveToLS(LS_HADIAH, hadiahData);
  renderHadiahTable();
  syncHadiahToFirestore();
}

function syncHadiahToFirestore() {
  getDocs(colHadiahRef)
    .then((snap) => {
      const batch = writeBatch(db);
      snap.forEach((docSnap) => batch.delete(docSnap.ref));

      hadiahData.forEach((row) => {
        const data = {
          pos: row.pos || 0,
          nama: row.nama || "",
          jenis: row.jenis || "",
          nominal: row.nominal || "",
          keterangan: row.keterangan || ""
        };
        const docRef = doc(colHadiahRef);
        batch.set(docRef, data);
      });

      return batch.commit();
    })
    .then(() => {
      console.log("Hadiah tersinkron ke Firestore.");
    })
    .catch((err) => {
      console.error("Gagal sync hadiah ke Firestore.", err);
    });
}

function renderHadiahTable() {
  hadiahBody.innerHTML = "";
  hadiahData
    .slice()
    .sort((a, b) => (a.pos || 0) - (b.pos || 0))
    .forEach((row, idx) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${row.pos || ""}</td>
        <td>${row.nama || ""}</td>
        <td>${row.jenis || ""}</td>
        <td>${row.nominal || ""}</td>
        <td>${row.keterangan || ""}</td>
        <td>
          <button class="btn pill secondary btn-edit-hadiah" data-idx="${idx}">Edit</button>
          <button class="btn pill ghost btn-delete-hadiah" data-idx="${idx}">Hapus</button>
        </td>
      `;
      hadiahBody.appendChild(tr);
    });
  hadiahCount.textContent = `Total entri: ${hadiahData.length}`;

  hadiahBody.querySelectorAll(".btn-edit-hadiah").forEach((btn) =>
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.idx);
      fillHadiahFormForEdit(i);
    })
  );
  hadiahBody.querySelectorAll(".btn-delete-hadiah").forEach((btn) =>
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.idx);
      if (confirm("Hapus hadiah ini?")) {
        hadiahData.splice(i, 1);
        saveHadiah();
        resetHadiahForm();
      }
    })
  );
}

function resetHadiahForm() {
  hadiahForm.reset();
  editHadiahIndex.value = -1;
  modeHadiah.textContent = "Mode: Tambah Baru";
}

function fillHadiahFormForEdit(index) {
  const row = hadiahData[index];
  if (!row) return;
  editHadiahIndex.value = index;
  hadiahPosInput.value = row.pos || "";
  hadiahNamaInput.value = row.nama || "";
  hadiahJenisInput.value = row.jenis || "";
  hadiahNominalInput.value = row.nominal || "";
  hadiahKetInput.value = row.keterangan || "";
  modeHadiah.textContent = "Mode: Edit";
}

btnResetHadiahForm.addEventListener("click", () => resetHadiahForm());

btnSaveHadiah.addEventListener("click", () => {
  const pos = Number(hadiahPosInput.value || "0");
  const nama = hadiahNamaInput.value.trim();
  const jenis = hadiahJenisInput.value.trim();
  const nominal = hadiahNominalInput.value.trim();
  const keterangan = hadiahKetInput.value.trim();

  if (!pos || !nama) {
    alert("Posisi dan Nama Hadiah wajib diisi.");
    return;
  }

  const row = { pos, nama, jenis, nominal, keterangan };
  const idx = Number(editHadiahIndex.value);
  if (idx >= 0 && idx < hadiahData.length) {
    hadiahData[idx] = row;
  } else {
    hadiahData.push(row);
  }
  saveHadiah();
  resetHadiahForm();
});

btnAddHadiahDummy.addEventListener("click", () => {
  if (!confirm("Tambah contoh 3 hadiah? Data lama tidak dihapus.")) return;
  const dummy = [
    {
      pos: 1,
      nama: "Mobil Toyota Avanza",
      jenis: "Barang",
      nominal: "1 Unit",
      keterangan: "Hadiah utama untuk juara 1.",
    },
    {
      pos: 2,
      nama: "Motor NMAX",
      jenis: "Barang",
      nominal: "1 Unit",
      keterangan: "Hadiah juara 2.",
    },
    {
      pos: 3,
      nama: "Saldo Kredit",
      jenis: "Saldo",
      nominal: "Rp 10.000.000",
      keterangan: "Bisa dikonversi ke saldo bermain.",
    },
  ];
  hadiahData = hadiahData.concat(dummy);
  saveHadiah();
});

btnExportHadiahCsv.addEventListener("click", () => {
  if (!hadiahData.length) {
    alert("Belum ada data hadiah.");
    return;
  }
  const header = ["pos", "nama", "jenis", "nominal", "keterangan"];
  const rows = hadiahData.map((r) => [r.pos || "", r.nama || "", r.jenis || "", r.nominal || "", r.keterangan || ""]);
  const all = [header].concat(rows);
  const csv = all.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "hadiah_ceriabet.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

// --- EVENT ---
const eventForm = document.getElementById("eventForm");
const eventNameInput = document.getElementById("eventNameInput");
const eventStartInput = document.getElementById("eventStartInput");
const eventEndInput = document.getElementById("eventEndInput");
const eventNoteInput = document.getElementById("eventNoteInput");
const btnResetEvent = document.getElementById("btnResetEvent");
const btnSaveEvent = document.getElementById("btnSaveEvent");
const eventPreview = document.getElementById("eventPreview");


function loadEvent() {
  getDoc(docEventRef)
    .then((snap) => {
      if (snap.exists()) {
        eventData = snap.data();
      } else {
        eventData = loadFromLS(LS_EVENT, null);
      }

      if (eventData) {
        eventNameInput.value = eventData.name || "";
        eventStartInput.value = eventData.start || "";
        eventEndInput.value = eventData.end || "";
        eventNoteInput.value = eventData.note || "";
      }
      renderEventPreview();
    })
    .catch((err) => {
      console.error("Gagal load event dari Firestore, pakai data lokal.", err);
      eventData = loadFromLS(LS_EVENT, null);
      if (eventData) {
        eventNameInput.value = eventData.name || "";
        eventStartInput.value = eventData.start || "";
        eventEndInput.value = eventData.end || "";
        eventNoteInput.value = eventData.note || "";
      }
      renderEventPreview();
    });
}


function saveEvent() {
  eventData = {
    name: eventNameInput.value.trim(),
    start: eventStartInput.value || "",
    end: eventEndInput.value || "",
    note: eventNoteInput.value.trim()
  };
  saveToLS(LS_EVENT, eventData);
  renderEventPreview();

  setDoc(docEventRef, eventData)
    .then(() => {
      console.log("Event berhasil disimpan ke Firestore.");
    })
    .catch((err) => {
      console.error("Gagal menyimpan event ke Firestore.", err);
    });
}

function renderEventPreview() {
  if (!eventData || !eventData.name) {
    eventPreview.textContent = "Belum ada data event tersimpan.";
    return;
  }
  const { name, start, end, note } = eventData;
  let text = `Event: ${name}`;
  if (start || end) {
    text += ` | Periode: ${start || "?"} s/d ${end || "?"}`;
  }
  if (note) {
    text += ` | Catatan: ${note}`;
  }
  eventPreview.textContent = text;
}

btnSaveEvent.addEventListener("click", () => {
  saveEvent();
  alert("Pengaturan event disimpan.");
});

btnResetEvent.addEventListener("click", () => {
  if (!confirm("Reset form event ke kosong?")) return;
  eventForm.reset();
  eventData = null;
  saveToLS(LS_EVENT, null);
  renderEventPreview();
});

// --- ADMIN ---
const adminBody = document.getElementById("adminBody");
const adminCount = document.getElementById("adminCount");
const btnAddAdminDummy = document.getElementById("btnAddAdminDummy");
const adminForm = document.getElementById("adminForm");
const editAdminIndex = document.getElementById("editAdminIndex");
const adminUsernameInput = document.getElementById("adminUsernameInput");
const adminPasswordInput = document.getElementById("adminPasswordInput");
const adminNoteInput = document.getElementById("adminNoteInput");
const btnResetAdminForm = document.getElementById("btnResetAdminForm");
const btnSaveAdmin = document.getElementById("btnSaveAdmin");
const modeAdmin = document.getElementById("modeAdmin");


function loadAdmins() {
  getDocs(colAdminRef)
    .then((snap) => {
      adminData = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        adminData.push({
          id: docSnap.id,
          ...data
        });
      });

      if (!Array.isArray(adminData)) adminData = [];
      if (!adminData.length) {
        // jika kosong, pakai default admin lalu simpan ke Firestore
        ensureDefaultAdmin();
        saveAdmins();
      } else {
        saveToLS(LS_ADMIN, adminData);
        renderAdminTable();
      }
    })
    .catch((err) => {
      console.error("Gagal load admin dari Firestore, pakai data lokal.", err);
      adminData = loadFromLS(LS_ADMIN, []);
      if (!Array.isArray(adminData)) adminData = [];
      ensureDefaultAdmin();
      renderAdminTable();
    });
}


function saveAdmins() {
  saveToLS(LS_ADMIN, adminData);
  renderAdminTable();
  syncAdminsToFirestore();
}

function syncAdminsToFirestore() {
  getDocs(colAdminRef)
    .then((snap) => {
      const batch = writeBatch(db);
      snap.forEach((docSnap) => batch.delete(docSnap.ref));

      adminData.forEach((row) => {
        const data = {
          username: row.username || "",
          password: row.password || "",
          note: row.note || "",
          isDefault: !!row.isDefault
        };
        const docRef = doc(colAdminRef);
        batch.set(docRef, data);
      });

      return batch.commit();
    })
    .then(() => {
      console.log("Daftar admin tersinkron ke Firestore.");
    })
    .catch((err) => {
      console.error("Gagal sync admin ke Firestore.", err);
    });
}

function renderAdminTable() {
  adminBody.innerHTML = "";
  adminData.forEach((a, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${a.username || ""}</td>
      <td>${a.note || ""}</td>
      <td>
        <button class="btn pill secondary btn-edit-admin" data-idx="${idx}">Edit</button>
        <button class="btn pill ghost btn-delete-admin" data-idx="${idx}">Hapus</button>
      </td>
    `;
    adminBody.appendChild(tr);
  });
  adminCount.textContent = `Total admin: ${adminData.length}`;

  adminBody.querySelectorAll(".btn-edit-admin").forEach((btn) =>
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.idx);
      fillAdminFormForEdit(i);
    })
  );
  adminBody.querySelectorAll(".btn-delete-admin").forEach((btn) =>
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.idx);
      if (!confirm("Hapus admin ini?")) return;
      const removed = adminData.splice(i, 1)[0];
      // Pastikan minimal tetap ada satu admin
      if (!adminData.length) {
        alert("Tidak boleh menghapus semua admin. Default admin akan dibuat lagi.");
        ensureDefaultAdmin();
      }
      saveAdmins();
      resetAdminForm();
      if (currentAdmin && removed && currentAdmin.username === removed.username) {
        currentAdmin = null;
        saveToLS(LS_CURRENT_ADMIN, null);
        updateCurrentAdminUI();
        loginOverlay.style.display = "flex";
      }
    })
  );
}

function resetAdminForm() {
  adminForm.reset();
  editAdminIndex.value = -1;
  modeAdmin.textContent = "Mode: Tambah Baru";
}

function fillAdminFormForEdit(index) {
  const a = adminData[index];
  if (!a) return;
  editAdminIndex.value = index;
  adminUsernameInput.value = a.username || "";
  adminPasswordInput.value = a.password || "";
  adminNoteInput.value = a.note || "";
  modeAdmin.textContent = "Mode: Edit";
}

btnResetAdminForm.addEventListener("click", () => resetAdminForm());

btnSaveAdmin.addEventListener("click", () => {
  const username = adminUsernameInput.value.trim();
  const password = adminPasswordInput.value;
  const note = adminNoteInput.value.trim();
  if (!username || !password) {
    alert("Username dan password wajib diisi.");
    return;
  }
  const data = { username, password, note };
  const idx = Number(editAdminIndex.value);
  if (idx >= 0 && idx < adminData.length) {
    adminData[idx] = data;
  } else {
    adminData.push(data);
  }
  saveAdmins();
  resetAdminForm();
});

btnAddAdminDummy.addEventListener("click", () => {
  adminData.push({
    username: "admin_promo",
    password: "ceriabet123",
    note: "Contoh admin promo",
  });
  saveAdmins();
});

// --- Init ---
function init() {
  ensureDefaultAdmin();
  loadAdmins();
  loadKlasemen();
  loadHadiah();
  loadEvent();
  tryAutoLogin();
}

document.addEventListener("DOMContentLoaded", init);
