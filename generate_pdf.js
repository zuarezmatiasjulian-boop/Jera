const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const mdPath = path.join(__dirname, '..', 'diagrama_secuencia_jera.md');
const outPath = path.join(__dirname, '..', 'diagrama_secuencia_jera.pdf');

const mdContent = fs.readFileSync(mdPath, 'utf8');

// Convert markdown to HTML sections preserving mermaid blocks
function mdToHtmlBasic(md) {
  let html = md
    // Escape < > inside non-mermaid code blocks later
    // Headers
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    // Bold
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    // Inline code
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    // Horizontal rules
    .replace(/^---$/gm, '<hr>')
    // Blockquotes (> [!NOTE] etc)
    .replace(/^> \[!(\w+)\]\n> (.+)$/gm, '<blockquote class="alert $1"><strong>$1:</strong> $2</blockquote>')
    .replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>')
    // Tables - basic support
    .replace(/\|(.+)\|/gm, (match) => {
      const cells = match.split('|').filter(c => c.trim() !== '');
      if (cells.every(c => c.trim().match(/^[-:]+$/))) {
        return ''; // separator row
      }
      const tag = 'td';
      return '<tr>' + cells.map(c => `<${tag}>${c.trim()}</${tag}>`).join('') + '</tr>';
    })
    // Wrap table rows in table
    .replace(/(<tr>.*<\/tr>\n?)+/gs, (match) => `<table>${match}</table>`)
    // Lists
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>\n?)+/gs, match => `<ul>${match}</ul>`)
    // Paragraphs (lines not already wrapped)
    .replace(/^(?!<[hH]|<ul|<li|<table|<tr|<hr|<blockquote|<pre|```|$)(.+)$/gm, '<p>$1</p>')
    // Line breaks
    .replace(/\n\n/g, '\n');

  return html;
}

// Extract and replace mermaid blocks
function processMermaid(md) {
  const parts = [];
  const mermaidRegex = /```mermaid\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  let mermaidIndex = 0;

  while ((match = mermaidRegex.exec(md)) !== null) {
    // Text before this mermaid block
    const textBefore = md.slice(lastIndex, match.index);
    parts.push({ type: 'text', content: textBefore });
    parts.push({ type: 'mermaid', content: match[1].trim(), id: `mermaid-${mermaidIndex++}` });
    lastIndex = match.index + match[0].length;
  }
  parts.push({ type: 'text', content: md.slice(lastIndex) });
  return parts;
}

const parts = processMermaid(mdContent);

let bodyHtml = '';
for (const part of parts) {
  if (part.type === 'mermaid') {
    bodyHtml += `<div class="mermaid-container"><div class="mermaid">${part.content}</div></div>`;
  } else {
    bodyHtml += mdToHtmlBasic(part.content);
  }
}

const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Diagrama de Secuencia — JERA</title>
  <script src="https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"></script>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@400;600&display=swap');

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: 'Inter', system-ui, sans-serif;
      font-size: 13px;
      line-height: 1.6;
      color: #1a1a2e;
      background: #fff;
      padding: 32px 40px;
      max-width: 1100px;
      margin: 0 auto;
    }

    h1 {
      font-size: 26px;
      font-weight: 700;
      color: #0d1b4b;
      border-bottom: 3px solid #4f46e5;
      padding-bottom: 10px;
      margin: 24px 0 16px;
    }

    h2 {
      font-size: 18px;
      font-weight: 700;
      color: #1e3a8a;
      margin: 28px 0 12px;
      padding: 6px 12px;
      background: linear-gradient(135deg, #eff6ff, #e0e7ff);
      border-left: 4px solid #4f46e5;
      border-radius: 4px;
    }

    h3 {
      font-size: 14px;
      font-weight: 600;
      color: #374151;
      margin: 16px 0 8px;
    }

    p { margin: 8px 0; color: #374151; }

    hr {
      border: none;
      border-top: 1px solid #e5e7eb;
      margin: 24px 0;
    }

    code {
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      background: #f3f4f6;
      border: 1px solid #e5e7eb;
      border-radius: 3px;
      padding: 1px 5px;
    }

    blockquote {
      border-left: 3px solid #6b7280;
      padding: 6px 12px;
      background: #f9fafb;
      color: #6b7280;
      font-style: italic;
      margin: 8px 0;
      border-radius: 0 4px 4px 0;
    }

    table {
      border-collapse: collapse;
      width: 100%;
      margin: 16px 0;
      font-size: 12px;
    }

    td, th {
      border: 1px solid #d1d5db;
      padding: 8px 12px;
      text-align: left;
    }

    tr:first-child td {
      background: #1e3a8a;
      color: white;
      font-weight: 600;
    }

    tr:nth-child(even) td { background: #f0f4ff; }
    tr:nth-child(odd) td { background: #fff; }

    ul { padding-left: 20px; margin: 8px 0; }
    li { margin: 4px 0; color: #374151; }

    .mermaid-container {
      margin: 20px 0;
      padding: 16px;
      background: #fafafa;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      overflow: hidden;
      page-break-inside: avoid;
    }

    .mermaid {
      display: flex;
      justify-content: center;
    }

    .mermaid svg {
      max-width: 100%;
      height: auto;
    }

    strong { font-weight: 600; color: #111827; }

    .alert { border-radius: 4px; padding: 8px 12px; margin: 8px 0; }
  </style>
</head>
<body>
  ${bodyHtml}
  <script>
    mermaid.initialize({
      startOnLoad: true,
      theme: 'default',
      sequence: {
        diagramMarginX: 20,
        diagramMarginY: 10,
        actorMargin: 50,
        width: 150,
        height: 65,
        boxMargin: 10,
        boxTextMargin: 5,
        noteMargin: 10,
        messageMargin: 35,
        mirrorActors: true,
        useMaxWidth: true,
        wrap: true,
        wrapPadding: 10
      },
      fontSize: 12
    });
  </script>
</body>
</html>`;

// Save intermediate HTML for debugging
const htmlPath = path.join(__dirname, '..', 'diagrama_secuencia_jera.html');
fs.writeFileSync(htmlPath, html, 'utf8');
console.log('HTML generado en:', htmlPath);

(async () => {
  console.log('Iniciando Puppeteer...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 900 });

    // Load HTML with file:// protocol so local resources work
    await page.goto(`file:///${htmlPath.replace(/\\/g, '/')}`, {
      waitUntil: 'networkidle0',
      timeout: 60000
    });

    // Wait for Mermaid to render all diagrams
    await page.waitForFunction(() => {
      const diagrams = document.querySelectorAll('.mermaid');
      return Array.from(diagrams).every(d => d.querySelector('svg') !== null);
    }, { timeout: 30000 });

    // Extra wait to ensure full render
    await new Promise(r => setTimeout(r, 2000));

    await page.pdf({
      path: outPath,
      format: 'A3',
      landscape: true,
      printBackground: true,
      margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' }
    });

    console.log('✅ PDF generado en:', outPath);
  } finally {
    await browser.close();
  }
})().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});
