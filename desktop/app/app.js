// Frontend thuần (vanilla JS) — giao tiếp với server local qua fetch().
const $ = (sel) => document.querySelector(sel);

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    btn.classList.add('active');
    $(`#tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'search') loadSearch('');
    if (btn.dataset.tab === 'stats') { loadStats(); loadFolders(); }
  });
});

let lastOcrResult = null;

$('#runOcrBtn').addEventListener('click', async () => {
  const file = $('#fileInput').files[0];
  if (!file) { alert('Chọn 1 file ảnh trước.'); return; }
  $('#ocrStatus').textContent = 'Đang OCR...';
  const fd = new FormData();
  fd.append('file', file);
  try {
    const res = await fetch('/api/ocr?lang=vie', { method: 'POST', body: fd });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error);
    lastOcrResult = data;
    $('#ocrStatus').textContent = `Xong trong ${data.elapsedMs}ms`;
    $('#resultPanel').style.display = 'block';
    $('#f_so_hieu').value = data.fields.so_hieu || '';
    $('#f_loai_van_ban').value = data.fields.loai_van_ban || '';
    $('#f_ngay_ban_hanh').value = data.fields.ngay_ban_hanh || '';
    $('#f_co_quan_ban_hanh').value = data.fields.co_quan_ban_hanh || '';
    $('#f_trich_yeu').value = data.fields.trich_yeu || '';
    $('#f_nguoi_ky').value = data.fields.nguoi_ky || '';
    $('#f_tags').value = (data.tags || []).join(', ');
    $('#f_fulltext').value = data.text;
  } catch (e) {
    $('#ocrStatus').innerHTML = `<span class="status-err">Lỗi: ${e.message}</span>`;
  }
});

$('#saveBtn').addEventListener('click', async () => {
  if (!lastOcrResult) return;
  const payload = {
    filename: lastOcrResult.filename,
    savedPath: lastOcrResult.savedPath,
    text: lastOcrResult.text,
    fields: {
      so_hieu: $('#f_so_hieu').value,
      loai_van_ban: $('#f_loai_van_ban').value,
      ngay_ban_hanh: $('#f_ngay_ban_hanh').value,
      co_quan_ban_hanh: $('#f_co_quan_ban_hanh').value,
      trich_yeu: $('#f_trich_yeu').value,
      nguoi_ky: $('#f_nguoi_ky').value,
    },
    tags: $('#f_tags').value.split(',').map((t) => t.trim()).filter(Boolean),
  };
  const res = await fetch('/api/documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  $('#saveStatus').innerHTML = data.ok
    ? `<span class="status-ok">Đã lưu công văn #${data.id}</span>` +
      (data.filePath ? `<div class="hint">📂 Đã xếp vào: <code>${data.filePath}</code></div>` : '')
    : `<span class="status-err">Lỗi: ${data.error}</span>`;
});

async function loadSearch(q) {
  const res = await fetch(`/api/documents?q=${encodeURIComponent(q)}`);
  const data = await res.json();
  const box = $('#searchResults');
  box.innerHTML = '';
  for (const d of data.docs || []) {
    const div = document.createElement('div');
    div.className = 'doc-card';
    div.innerHTML = `
      <h3>${d.so_hieu || '(chưa rõ số)'} — ${d.loai_van_ban || ''}</h3>
      <div class="meta">${d.trich_yeu || ''}</div>
      <div class="meta">Ngày: ${d.ngay_ban_hanh || '—'} · Cơ quan: ${d.co_quan_ban_hanh || '—'}</div>
      <div class="tags">${(d.tags || []).map((t) => `<span class="tag-pill">${t}</span>`).join('')}</div>
      ${d.file_path ? `<div class="meta">📂 <code>${d.file_path}</code></div>` : ''}
    `;
    box.appendChild(div);
  }
  if (!data.docs?.length) box.innerHTML = '<div class="hint">Không có kết quả.</div>';
}

$('#searchInput').addEventListener('input', (e) => loadSearch(e.target.value));

async function loadStats() {
  const res = await fetch('/api/stats');
  const data = await res.json();
  $('#statsBox').innerHTML = `
    <p><strong>Tổng số công văn:</strong> ${data.total}</p>
    <ul>${Object.entries(data.byLoai || {}).map(([k, v]) => `<li>${k}: ${v}</li>`).join('')}</ul>
  `;
}

// "Tra cứu 5 giây": cây thư mục Năm → Loại việc → Đơn vị, suy từ nơi các file
// công văn đã được tự động xếp vào (xem server/foldering.mjs).
async function loadFolders() {
  const box = $('#folderTree');
  if (!box) return;
  const res = await fetch('/api/folders');
  const data = await res.json();
  const tree = data.tree || {};
  const years = Object.keys(tree).sort().reverse();
  if (!years.length) { box.innerHTML = '<div class="hint">Chưa có công văn nào được xếp thư mục.</div>'; return; }
  box.innerHTML = years.map((year) => `
    <details open>
      <summary>📅 ${year}</summary>
      ${Object.entries(tree[year]).map(([loai, donViMap]) => `
        <details style="margin-left: 18px;">
          <summary>🗂️ ${loai}</summary>
          <ul style="margin-left: 18px;">
            ${Object.entries(donViMap).map(([donvi, count]) => `<li>${donvi} — <strong>${count}</strong> văn bản</li>`).join('')}
          </ul>
        </details>
      `).join('')}
    </details>
  `).join('');
}
