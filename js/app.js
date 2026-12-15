/**
 * StrukturProjek - Main UI Controller & State Manager (app.js)
 */
(() => {
  const GIST_TOKEN_KEY = 'sp_github_gist_token';

  const state = {
    projects: [],
    activeProjectId: null,
    currentPath: '',
    searchQuery: '',
    typeFilter: 'all',
    viewMode: localStorage.getItem('sp_default_view') || 'browser',
    previewFile: null
  };

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const container = $('toastContainer');
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = msg;
    container.appendChild(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transition = 'opacity 0.25s ease';
      setTimeout(() => item.remove(), 260);
    }, 3200);
  }

  function getActiveProject() {
    return state.projects.find(p => p.id === state.activeProjectId) || null;
  }

  function switchView(viewName) {
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
    const target = $(`view-${viewName}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('[data-nav]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.nav === viewName);
    });

    $('sidebar').classList.remove('open');

    if (viewName === 'projects') renderAllProjectsGrid();
    if (viewName === 'storage') renderStorageAnalytics();
  }

  function updateSidebarStats() {
    $('sidebarProjectCount').textContent = state.projects.length;
    const totalBytes = state.projects.reduce((acc, p) => acc + (p.totalSize || 0), 0);
    $('sidebarStorageText').textContent = ZipEngine.formatBytes(totalBytes);
    const pct = Math.min(100, Math.max(4, Math.round((totalBytes / (50 * 1024 * 1024)) * 100)));
    $('sidebarStorageFill').style.width = `${pct}%`;
  }

  function renderProjectList() {
    const container = $('projectListContainer');
    updateSidebarStats();

    if (state.projects.length === 0) {
      container.innerHTML = `
        <div class="empty-state-box">
          <p>Belum ada projek ZIP.</p>
          <small>Upload file .zip di panel atas untuk mengekstrak struktur.</small>
        </div>
      `;
      return;
    }

    container.innerHTML = state.projects.map(proj => {
      const isActive = proj.id === state.activeProjectId;
      return `
        <div class="project-item-card ${isActive ? 'active' : ''}" data-proj-id="${proj.id}">
          <div class="proj-cube">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
            </svg>
          </div>
          <div class="proj-meta">
            <div class="proj-name" title="${proj.name}">${proj.name}</div>
            <div class="proj-sub">${proj.totalFolders} folder, ${proj.totalFiles} file</div>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.project-item-card').forEach(card => {
      card.addEventListener('click', () => {
        selectProject(card.dataset.projId);
      });
    });
  }

  function selectProject(projectId) {
    state.activeProjectId = projectId;
    state.currentPath = '';
    state.searchQuery = '';
    $('fileSearchInput').value = '';
    renderProjectList();
    renderExplorer();
    renderInfoPanel();
  }

  function getEntrySvg(type, category) {
    if (type === 'folder') {
      return `<svg viewBox="0 0 24 24" width="18" height="18" fill="rgba(255,42,60,0.2)" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
    }
    if (category === 'image') {
      return `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;
    }
    if (category === 'code') {
      return `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
  }

  function renderBreadcrumbs(project) {
    const bar = $('breadcrumbPath');
    const folderBtn = $('downloadCurrentFolderBtn');

    if (!project) {
      bar.innerHTML = `<span class="crumb-root">Pilih atau upload projek ZIP</span>`;
      folderBtn.classList.add('hidden');
      return;
    }

    const parts = state.currentPath ? state.currentPath.split('/') : [];
    let html = `<span class="crumb-link" data-path="">${project.name}</span>`;

    parts.forEach((part, idx) => {
      const targetPath = parts.slice(0, idx + 1).join('/');
      const isLast = idx === parts.length - 1;
      html += `<span class="crumb-sep">/</span>`;
      if (isLast) {
        html += `<span class="crumb-current">${part}</span>`;
      } else {
        html += `<span class="crumb-link" data-path="${targetPath}">${part}</span>`;
      }
    });

    bar.innerHTML = html;
    bar.querySelectorAll('.crumb-link').forEach(el => {
      el.addEventListener('click', () => {
        state.currentPath = el.dataset.path;
        renderExplorer();
      });
    });

    folderBtn.classList.toggle('hidden', !state.currentPath);
  }

  function renderExplorer() {
    const body = $('fileExplorerBody');
    const proj = getActiveProject();
    renderBreadcrumbs(proj);

    $('viewModeBrowserBtn').classList.toggle('active', state.viewMode === 'browser');
    $('viewModeTreeBtn').classList.toggle('active', state.viewMode === 'tree');

    if (!proj) {
      body.innerHTML = `
        <div class="empty-state-box">
          <h4>Belum Ada Struktur yang Dipilih</h4>
          <p>Upload file ZIP untuk melihat pohon direktori dan isi filenya di sini.</p>
        </div>
      `;
      return;
    }

    if (state.viewMode === 'tree' && !state.searchQuery && state.typeFilter === 'all') {
      renderFullTreeView(proj, body);
      return;
    }

    let entries = [];
    if (state.searchQuery.trim() !== '' || state.typeFilter !== 'all') {
      const q = state.searchQuery.trim().toLowerCase();
      const folderEntries = (proj.folders || []).map(f => ({
        type: 'folder',
        name: f,
        path: f,
        size: 0,
        lastModified: proj.createdAt
      }));
      const fileEntries = (proj.files || []).map(f => ({
        type: 'file',
        ...f,
        name: f.path
      }));
      entries = [...folderEntries, ...fileEntries].filter(item => {
        const matchText = !q || item.path.toLowerCase().includes(q);
        const matchType =
          state.typeFilter === 'all' ||
          (state.typeFilter === 'folder' && item.type === 'folder') ||
          (item.type === 'file' && item.category === state.typeFilter);
        return matchText && matchType;
      });
    } else {
      entries = ZipEngine.listDirectory(proj, state.currentPath);
    }

    let html = '';

    if (state.currentPath && !state.searchQuery && state.typeFilter === 'all') {
      const parentPath = state.currentPath.split('/').slice(0, -1).join('/');
      html += `
        <div class="explorer-row" data-go-up="${parentPath}">
          <div class="row-name-cell">
            <span class="entry-icon folder">↩</span>
            <span class="entry-label">.. (Kembali ke folder atas)</span>
          </div>
          <span class="row-size">-</span>
          <span class="row-date">-</span>
          <span class="row-actions"></span>
        </div>
      `;
    }

    if (entries.length === 0) {
      html += `<div class="empty-state-box"><p>Tidak ada file atau folder yang cocok.</p></div>`;
      body.innerHTML = html;
      bindExplorerRowEvents(body, proj);
      return;
    }

    html += entries.map(item => {
      const iconClass = item.type === 'folder' ? 'folder' : item.category;
      const sizeText = item.type === 'folder' ? 'Folder' : ZipEngine.formatBytes(item.size);
      const dateText = ZipEngine.formatDate(item.lastModified);
      return `
        <div class="explorer-row" data-entry-type="${item.type}" data-entry-path="${item.path}">
          <div class="row-name-cell">
            <span class="entry-icon ${iconClass}">${getEntrySvg(item.type, item.category)}</span>
            <span class="entry-label" title="${item.path}">${item.name}</span>
          </div>
          <span class="row-size">${sizeText}</span>
          <span class="row-date">${dateText}</span>
          <div class="row-actions">
            ${item.type === 'file' ? `<button class="icon-btn-sm" data-dl-file="${item.path}" title="Download File">↓</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    body.innerHTML = html;
    bindExplorerRowEvents(body, proj);
  }

  function renderFullTreeView(proj, body) {
    const items = [];
    (proj.folders || []).forEach(f => items.push({ type: 'folder', path: f, depth: f.split('/').length - 1 }));
    (proj.files || []).forEach(f => items.push({ type: 'file', ...f, depth: f.path.split('/').length - 1 }));
    items.sort((a, b) => a.path.localeCompare(b.path));

    body.innerHTML = `
      <div class="tree-container">
        ${items.map(item => {
          const name = item.path.split('/').pop();
          const pad = item.depth * 18;
          const iconClass = item.type === 'folder' ? 'folder' : item.category;
          return `
            <div class="tree-node-row" style="padding-left: ${pad + 8}px" data-entry-type="${item.type}" data-entry-path="${item.path}">
              <div class="tree-node-left">
                <span class="entry-icon ${iconClass}">${getEntrySvg(item.type, item.category)}</span>
                <span>${name}${item.type === 'folder' ? '/' : ''}</span>
              </div>
              <span class="row-size">${item.type === 'folder' ? '' : ZipEngine.formatBytes(item.size)}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
    bindExplorerRowEvents(body, proj);
  }

  function bindExplorerRowEvents(container, proj) {
    const upRow = container.querySelector('[data-go-up]');
    if (upRow) {
      upRow.addEventListener('click', () => {
        state.currentPath = upRow.dataset.goUp;
        renderExplorer();
      });
    }

    container.querySelectorAll('[data-dl-file]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const fileObj = proj.files.find(f => f.path === btn.dataset.dlFile);
        if (fileObj) triggerSingleFileDownload(fileObj);
      });
    });

    container.querySelectorAll('[data-entry-type]').forEach(row => {
      row.addEventListener('click', () => {
        const type = row.dataset.entryType;
        const path = row.dataset.entryPath;
        if (type === 'folder') {
          state.currentPath = path;
          state.viewMode = 'browser';
          state.searchQuery = '';
          $('fileSearchInput').value = '';
          renderExplorer();
        } else {
          const fileObj = proj.files.find(f => f.path === path);
          if (fileObj) openFilePreview(fileObj);
        }
      });
    });
  }

  function renderInfoPanel() {
    const proj = getActiveProject();
    if (!proj) {
      $('infoProjectName').textContent = 'Belum ada projek';
      $('infoProjectSize').textContent = '-';
      $('infoProjectCounts').textContent = '-';
      $('infoProjectDate').textContent = '-';
      return;
    }

    $('infoProjectName').textContent = proj.name;
    $('infoProjectSize').textContent = ZipEngine.formatBytes(proj.totalSize);
    $('infoProjectCounts').textContent = `${proj.totalFolders} folder, ${proj.totalFiles} file`;
    $('infoProjectDate').textContent = ZipEngine.formatDate(proj.createdAt);
  }

  function openFilePreview(file) {
    state.previewFile = file;
    $('modalFileName').textContent = file.name;
    $('modalFilePath').textContent = `${file.path} • ${ZipEngine.formatBytes(file.size)}`;
    $('modalFileBadge').textContent = (file.ext || file.category || 'FILE').toUpperCase();

    const body = $('modalPreviewBody');
    const copyBtn = $('modalCopyBtn');

    if (file.category === 'image') {
      copyBtn.classList.add('hidden');
      let src = '';
      if (file.isText && file.textContent) {
        src = 'data:image/svg+xml;utf8,' + encodeURIComponent(file.textContent);
      } else if (file.binaryData) {
        const blob = new Blob([file.binaryData], { type: file.mimeType || 'image/png' });
        src = URL.createObjectURL(blob);
      }
      body.innerHTML = `
        <div class="image-preview-stage">
          <img src="${src}" alt="${file.name}" />
          <span class="modal-subpath">${file.mimeType} • ${ZipEngine.formatBytes(file.size)}</span>
        </div>
      `;
    } else if (file.isText && file.textContent !== null) {
      copyBtn.classList.remove('hidden');
      if (file.ext === 'md' && typeof marked !== 'undefined') {
        body.innerHTML = `<div class="markdown-preview">${marked.parse(file.textContent)}</div>`;
      } else {
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = file.textContent;
        pre.appendChild(code);
        body.innerHTML = '';
        body.appendChild(pre);
        if (typeof hljs !== 'undefined') {
          hljs.highlightElement(code);
        }
      }
    } else {
      copyBtn.classList.add('hidden');
      body.innerHTML = `
        <div class="empty-state-box">
          <h4>Pratinjau Biner Tidak Tersedia</h4>
          <p>File <strong>${file.name}</strong> (${ZipEngine.formatBytes(file.size)}) siap diunduh ke perangkatmu.</p>
        </div>
      `;
    }

    $('filePreviewModal').classList.remove('hidden');
  }

  function triggerSingleFileDownload(file) {
    let blob;
    if (file.isText) {
      blob = new Blob([file.textContent || ''], { type: file.mimeType || 'text/plain;charset=utf-8' });
    } else if (file.binaryData) {
      blob = new Blob([file.binaryData], { type: file.mimeType || 'application/octet-stream' });
    } else {
      showToast('Data biner file tidak tersedia pada mode tautan ringkas.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Mengunduh ${file.name}`);
  }

  async function handleZipFiles(fileList) {
    const zips = Array.from(fileList).filter(f => f.name.toLowerCase().endsWith('.zip'));
    if (zips.length === 0) {
      showToast('Pilih file berformat .zip');
      return;
    }

    const progressBox = $('extractProgressBox');
    progressBox.classList.remove('hidden');

    for (const file of zips) {
      try {
        const project = await ZipEngine.extractZipFile(file, (pct, label) => {
          $('extractProgressBar').style.width = `${pct}%`;
          $('extractPercentLabel').textContent = `${pct}%`;
          $('extractStatusLabel').textContent = label;
        });

        await StrukturDB.saveProject(project);
        state.projects.unshift(project);
        selectProject(project.id);
        showToast(`Berhasil mengekstrak ${project.name} (${project.totalFiles} file)`);
      } catch (err) {
        console.error(err);
        showToast(`Gagal mengekstrak ${file.name}: ${err.message}`);
      }
    }

    setTimeout(() => {
      progressBox.classList.add('hidden');
      $('extractProgressBar').style.width = '0%';
    }, 900);
  }

  function updateShareModalPreview(proj) {
    const customSlug = ($('customSlugInput').value || proj.slug || proj.name).trim();
    const res = ShareEngine.buildShareUrl(proj, customSlug);
    $('shareUrlInput').value = res.url;
    $('shareUrlNote').textContent = res.note;
  }

  function openShareModal() {
    const proj = getActiveProject();
    if (!proj) {
      showToast('Pilih projek terlebih dahulu.');
      return;
    }

    const aiBundle = ShareEngine.buildAiBundleText(proj);
    const estTokens = Math.ceil(aiBundle.length / 4);
    $('aiBundleStatsBadge').textContent = `${aiBundle.length.toLocaleString()} karakter (~${estTokens.toLocaleString()} token)`;

    const savedToken = localStorage.getItem(GIST_TOKEN_KEY) || '';
    $('modalGistTokenInput').value = savedToken;
    $('gistResultBox').classList.add('hidden');

    $('customSlugInput').value = proj.slug || ZipEngine.slugify(proj.name);
    updateShareModalPreview(proj);

    $('shareTreePreview').textContent = ZipEngine.generateAsciiTree(proj);
    $('shareModal').classList.remove('hidden');
  }

  function renderAllProjectsGrid() {
    const grid = $('allProjectsGrid');
    if (state.projects.length === 0) {
      grid.innerHTML = `<div class="empty-state-box glass-panel"><p>Belum ada projek tersimpan.</p></div>`;
      return;
    }
    grid.innerHTML = state.projects.map(p => `
      <div class="proj-grid-card glass-panel">
        <div class="project-name-row">
          <div class="proj-cube">📦</div>
          <div>
            <h3>${p.name}</h3>
            <span class="proj-sub">${p.totalFolders} folder • ${p.totalFiles} file • ${ZipEngine.formatBytes(p.totalSize)}</span>
          </div>
        </div>
        <div class="proj-grid-actions">
          <button class="btn-mecha-primary btn-sm" data-open-proj="${p.id}">Buka Struktur</button>
          <button class="btn-cyber-outline btn-sm" data-zip-proj="${p.id}">Download ZIP</button>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('[data-open-proj]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectProject(btn.dataset.openProj);
        switchView('dashboard');
      });
    });

    grid.querySelectorAll('[data-zip-proj]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const proj = state.projects.find(x => x.id === btn.dataset.zipProj);
        if (!proj) return;
        const blob = await ZipEngine.buildZipBlob(proj);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${proj.name}.zip`;
        a.click();
      });
    });
  }

  function renderStorageAnalytics() {
    const totalProjects = state.projects.length;
    const totalFiles = state.projects.reduce((s, p) => s + (p.totalFiles || 0), 0);
    const totalFolders = state.projects.reduce((s, p) => s + (p.totalFolders || 0), 0);
    const totalBytes = state.projects.reduce((s, p) => s + (p.totalSize || 0), 0);

    $('statTotalProjects').textContent = totalProjects;
    $('statTotalFiles').textContent = totalFiles;
    $('statTotalFolders').textContent = totalFolders;
    $('statTotalBytes').textContent = ZipEngine.formatBytes(totalBytes);

    const list = $('storageBreakdownList');
    if (totalProjects === 0) {
      list.innerHTML = `<p class="proj-sub">Vault kosong.</p>`;
      return;
    }

    list.innerHTML = state.projects.map(p => {
      const pct = totalBytes > 0 ? Math.max(3, Math.round((p.totalSize / totalBytes) * 100)) : 0;
      return `
        <div class="breakdown-row">
          <div class="breakdown-meta">
            <strong>${p.name}</strong>
            <span>${ZipEngine.formatBytes(p.totalSize)} (${pct}%)</span>
          </div>
          <div class="storage-mini-bar">
            <div class="storage-mini-fill" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function syncGistTokenUI() {
    const token = localStorage.getItem(GIST_TOKEN_KEY) || '';
    $('settingGistToken').value = token;
    $('gistTokenStatus').textContent = token
      ? 'Status: Token GitHub Gist tersimpan lokal di browser ini.'
      : 'Status: Belum terhubung (tersimpan lokal di browsermu)';
  }

  function bindEvents() {
    document.querySelectorAll('[data-nav]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        switchView(btn.dataset.nav);
      });
    });

    $('mobileMenuBtn').addEventListener('click', () => {
      $('sidebar').classList.toggle('open');
    });

    const dropZone = $('dropZone');
    const fileInput = $('zipFileInput');

    dropZone.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      fileInput.click();
    });
    $('triggerUploadBtn').addEventListener('click', () => fileInput.click());
    $('newProjectMiniBtn').addEventListener('click', () => fileInput.click());
    $('projectsViewUploadBtn').addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        handleZipFiles(e.target.files);
        fileInput.value = '';
      }
    });

    let dragCounter = 0;
    window.addEventListener('dragenter', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
        dragCounter++;
        $('globalDropOverlay').classList.remove('hidden');
      }
    });
    window.addEventListener('dragleave', () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) $('globalDropOverlay').classList.add('hidden');
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      $('globalDropOverlay').classList.add('hidden');
      if (e.dataTransfer && e.dataTransfer.files.length > 0) {
        handleZipFiles(e.dataTransfer.files);
      }
    });

    $('fileSearchInput').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderExplorer();
    });
    $('fileTypeFilter').addEventListener('change', (e) => {
      state.typeFilter = e.target.value;
      renderExplorer();
    });
    $('viewModeBrowserBtn').addEventListener('click', () => {
      state.viewMode = 'browser';
      renderExplorer();
    });
    $('viewModeTreeBtn').addEventListener('click', () => {
      state.viewMode = 'tree';
      renderExplorer();
    });

    $('renameProjectBtn').addEventListener('click', async () => {
      const proj = getActiveProject();
      if (!proj) return;
      const nextName = prompt('Masukkan nama baru untuk projek ini:', proj.name);
      if (nextName && nextName.trim()) {
        proj.name = nextName.trim();
        proj.slug = ZipEngine.slugify(proj.name);
        await StrukturDB.saveProject(proj);
        renderProjectList();
        renderExplorer();
        renderInfoPanel();
        showToast('Nama projek diperbarui.');
      }
    });

    $('downloadAllBtn').addEventListener('click', async () => {
      const proj = getActiveProject();
      if (!proj) return;
      showToast('Menyiapkan arsip ZIP...');
      const blob = await ZipEngine.buildZipBlob(proj);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${proj.name}.zip`;
      a.click();
    });

    $('downloadCurrentFolderBtn').addEventListener('click', async () => {
      const proj = getActiveProject();
      if (!proj || !state.currentPath) return;
      const folderName = state.currentPath.split('/').pop();
      const blob = await ZipEngine.buildZipBlob(proj, state.currentPath);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${folderName}.zip`;
      a.click();
    });

    $('deleteProjectBtn').addEventListener('click', async () => {
      const proj = getActiveProject();
      if (!proj) return;
      if (!confirm(`Hapus projek "${proj.name}" dari vault?`)) return;
      await StrukturDB.deleteProject(proj.id);
      state.projects = state.projects.filter(p => p.id !== proj.id);
      state.activeProjectId = state.projects[0] ? state.projects[0].id : null;
      state.currentPath = '';
      renderProjectList();
      renderExplorer();
      renderInfoPanel();
      showToast('Projek dihapus.');
    });

    // Share & AI Export Hub
    $('shareProjectBtn').addEventListener('click', openShareModal);
    $('closeShareModalBtn').addEventListener('click', () => $('shareModal').classList.add('hidden'));

    $('copyAiBundleBtn').addEventListener('click', async () => {
      const proj = getActiveProject();
      if (!proj) return;
      const aiText = ShareEngine.buildAiBundleText(proj);
      await navigator.clipboard.writeText(aiText);
      showToast('Seluruh struktur & kode disalin! Tinggal paste ke AI.');
    });

    $('downloadAiBundleBtn').addEventListener('click', () => {
      const proj = getActiveProject();
      if (!proj) return;
      const customSlug = $('customSlugInput').value.trim();
      ShareEngine.downloadAiBundleMarkdown(proj, customSlug);
      showToast('File AI Bundle (.MD) berhasil diunduh!');
    });

    $('copyTreeTextBtn').addEventListener('click', async () => {
      const proj = getActiveProject();
      if (!proj) return;
      await navigator.clipboard.writeText(ZipEngine.generateAsciiTree(proj));
      showToast('Pohon struktur ASCII disalin ke clipboard.');
    });

    // GitHub Gist Publish
    $('modalSaveGistTokenBtn').addEventListener('click', () => {
      const tok = $('modalGistTokenInput').value.trim();
      localStorage.setItem(GIST_TOKEN_KEY, tok);
      syncGistTokenUI();
      showToast(tok ? 'Token GitHub Gist disimpan.' : 'Token dihapus.');
    });

    $('publishGistBtn').addEventListener('click', async () => {
      const proj = getActiveProject();
      if (!proj) return;
      const token = $('modalGistTokenInput').value.trim() || localStorage.getItem(GIST_TOKEN_KEY) || '';
      const customSlug = $('customSlugInput').value.trim();

      const btn = $('publishGistBtn');
      btn.disabled = true;
      btn.querySelector('span').textContent = 'Mengunggah ke GitHub Gist...';

      try {
        if (token) {
          localStorage.setItem(GIST_TOKEN_KEY, token);
          syncGistTokenUI();
        }
        const res = await ShareEngine.publishProjectToGist(proj, token, customSlug);
        $('gistWebUrlInput').value = res.webUrl;
        $('gistRawUrlInput').value = res.rawUrl;
        $('gistResultBox').classList.remove('hidden');
        showToast('Link Pendek & Link AI-Readable Gist berhasil dibuat!');
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.querySelector('span').textContent = 'Buat Link Pendek Gist Sekarang';
      }
    });

    $('copyGistWebUrlBtn').addEventListener('click', async () => {
      await navigator.clipboard.writeText($('gistWebUrlInput').value);
      showToast('Link Web StrukturProjek disalin!');
    });

    $('copyGistRawUrlBtn').addEventListener('click', async () => {
      await navigator.clipboard.writeText($('gistRawUrlInput').value);
      showToast('Link Raw AI-Readable disalin! Kirim link ini ke AI.');
    });

    // Custom Slug URL
    $('regenerateCustomUrlBtn').addEventListener('click', () => {
      const proj = getActiveProject();
      if (!proj) return;
      const slug = ZipEngine.slugify($('customSlugInput').value);
      $('customSlugInput').value = slug;
      proj.slug = slug;
      StrukturDB.saveProject(proj);
      updateShareModalPreview(proj);
      showToast('Slug URL custom diperbarui.');
    });

    $('copyShareUrlBtn').addEventListener('click', async () => {
      await navigator.clipboard.writeText($('shareUrlInput').value);
      showToast('Link custom StrukturProjek disalin!');
    });

    $('downloadSnapshotHtmlBtn').addEventListener('click', () => {
      const proj = getActiveProject();
      if (proj) ShareEngine.downloadHtmlSnapshot(proj);
    });

    // Preview modal actions
    $('closePreviewModalBtn').addEventListener('click', () => $('filePreviewModal').classList.add('hidden'));
    $('modalCopyBtn').addEventListener('click', async () => {
      if (state.previewFile && state.previewFile.textContent !== null) {
        await navigator.clipboard.writeText(state.previewFile.textContent);
        showToast('Isi file disalin ke clipboard.');
      }
    });
    $('modalDownloadBtn').addEventListener('click', () => {
      if (state.previewFile) triggerSingleFileDownload(state.previewFile);
    });

    // Settings & Vault
    $('saveGistTokenBtn').addEventListener('click', () => {
      const tok = $('settingGistToken').value.trim();
      localStorage.setItem(GIST_TOKEN_KEY, tok);
      syncGistTokenUI();
      showToast(tok ? 'Token GitHub Gist disimpan.' : 'Token dihapus.');
    });

    $('settingDefaultView').value = state.viewMode;
    $('settingDefaultView').addEventListener('change', (e) => {
      state.viewMode = e.target.value;
      localStorage.setItem('sp_default_view', state.viewMode);
      renderExplorer();
      showToast('Mode tampilan default diperbarui.');
    });

    $('settingCyberGrid').addEventListener('change', (e) => {
      document.body.classList.toggle('no-cyber-grid', !e.target.checked);
    });

    $('clearAllVaultBtn').addEventListener('click', async () => {
      if (!confirm('Yakin ingin menghapus SEMUA projek dari vault lokal?')) return;
      await StrukturDB.clearAll();
      state.projects = [];
      state.activeProjectId = null;
      state.currentPath = '';
      renderProjectList();
      renderExplorer();
      renderInfoPanel();
      showToast('Seluruh data vault dibersihkan.');
    });

    $('exportAllVaultBtn').addEventListener('click', async () => {
      if (state.projects.length === 0) {
        showToast('Vault masih kosong.');
        return;
      }
      const masterZip = new JSZip();
      for (const proj of state.projects) {
        const folder = masterZip.folder(proj.name);
        (proj.files || []).forEach(f => {
          if (f.isText) folder.file(f.path, f.textContent || '');
          else if (f.binaryData) folder.file(f.path, f.binaryData);
        });
      }
      const blob = await masterZip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `StrukturProjek-Vault-Backup.zip`;
      a.click();
    });

    [ $('filePreviewModal'), $('shareModal') ].forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
      });
    });
  }

  async function init() {
    bindEvents();
    syncGistTokenUI();

    const params = new URLSearchParams(window.location.search);
    const requestedView = params.get('view');
    const requestedGistId = params.get('gist');
    const requestedSlug = params.get('proj');

    if (requestedView === 'tree' || requestedView === 'browser') {
      state.viewMode = requestedView;
    }

    const stored = await StrukturDB.getAllProjects();
    state.projects = stored;

    // 1. Check if opened via GitHub Gist short link (?proj=...&gist=...)
    if (requestedGistId) {
      try {
        showToast('Memuat struktur projek dari GitHub Gist...');
        const gistProject = await ShareEngine.fetchProjectFromGist(requestedGistId);
        if (gistProject) {
          if (requestedSlug) gistProject.slug = ZipEngine.slugify(requestedSlug);
          await StrukturDB.saveProject(gistProject);
          state.projects.unshift(gistProject);
          state.activeProjectId = gistProject.id;
          showToast(`Struktur projek "${gistProject.name}" berhasil dimuat!`);
        }
      } catch (err) {
        showToast(err.message);
      }
    }

    // 2. Check if opened via Hash URL (?proj=...#p=...)
    if (!state.activeProjectId) {
      const sharedProject = ShareEngine.parseSharePayloadFromHash();
      if (sharedProject) {
        if (requestedSlug) sharedProject.slug = ZipEngine.slugify(requestedSlug);
        await StrukturDB.saveProject(sharedProject);
        state.projects.unshift(sharedProject);
        state.activeProjectId = sharedProject.id;
        showToast(`Memuat projek dari tautan: ${sharedProject.name}`);
      } else if (requestedSlug && state.projects.length > 0) {
        const matched = state.projects.find(p => p.slug === requestedSlug || ZipEngine.slugify(p.name) === requestedSlug);
        state.activeProjectId = matched ? matched.id : state.projects[0].id;
      } else if (state.projects.length > 0) {
        state.activeProjectId = state.projects[0].id;
      }
    }

    renderProjectList();
    renderExplorer();
    renderInfoPanel();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
