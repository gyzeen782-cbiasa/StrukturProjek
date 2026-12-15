/**
 * StrukturProjek - AI Context Export, Custom URL & GitHub Gist Share Engine (share.js)
 */
const ShareEngine = (() => {
  const MAX_URL_LENGTH = 28000;

  function getLangTag(ext) {
    const map = {
      js: 'javascript', mjs: 'javascript', cjs: 'javascript',
      ts: 'typescript', tsx: 'tsx', jsx: 'jsx',
      py: 'python', dart: 'dart', java: 'java', kt: 'kotlin', kts: 'kotlin',
      swift: 'swift', go: 'go', rs: 'rust', c: 'c', cpp: 'cpp', cs: 'csharp',
      php: 'php', rb: 'ruby', html: 'html', htm: 'html', css: 'css', scss: 'scss',
      json: 'json', yaml: 'yaml', yml: 'yaml', xml: 'xml', md: 'markdown',
      sql: 'sql', sh: 'bash', bash: 'bash', gradle: 'groovy'
    };
    return map[(ext || '').toLowerCase()] || (ext || 'text');
  }

  function buildAiBundleText(project) {
    const asciiTree = ZipEngine.generateAsciiTree(project);
    const lines = [
      `# Struktur Projek: ${project.name}`,
      `- **Total Folder:** ${project.totalFolders}`,
      `- **Total File:** ${project.totalFiles}`,
      `- **Ukuran Total:** ${ZipEngine.formatBytes(project.totalSize)}`,
      '',
      '## Pohon Struktur Direktori',
      '```text',
      asciiTree,
      '```',
      '',
      '## Isi File Sumber & Konfigurasi'
    ];

    const sortedFiles = [...(project.files || [])].sort((a, b) => a.path.localeCompare(b.path));
    sortedFiles.forEach(file => {
      lines.push('');
      lines.push(`### File: \`${file.path}\` (${ZipEngine.formatBytes(file.size)})`);
      if (file.isText && typeof file.textContent === 'string') {
        const lang = getLangTag(file.ext);
        const fence = file.textContent.includes('```') ? '````' : '```';
        lines.push(`${fence}${lang}`);
        lines.push(file.textContent);
        lines.push(fence);
      } else {
        lines.push(`> *[File Biner / Aset: ${file.mimeType || 'binary'} — ${ZipEngine.formatBytes(file.size)}]*`);
      }
    });

    return lines.join('\n');
  }

  function downloadAiBundleMarkdown(project, customSlug = '') {
    const content = buildAiBundleText(project);
    const slug = ZipEngine.slugify(customSlug || project.slug || project.name);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-ai-context.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildShareUrl(project, customSlug = '') {
    const slug = ZipEngine.slugify(customSlug || project.slug || project.name);
    const baseUrl = window.location.href.split('#')[0].split('?')[0];
    const queryPrefix = `${baseUrl}?proj=${encodeURIComponent(slug)}&view=tree`;

    if (typeof LZString === 'undefined') {
      return { url: queryPrefix, truncated: true, note: 'LZString tidak tersedia.' };
    }

    const fullPayload = {
      v: 2,
      name: project.name,
      slug,
      createdAt: project.createdAt,
      totalFolders: project.totalFolders,
      totalFiles: project.totalFiles,
      totalSize: project.totalSize,
      folders: project.folders,
      files: project.files.map(f => ({
        path: f.path,
        name: f.name,
        ext: f.ext,
        category: f.category,
        isText: f.isText,
        mimeType: f.mimeType,
        size: f.size,
        lastModified: f.lastModified,
        textContent: f.isText && (f.textContent || '').length <= 32000 ? f.textContent : null
      }))
    };

    let compressed = LZString.compressToEncodedURIComponent(JSON.stringify(fullPayload));
    let url = `${queryPrefix}#p=${compressed}`;

    if (url.length <= MAX_URL_LENGTH) {
      return {
        url,
        truncated: false,
        note: `Link custom siap! Membawa struktur penuh + isi file (${url.length.toLocaleString()} karakter).`
      };
    }

    const structureOnlyPayload = {
      ...fullPayload,
      files: project.files.map(f => ({
        path: f.path,
        name: f.name,
        ext: f.ext,
        category: f.category,
        isText: f.isText,
        mimeType: f.mimeType,
        size: f.size,
        lastModified: f.lastModified,
        textContent: f.isText ? '// [Projek besar: gunakan paket AI Bundle atau GitHub Gist untuk isi file lengkap]' : null
      }))
    };

    compressed = LZString.compressToEncodedURIComponent(JSON.stringify(structureOnlyPayload));
    url = `${queryPrefix}#p=${compressed}`;

    return {
      url,
      truncated: true,
      note: 'Projek berukuran besar: tautan ini membawa seluruh pohon direktori & daftar file. Untuk AI, gunakan tombol Salin Semua untuk AI atau GitHub Gist di atas.'
    };
  }

  function parseSharePayloadFromHash() {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#p=')) return null;
    try {
      const encoded = hash.slice(3);
      const jsonStr = LZString.decompressFromEncodedURIComponent(encoded);
      if (!jsonStr) return null;
      const data = JSON.parse(jsonStr);
      if (!data || !data.name || !Array.isArray(data.files)) return null;

      return {
        id: 'shared_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        name: data.name,
        slug: data.slug || ZipEngine.slugify(data.name),
        createdAt: data.createdAt || Date.now(),
        totalFolders: data.totalFolders || (data.folders ? data.folders.length : 0),
        totalFiles: data.totalFiles || data.files.length,
        totalSize: data.totalSize || data.files.reduce((acc, f) => acc + (f.size || 0), 0),
        folders: data.folders || [],
        files: data.files
      };
    } catch (err) {
      console.error('Gagal membaca payload share dari URL:', err);
      return null;
    }
  }

  async function publishProjectToGist(project, token, customSlug = '') {
    const cleanToken = (token || '').trim();
    if (!cleanToken) {
      throw new Error('Masukkan GitHub Personal Access Token (scope: gist) terlebih dahulu.');
    }

    const slug = ZipEngine.slugify(customSlug || project.slug || project.name);
    const aiMarkdown = buildAiBundleText(project);

    const manifestPayload = {
      v: 2,
      name: project.name,
      slug,
      createdAt: project.createdAt,
      totalFolders: project.totalFolders,
      totalFiles: project.totalFiles,
      totalSize: project.totalSize,
      folders: project.folders || [],
      files: (project.files || []).map(f => ({
        path: f.path,
        name: f.name,
        ext: f.ext,
        category: f.category,
        isText: f.isText,
        mimeType: f.mimeType,
        size: f.size,
        lastModified: f.lastModified,
        textContent: f.isText ? (f.textContent || '') : null
      }))
    };

    const res = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': `Bearer ${cleanToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        description: `StrukturProjek: ${project.name} (${project.totalFolders} folder, ${project.totalFiles} file)`,
        public: true,
        files: {
          '00_STRUKTUR_PROJEK.md': { content: aiMarkdown },
          'struktur_projek_manifest.json': { content: JSON.stringify(manifestPayload) }
        }
      })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `GitHub API Error (${res.status}). Pastikan token memiliki izin gist.`);
    }

    const gistData = await res.json();
    const gistId = gistData.id;
    const rawMdFile = gistData.files && gistData.files['00_STRUKTUR_PROJEK.md'];
    const rawUrl = rawMdFile ? rawMdFile.raw_url : `https://api.github.com/gists/${gistId}`;

    const baseUrl = window.location.href.split('#')[0].split('?')[0];
    const webUrl = `${baseUrl}?proj=${encodeURIComponent(slug)}&gist=${encodeURIComponent(gistId)}&view=tree`;

    return {
      gistId,
      webUrl,
      rawUrl,
      htmlUrl: gistData.html_url
    };
  }

  async function fetchProjectFromGist(gistId) {
    const cleanId = (gistId || '').trim();
    if (!cleanId) return null;

    const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(cleanId)}`, {
      headers: { 'Accept': 'application/vnd.github+json' }
    });
    if (!res.ok) {
      throw new Error(`Gagal memuat projek dari GitHub Gist (${res.status}).`);
    }

    const gistData = await res.json();
    const manifestFile = gistData.files && gistData.files['struktur_projek_manifest.json'];
    if (!manifestFile || !manifestFile.content) {
      throw new Error('Format manifest StrukturProjek tidak ditemukan di Gist ini.');
    }

    const data = JSON.parse(manifestFile.content);
    return {
      id: 'gist_' + cleanId + '_' + Date.now(),
      name: data.name || 'Shared Gist Project',
      slug: data.slug || ZipEngine.slugify(data.name || 'shared-project'),
      createdAt: data.createdAt || Date.now(),
      totalFolders: data.totalFolders || (data.folders ? data.folders.length : 0),
      totalFiles: data.totalFiles || (data.files ? data.files.length : 0),
      totalSize: data.totalSize || (data.files || []).reduce((acc, f) => acc + (f.size || 0), 0),
      folders: data.folders || [],
      files: data.files || []
    };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function downloadHtmlSnapshot(project) {
    const asciiTree = ZipEngine.generateAsciiTree(project);
    const textFiles = (project.files || []).filter(f => f.isText && f.textContent !== null);

    const filesHtml = textFiles.map(f => `
      <details class="file-card">
        <summary>
          <span class="path">${escapeHtml(f.path)}</span>
          <span class="size">${ZipEngine.formatBytes(f.size)}</span>
        </summary>
        <pre><code>${escapeHtml(f.textContent)}</code></pre>
      </details>
    `).join('\n');

    const snapshotHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(project.name)} — Snapshot StrukturProjek</title>
  <style>
    body { margin: 0; padding: 28px; background: #07070b; color: #f3f4f6; font-family: system-ui, -apple-system, sans-serif; }
    .wrap { max-width: 1020px; margin: 0 auto; }
    .header { padding: 22px 26px; border-radius: 14px; background: linear-gradient(135deg, #161018, #0c0c12); border: 1px solid rgba(225,29,46,0.45); margin-bottom: 20px; }
    .badge { display: inline-block; padding: 3px 10px; border-radius: 99px; background: rgba(225,29,46,0.2); color: #ff4d5e; font-size: 12px; font-weight: 600; }
    h1 { margin: 8px 0 6px; font-size: 26px; }
    .meta { color: #9ca3af; font-size: 13px; }
    .box { background: #0d0d14; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 18px; margin-bottom: 20px; }
    pre { margin: 0; overflow-x: auto; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; line-height: 1.55; color: #e5e7eb; }
    details.file-card { background: #0d0d14; border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; margin-bottom: 10px; overflow: hidden; }
    details.file-card summary { padding: 12px 16px; cursor: pointer; display: flex; justify-content: space-between; font-family: monospace; font-size: 13px; background: rgba(255,255,255,0.02); }
    details.file-card summary:hover { background: rgba(225,29,46,0.12); }
    details.file-card pre { padding: 16px; border-top: 1px solid rgba(255,255,255,0.08); background: #08080c; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <span class="badge">STRUKTURPROJEK SNAPSHOT</span>
      <h1>${escapeHtml(project.name)}</h1>
      <div class="meta">${project.totalFolders} Folder • ${project.totalFiles} File • ${ZipEngine.formatBytes(project.totalSize)}</div>
    </div>
    <div class="box">
      <h3 style="margin-top:0;color:#ff4d5e;">Pohon Struktur Direktori</h3>
      <pre>${escapeHtml(asciiTree)}</pre>
    </div>
    <h3 style="color:#ff4d5e;">Pratinjau Kode Sumber (${textFiles.length} file)</h3>
    ${filesHtml || '<p style="color:#9ca3af;">Tidak ada file teks untuk dipratinjau.</p>'}
  </div>
</body>
</html>`;

    const blob = new Blob([snapshotHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.slug || project.name}-StrukturProjek.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    buildAiBundleText,
    downloadAiBundleMarkdown,
    buildShareUrl,
    parseSharePayloadFromHash,
    publishProjectToGist,
    fetchProjectFromGist,
    downloadHtmlSnapshot
  };
})();
