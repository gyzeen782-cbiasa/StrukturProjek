/**
 * StrukturProjek - Auto ZIP Extraction & Directory Tree Engine (zip-engine.js)
 */
const ZipEngine = (() => {
  const CODE_EXTS = new Set([
    'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'dart', 'java', 'kt', 'kts',
    'swift', 'go', 'rs', 'c', 'cpp', 'h', 'hpp', 'cs', 'php', 'rb', 'lua',
    'html', 'htm', 'css', 'scss', 'sass', 'less', 'vue', 'svelte', 'sql', 'sh', 'bash', 'ps1'
  ]);

  const DOC_EXTS = new Set([
    'md', 'markdown', 'txt', 'json', 'yaml', 'yml', 'xml', 'toml', 'ini', 'env',
    'gradle', 'properties', 'csv', 'gitignore', 'gitattributes', 'lock', 'log'
  ]);

  const IMAGE_EXTS = new Set([
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp', 'avif'
  ]);

  const TEXT_EXTS = new Set([...CODE_EXTS, ...DOC_EXTS, 'svg']);

  function getExt(filename) {
    const base = filename.split('/').pop();
    if (!base.includes('.')) return '';
    return base.split('.').pop().toLowerCase();
  }

  function classifyFile(filename) {
    const ext = getExt(filename);
    const baseLower = filename.split('/').pop().toLowerCase();
    if (IMAGE_EXTS.has(ext)) return 'image';
    if (CODE_EXTS.has(ext)) return 'code';
    if (DOC_EXTS.has(ext) || ['dockerfile', 'makefile', 'license', 'readme'].includes(baseLower)) return 'doc';
    return 'binary';
  }

  function isTextFile(filename) {
    const ext = getExt(filename);
    const baseLower = filename.split('/').pop().toLowerCase();
    return TEXT_EXTS.has(ext) || ['dockerfile', 'makefile', 'license', 'readme'].includes(baseLower);
  }

  function getMimeType(filename) {
    const ext = getExt(filename);
    const map = {
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
      webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
      json: 'application/json', html: 'text/html', css: 'text/css',
      js: 'application/javascript', md: 'text/markdown', txt: 'text/plain',
      pdf: 'application/pdf', zip: 'application/zip'
    };
    return map[ext] || 'application/octet-stream';
  }

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1))} ${sizes[i]}`;
  }

  function formatDate(ts) {
    if (!ts) return '-';
    const d = new Date(ts);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function slugify(name) {
    return (name || 'projek')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'projek';
  }

  function normalizePaths(rawPaths) {
    const cleaned = rawPaths
      .map(p => p.replace(/\\/g, '/').replace(/^\/+/, ''))
      .filter(p => p && !p.startsWith('__MACOSX/') && !p.endsWith('.DS_Store'));

    if (cleaned.length === 0) return { stripPrefix: '', paths: [] };

    const topSegments = new Set(cleaned.map(p => p.split('/')[0]));
    let stripPrefix = '';
    if (topSegments.size === 1) {
      const singleRoot = [...topSegments][0];
      const hasNested = cleaned.some(p => p.startsWith(singleRoot + '/'));
      if (hasNested) {
        stripPrefix = singleRoot + '/';
      }
    }
    return { stripPrefix, paths: cleaned };
  }

  async function extractZipFile(file, onProgress = () => {}) {
    if (typeof JSZip === 'undefined') {
      throw new Error('Library JSZip belum dimuat. Periksa koneksi internet Anda.');
    }

    onProgress(10, `Membaca arsip ${file.name}...`);
    const arrayBuffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(arrayBuffer);

    const allKeys = Object.keys(zip.files);
    const { stripPrefix } = normalizePaths(allKeys);

    const folderSet = new Set();
    const filesList = [];
    let totalSize = 0;

    const validEntries = allKeys.filter(k => {
      const clean = k.replace(/\\/g, '/').replace(/^\/+/, '');
      if (!clean || clean.startsWith('__MACOSX/') || clean.endsWith('.DS_Store')) return false;
      if (stripPrefix && clean === stripPrefix.slice(0, -1)) return false;
      return true;
    });

    const totalCount = Math.max(validEntries.length, 1);

    for (let idx = 0; idx < validEntries.length; idx++) {
      const rawKey = validEntries[idx];
      const entry = zip.files[rawKey];
      let relPath = rawKey.replace(/\\/g, '/').replace(/^\/+/, '');
      if (stripPrefix && relPath.startsWith(stripPrefix)) {
        relPath = relPath.slice(stripPrefix.length);
      }
      if (!relPath) continue;

      const parts = relPath.split('/').filter(Boolean);
      for (let i = 1; i < parts.length; i++) {
        folderSet.add(parts.slice(0, i).join('/'));
      }

      if (entry.dir) {
        folderSet.add(parts.join('/'));
      } else {
        const cleanPath = parts.join('/');
        const name = parts[parts.length - 1];
        const ext = getExt(name);
        const category = classifyFile(name);
        const textMode = isTextFile(name);
        const lastModified = entry.date ? entry.date.getTime() : Date.now();

        let textContent = null;
        let binaryData = null;
        let byteSize = 0;

        if (textMode) {
          textContent = await entry.async('string');
          byteSize = new Blob([textContent]).size;
        } else {
          binaryData = await entry.async('arraybuffer');
          byteSize = binaryData.byteLength;
        }

        totalSize += byteSize;
        filesList.push({
          path: cleanPath,
          name,
          ext,
          category,
          isText: textMode,
          mimeType: getMimeType(name),
          size: byteSize,
          lastModified,
          textContent,
          binaryData
        });
      }

      if (idx % 5 === 0 || idx === validEntries.length - 1) {
        const pct = Math.min(92, 15 + Math.round(((idx + 1) / totalCount) * 77));
        onProgress(pct, `Mengekstrak (${idx + 1}/${validEntries.length}): ${relPath}`);
      }
    }

    const projectName = file.name.replace(/\.zip$/i, '');
    const project = {
      id: 'proj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      name: projectName,
      slug: slugify(projectName),
      createdAt: Date.now(),
      totalSize,
      totalFolders: folderSet.size,
      totalFiles: filesList.length,
      folders: Array.from(folderSet).sort(),
      files: filesList.sort((a, b) => a.path.localeCompare(b.path))
    };

    onProgress(100, 'Ekstraksi selesai!');
    return project;
  }

  function listDirectory(project, currentPath = '') {
    const prefix = currentPath ? currentPath + '/' : '';
    const subFolders = new Map();
    const directFiles = [];

    (project.folders || []).forEach(folderPath => {
      if (!folderPath.startsWith(prefix)) return;
      const rest = folderPath.slice(prefix.length);
      if (!rest) return;
      const firstSeg = rest.split('/')[0];
      const fullSub = prefix + firstSeg;
      if (!subFolders.has(fullSub)) {
        subFolders.set(fullSub, {
          type: 'folder',
          name: firstSeg,
          path: fullSub,
          size: 0,
          lastModified: project.createdAt
        });
      }
    });

    (project.files || []).forEach(file => {
      if (!file.path.startsWith(prefix)) return;
      const rest = file.path.slice(prefix.length);
      if (!rest) return;
      if (rest.includes('/')) {
        const firstSeg = rest.split('/')[0];
        const fullSub = prefix + firstSeg;
        if (!subFolders.has(fullSub)) {
          subFolders.set(fullSub, {
            type: 'folder',
            name: firstSeg,
            path: fullSub,
            size: 0,
            lastModified: file.lastModified
          });
        }
      } else {
        directFiles.push({
          type: 'file',
          ...file
        });
      }
    });

    const sortedFolders = Array.from(subFolders.values()).sort((a, b) => a.name.localeCompare(b.name));
    const sortedFiles = directFiles.sort((a, b) => a.name.localeCompare(b.name));
    return [...sortedFolders, ...sortedFiles];
  }

  function generateAsciiTree(project) {
    const root = { name: project.name + '/', children: new Map(), isDir: true };

    (project.folders || []).forEach(folder => {
      const parts = folder.split('/');
      let curr = root;
      parts.forEach(p => {
        if (!curr.children.has(p)) {
          curr.children.set(p, { name: p + '/', children: new Map(), isDir: true });
        }
        curr = curr.children.get(p);
      });
    });

    (project.files || []).forEach(file => {
      const parts = file.path.split('/');
      let curr = root;
      for (let i = 0; i < parts.length - 1; i++) {
        const p = parts[i];
        if (!curr.children.has(p)) {
          curr.children.set(p, { name: p + '/', children: new Map(), isDir: true });
        }
        curr = curr.children.get(p);
      }
      const fname = parts[parts.length - 1];
      curr.children.set(fname, { name: fname, children: new Map(), isDir: false, size: file.size });
    });

    const lines = [root.name];
    function walk(node, indent) {
      const entries = Array.from(node.children.values()).sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      entries.forEach((child, idx) => {
        const isLast = idx === entries.length - 1;
        const branch = isLast ? '└── ' : '├── ';
        const sizeNote = child.isDir ? '' : ` (${formatBytes(child.size)})`;
        lines.push(`${indent}${branch}${child.name}${sizeNote}`);
        if (child.isDir && child.children.size > 0) {
          walk(child, indent + (isLast ? '    ' : '│   '));
        }
      });
    }
    walk(root, '');
    return lines.join('\n');
  }

  async function buildZipBlob(project, subFolderPath = '') {
    const zip = new JSZip();
    const prefix = subFolderPath ? subFolderPath + '/' : '';

    (project.folders || []).forEach(f => {
      if (!subFolderPath) {
        zip.folder(f);
      } else if (f.startsWith(prefix)) {
        const rel = f.slice(prefix.length);
        if (rel) zip.folder(rel);
      }
    });

    (project.files || []).forEach(file => {
      if (subFolderPath && !file.path.startsWith(prefix)) return;
      const targetPath = subFolderPath ? file.path.slice(prefix.length) : file.path;
      if (!targetPath) return;

      if (file.isText) {
        zip.file(targetPath, file.textContent || '');
      } else if (file.binaryData) {
        zip.file(targetPath, file.binaryData);
      }
    });

    return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }

  return {
    extractZipFile,
    listDirectory,
    generateAsciiTree,
    buildZipBlob,
    formatBytes,
    formatDate,
    getExt,
    classifyFile,
    slugify
  };
})();
