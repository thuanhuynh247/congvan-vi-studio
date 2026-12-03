# Công Văn VI Studio

Ứng dụng Windows (.exe) quản lý công văn đến cho khối hành chính: OCR
tiếng Việt, trích xuất số hiệu/ngày/trích yếu, gắn tag tự động, **tự xếp
vào cây thư mục 3 tầng Năm/Loại việc/Đơn vị + đặt tên file chuẩn
`[YYYY-MM-DD]_[SốHiệu]`** ("tra cứu 5 giây" — không bao giờ dồn chung 1
thư mục rồi lạc file), lưu trữ + tìm kiếm full-text — chạy **100% local**,
không gửi nội dung văn bản lên cloud nào.

Kiến trúc dựng theo đúng pattern đã dùng ở
[pdf-layout-vi](https://github.com/thuanhuynh247/pdf-layout-vi) và
[medslide-vi-studio](https://github.com/thuanhuynh247/medslide-vi-studio):
Electron shell spawn 1 server Node local, build .exe tự động qua GitHub
Actions (`windows-latest`), publish lên GitHub Release khi push tag `v*`.

## Khác biệt so với pdf-layout-vi

`pdf-layout-vi` dùng Pyodide (Python chạy trong WASM) vì việc dịch PDF giao
cho AI CLI đã cài sẵn (Claude Code, Gemini...) xử lý — engine Python chỉ
lo bố cục. Ở đây **OCR là việc chính**, và Tesseract (native) hay
PaddleOCR+VietOCR (PyTorch) đều không chạy được trong Pyodide, nên app
này dùng **Tesseract.js** (JS + WebAssembly thuần) làm engine OCR bundle
sẵn — nhẹ (~50MB), không cần mạng sau khi cài, không cần Python runtime.

Bản Python (PaddleOCR + VietOCR, độ chính xác cao hơn cho chữ ký tay/bố
cục phức tạp) vẫn tồn tại song song như một **công cụ nâng cao rời**,
không bundle vào .exe này — xem project `congvan-app` (Python/Streamlit)
đã gửi riêng.

## Cấu trúc

```
congvan-vi-studio/
├── index.html              # Website (deploy qua Vercel) — có mục "mời cà phê"
├── vercel.json
├── .github/workflows/package-win.yml   # Build .exe tự động (GitHub Actions)
└── desktop/
    ├── package.json
    ├── electron-builder.yml   # asar:false (xem lý do trong file)
    ├── electron/main.mjs, preload.cjs
    ├── server/                # HTTP server local Electron spawn ra
    │   ├── index.mjs
    │   ├── ocr.mjs             # Tesseract.js
    │   ├── extractor.mjs       # Trích xuất số hiệu/ngày/trích yếu...
    │   ├── tagger.mjs          # Gắn tag tự động
    │   ├── foldering.mjs       # "Tra cứu 5 giây": cây thư mục 3 tầng + tên file chuẩn
    │   └── db.mjs              # node:sqlite (built-in Node 22+) + FTS5
    ├── app/                   # Frontend tĩnh (vanilla JS)
    ├── vendor/tessdata/        # vie.traineddata + eng.traineddata (offline)
    ├── editions/standard.json
    └── test/server.test.mjs   # Unit test extractor + tagger + foldering
```

## Phát triển local

```bash
cd desktop
npm install
npm test               # chạy unit test extractor/tagger
npm run server         # chạy server local: http://127.0.0.1:47124
npm start              # chạy app Electron (dev)
```

## Build .exe

Không build tay — push lên `main` hoặc tạo tag `v1.0.0` để GitHub Actions
tự build cả bản cài đặt (NSIS) lẫn bản portable, rồi tải ở trang
[Releases](https://github.com/thuanhuynh247/congvan-vi-studio/releases).

Muốn build local trên máy Windows của mình:
```bash
cd desktop
npm install
npm run build:win
```

## Đã kiểm thử

- OCR + trích xuất + gắn tag + lưu trữ + tìm kiếm: test end-to-end qua
  API thật (`curl`) với công văn mẫu — khớp 100% các trường.
- `node --test test/server.test.mjs`: 2/2 pass.
- **Chưa kiểm thử**: bản .exe đóng gói thật trên Windows (sandbox dựng
  code này chạy Linux, không build .exe trực tiếp được) — lần build đầu
  qua GitHub Actions cần anh tự xác nhận app mở lên và OCR chạy đúng.
