import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { cloudinaryConfigured, deleteManagedImages, managedPublicId, uploadImage } from '../../src/models/cloudinary.ts';
import { issueUpload, verifyUpload, promoteUpload } from '../../src/models/cloudinary.ts';
import { uploadProfile } from '../../src/controllers/admin/uploads.controller.ts';

test('Upload policies cover existing editor fields and reject other combinations', () => {
  assert.equal(uploadProfile('team-edit.php','image'),'team');
  assert.equal(uploadProfile('content-edit.php','image'),'sponsor');
  assert.equal(uploadProfile('post-edit.php','image'),'post');
  assert.equal(uploadProfile('post-edit.php','gallery[]'),'activity');
  assert.equal(uploadProfile('settings.php','gallery[]'),'gallery');
  for (const field of ['banner_upload','about_banner_upload','about_banner_slide_upload_3','banner_slide_upload_0']) {
    assert.equal(uploadProfile('settings.php',field),'banner');
  }
  for (const field of ['hero_image_upload','about_hero_upload']) assert.equal(uploadProfile('settings.php',field),'hero');
  assert.throws(()=>uploadProfile('settings.php','banner_slide_upload_4'));
  assert.throws(()=>uploadProfile('team-edit.php','gallery[]'));
});

test('Direct tickets are restricted to the session and field, and expire', () => {
  const grant = issueUpload('session-a','gallery[]','activity',1024,'image/png');
  assert(!JSON.stringify(grant).includes('test-secret'));
  assert.match(grant.params.public_id, /^clb-golf\/pending\/[a-f0-9]{32}$/);
  assert.equal(verifyUpload(grant.ticket,'session-a','gallery[]','activity'),grant.params.public_id);
  assert.throws(()=>verifyUpload(grant.ticket,'session-b','gallery[]','activity'));
  assert.throws(()=>verifyUpload(grant.ticket,'session-a','image','activity'));
  assert.throws(()=>verifyUpload(grant.ticket,'session-a','gallery[]','gallery'));
  assert.throws(()=>verifyUpload(grant.ticket+'a','session-a','gallery[]','activity'));
  assert.throws(()=>verifyUpload(grant.ticket,'session-a','gallery[]','activity',Date.now()+3600000));
  assert.throws(()=>issueUpload('a','image','team',10485761,'image/jpeg'));
  assert.throws(()=>issueUpload('a','image','team',42,'image/svg+xml'));
});

test('Oversized staged images are removed even if the browser understated their size', async () => {
  const calls:string[]=[];
  globalThis.fetch=async (url,options)=>{
    calls.push(String(url));
    const body=options?.body as URLSearchParams;
    return Response.json(String(url).endsWith('/rename') ?
      { public_id:body.get('to_public_id'),format:'png',version:1,bytes:10485761,width:100,height:100,resource_type:'image' } :
      {result:'ok'});
  };
  await assert.rejects(promoteUpload('clb-golf/pending/'+'a'.repeat(32),'team'));
  assert.equal(calls.length,2);
  assert(calls[1].endsWith('/destroy'));
});

const originalFetch = globalThis.fetch;
const originalEnv = {
  APP_ENV: process.env.APP_ENV,
  CLOUDINARY_API_BASE: process.env.CLOUDINARY_API_BASE,
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
};

beforeEach(() => {
  process.env.APP_ENV = 'test';
  process.env.CLOUDINARY_API_BASE = 'http://127.0.0.1:9999';
  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
  process.env.CLOUDINARY_API_KEY = 'test-key';
  process.env.CLOUDINARY_API_SECRET = 'test-secret';
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test('Cloudinary upload is signed, optimized and restricted to managed images', async () => {
  let uploadedPublicId = '';
  let destroyedPublicId = '';
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith('/image/upload')) {
      assert(init?.body instanceof FormData);
      const body = init.body;
      uploadedPublicId = String(body.get('public_id'));
      assert.match(uploadedPublicId, /^clb-golf\/activity\/[a-f0-9]{32}$/);
      assert.equal(body.get('format'), 'webp');
      assert.equal(body.get('overwrite'), 'false');
      assert.equal(body.get('transformation'), 'c_limit,w_2000,h_2000/q_80');
      assert.match(String(body.get('signature')), /^[a-f0-9]{40}$/);
      return Response.json({
        secure_url: `https://res.cloudinary.com/test-cloud/image/upload/v1770000000/${uploadedPublicId}.webp`,
        public_id: uploadedPublicId,
        format: 'webp',
      });
    }
    assert(url.endsWith('/image/destroy'));
    assert(init?.body instanceof URLSearchParams);
    destroyedPublicId = String(init.body.get('public_id'));
    assert.equal(init.body.get('invalidate'), 'true');
    assert.match(String(init.body.get('signature')), /^[a-f0-9]{40}$/);
    return Response.json({ result: 'ok' });
  };

  assert.equal(cloudinaryConfigured(), true);
  const url = await uploadImage('activity', 'image/png', Buffer.from('fixture'));
  assert.equal(managedPublicId(url), uploadedPublicId);
  assert.equal(managedPublicId(url.replace('/test-cloud/', '/another-cloud/')), null);
  assert.equal(managedPublicId('https://res.cloudinary.com/test-cloud/image/upload/v1/not-managed/image.webp'), null);
  await deleteManagedImages([url, url, 'https://example.com/image.webp']);
  assert.equal(destroyedPublicId, uploadedPublicId);
});

test('Cloudinary rejects oversized and unsupported uploads before the network call', async () => {
  globalThis.fetch = async () => { throw new Error('fetch should not run'); };
  await assert.rejects(uploadImage('activity', 'image/png', Buffer.alloc(10 * 1024 * 1024 + 1)), /10 MB/);
  await assert.rejects(uploadImage('unknown', 'image/png', Buffer.from('fixture')), /không hợp lệ/);
  await assert.rejects(uploadImage('post', 'image/svg+xml', Buffer.from('<svg/>')), /không hợp lệ/);
});
