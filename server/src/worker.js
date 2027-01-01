import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { redis, connectRedis, QUEUE_KEY } from './redis.js';
import { query } from './db.js';
import { getObjectBuffer, uploadBuffer } from './s3.js';

const execFileAsync = promisify(execFile);

async function processDocumentJob(job) {
  const { jobId, fileId, itemId, objectKey, ext } = job;
  await query("UPDATE conversion_jobs SET status = 'processing', updated_at = NOW() WHERE id = $1", [jobId]);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reestroteka-doc-'));
  try {
    const srcBuf = await getObjectBuffer(objectKey);
    const srcPath = path.join(tmpDir, `source.${ext}`);
    fs.writeFileSync(srcPath, srcBuf);

    let pdfPath = srcPath;
    if (ext === 'docx' || ext === 'pptx') {
      await execFileAsync('libreoffice', [
        '--headless', '--convert-to', 'pdf', '--outdir', tmpDir, srcPath
      ], { timeout: 90000 });
      pdfPath = path.join(tmpDir, 'source.pdf');
    }

    const outPrefix = path.join(tmpDir, 'page');
    await execFileAsync('pdftoppm', ['-png', '-r', '144', pdfPath, outPrefix], { timeout: 90000 });

    const pageFiles = fs.readdirSync(tmpDir)
      .filter((f) => /^page-\d+\.png$/.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    await query('DELETE FROM item_slide_pages WHERE source_file_id = $1', [fileId]);
    for (let i = 0; i < pageFiles.length; i++) {
      const pageBuf = fs.readFileSync(path.join(tmpDir, pageFiles[i]));
      const slideKey = `slides/${itemId}/${fileId}/page-${String(i + 1).padStart(3, '0')}.png`;
      await uploadBuffer({ key: slideKey, body: pageBuf, contentType: 'image/png' });
      await query(
        'INSERT INTO item_slide_pages (item_id, source_file_id, page_num, object_key) VALUES ($1,$2,$3,$4)',
        [itemId, fileId, i + 1, slideKey]
      );
    }

    await query("UPDATE conversion_jobs SET status = 'done', error_text = NULL, updated_at = NOW() WHERE id = $1", [jobId]);
    console.log(`[worker] Converted ${fileId} -> ${pageFiles.length} PNG pages`);
  } catch (err) {
    await query("UPDATE conversion_jobs SET status = 'failed', error_text = $2, updated_at = NOW() WHERE id = $1", [jobId, String(err.message).slice(0, 500)]);
    console.error(`[worker] Job ${jobId} failed:`, err.message);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runLoop() {
  await connectRedis();
  console.log('[worker] Listening on queue:', QUEUE_KEY);
  while (true) {
    try {
      const res = await redis.blpop(QUEUE_KEY, 10);
      if (!res) continue;
      const job = JSON.parse(res[1]);
      if (job.type === 'convert_doc') {
        await processDocumentJob(job);
      }
    } catch (err) {
      console.error('[worker] Loop error:', err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

runLoop().catch((err) => {
  console.error('[worker] Fatal:', err);
  process.exit(1);
});
