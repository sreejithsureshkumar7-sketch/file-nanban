'use strict';
// Proper PDF text edit service — the one tool that sends a file to the
// server, because real text removal needs PyMuPDF redaction. The PDF is
// processed in memory via stdin/stdout and is never stored on disk.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('../config');

function createPdfTextEditService(config) {
  function pythonBin() {
    if (config.pythonBin) return config.pythonBin;
    const venv = path.join(ROOT, '.venv', 'bin', 'python');
    if (fs.existsSync(venv)) return venv;
    return 'python3';
  }

  let available = null;
  function checkAvailable() {
    if (available !== null) return Promise.resolve(available);
    return new Promise((resolve) => {
      const child = spawn(pythonBin(), ['-c', 'import pymupdf'], { stdio: 'ignore' });
      child.on('error', () => { available = false; resolve(false); });
      child.on('close', (code) => { available = code === 0; resolve(available); });
    });
  }

  function run(payload) {
    return new Promise((resolve, reject) => {
      const child = spawn(pythonBin(), [path.join(ROOT, 'lib', 'pdf_text_edit.py')],
        { stdio: ['pipe', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error('PDF text editing timed out. Please try a smaller PDF.'));
      }, 60000);
      child.stdout.on('data', (d) => { out += d; });
      child.stderr.on('data', (d) => { err += d; });
      child.on('error', (e) => { clearTimeout(timer); reject(e); });
      child.on('close', () => {
        clearTimeout(timer);
        try { resolve(JSON.parse(out.trim().split('\n').pop())); }
        catch { reject(new Error(err.slice(0, 200) || 'PDF edit failed.')); }
      });
      child.stdin.end(JSON.stringify(payload));
    });
  }

  function markUnavailable() { available = false; }

  return { checkAvailable, run, markUnavailable };
}

module.exports = { createPdfTextEditService };
