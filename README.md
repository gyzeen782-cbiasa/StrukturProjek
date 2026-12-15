# StrukturProjek v2.0 — Extract • Manage • Share (AI-Ready)

Aplikasi web statis bertema **Mecha-Cyber-Glassy (Obsidian & Crimson)** yang dirancang untuk **GitHub Pages**.

## Fitur Utama
1. **Auto ZIP Structure Extractor**: Drag & drop file `.zip` untuk otomatis membangun ulang struktur folder & file persis seperti repositori GitHub.
2. **Paket Konteks untuk AI (1-Klik)**: Menggabungkan diagram pohon direktori + isi seluruh file kode ke dalam satu teks terstruktur atau file `.md` siap tempel ke Gemini / ChatGPT / Claude.
3. **Link Pendek & AI-Readable via GitHub Gist**: Menghasilkan link pendek (`?proj=nama-custom&gist=ID`) yang langsung membuka struktur projek di browser sekaligus link Raw Gist yang bisa dibaca langsung oleh AI.
4. **Link Custom Langsung (`?proj=nama-custom&view=tree#p=...`)**: Membagikan struktur projek tanpa login dan langsung membuka tampilan pohon direktori saat diklik.
5. **Vault Penyimpanan Lokal (IndexedDB)**: Menyimpan projek di browser dan mendukung download ulang satuan, per folder, maupun arsip lengkap `.zip`.

## Cara Deploy ke GitHub Pages
1. Upload seluruh isi folder `StrukturProjek/` ke repositori GitHub kamu.
2. Buka **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / `root`)**.
3. Selesai! Website langsung aktif tanpa server tambahan.
