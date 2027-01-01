import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  validateUploadMeta,
  sanitizeExternalUrl,
  csvCell,
  verifyCsrf
} from '../src/security.js';

test('scrypt password hashing verifies correct password and rejects wrong password', () => {
  const hash = hashPassword('SuperStrong!2027');
  assert.ok(hash.startsWith('scrypt:'));
  assert.equal(verifyPassword('SuperStrong!2027', hash), true);
  assert.equal(verifyPassword('wrong-password', hash), false);
  assert.equal(verifyPassword('SuperStrong!2027', 'invalid'), false);
});

test('upload validation allows safe PDF/DOCX/PNG and blocks scripts/SVG for regular uploads', () => {
  const pdf = validateUploadMeta({ fileName: 'report.pdf', mimeType: 'application/pdf', sizeBytes: 1024, purpose: 'attachment' });
  assert.equal(pdf.ok, true);
  assert.ok(pdf.objectKey.startsWith('attachment/'));

  const exe = validateUploadMeta({ fileName: 'hack.exe', mimeType: 'application/octet-stream', sizeBytes: 512, purpose: 'attachment' });
  assert.equal(exe.ok, false);

  const svgAttach = validateUploadMeta({ fileName: 'xss.svg', mimeType: 'image/svg+xml', sizeBytes: 512, purpose: 'media' });
  assert.equal(svgAttach.ok, false);

  const svgLogo = validateUploadMeta({ fileName: 'brand.svg', mimeType: 'image/svg+xml', sizeBytes: 512, purpose: 'logo' });
  assert.equal(svgLogo.ok, true);

  const traversal = validateUploadMeta({ fileName: '../../etc/passwd.pdf', mimeType: 'application/pdf', sizeBytes: 100, purpose: 'attachment' });
  assert.equal(traversal.ok, true);
  assert.equal(traversal.objectKey.includes('..'), false);
});

test('external URL sanitizer allows http/https and rejects javascript/data URIs', () => {
  assert.equal(sanitizeExternalUrl('https://vk.com/video-1_2'), 'https://vk.com/video-1_2');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), '');
});

test('CSV cell neutralizes spreadsheet formula injection', () => {
  assert.equal(csvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
  assert.equal(csvCell('+cmd'), '"\'+cmd"');
  assert.equal(csvCell('Normal "Title"'), '"Normal ""Title"""');
});

test('CSRF guard requires custom header and rejects foreign origins on mutating verbs', () => {
  assert.equal(verifyCsrf({ method: 'GET', headers: {} }), true);
  assert.equal(verifyCsrf({ method: 'POST', headers: {} }), false);
  assert.equal(verifyCsrf({ method: 'POST', headers: { 'x-requested-with': 'reestroteka', origin: 'https://evil.example' } }), false);
  assert.equal(verifyCsrf({ method: 'POST', headers: { 'x-requested-with': 'reestroteka', origin: 'http://localhost:8080' } }), true);
});
