// PostgreSQL executes the real schema. Supabase's HTTP gateway/legacy Storage
// and Cloudinary's upload API are emulated locally; no real services are used.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const net = require("node:net");
const { spawn, execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { PGlite } = require(process.env.UI_PGLITE_MODULE || "@electric-sql/pglite");
const run = promisify(execFile);
const root = path.resolve(__dirname, "../..");
const node = process.execPath;
const secret = "sb_secret_local_integration_fixture";
const password = "ui-review-password-42";
  const cloudinaryKey = "cloudinary-test-key";
const tables = ["posts", "members", "sponsors", "about_sections", "settings", "admin_users", "admin_login_attempts", "public_blog_submission_attempts"];
const identifier = value => {
  assert.match(value, /^[a-z_][a-z0-9_]*$/);
  return '"' + value + '"';
};
const freePort = async () => {
  const listener = net.createServer();
  await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
};

(async () => {
  const db = new PGlite();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "clb-supabase-test-"));
  fs.mkdirSync(path.join(temp, "sessions"));
  const fixtureUploads = path.join(temp, "uploads");
  fs.mkdirSync(fixtureUploads);
  for (const name of ["post-7de2e18be70536d2235f167f.jpg", "team-6cecb1bc08bd5acca46b7c01.jpg"]) {
    fs.copyFileSync(path.join(root, "public/Image/act-1.jpg"), path.join(fixtureUploads, name));
  }
  let server, web, failBackend = false, storageUploadError = null, cloudinaryUploadError = null;
  const objects = new Map();
  const cloudinaryObjects = new Map();
  const operations = [];
  let queue = Promise.resolve();
  try {
    await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table public.site_data(name text primary key,payload jsonb); insert into public.site_data values('keep', '{\"keep\":true}');");
    const ddl = fs.readFileSync(path.join(root, "database/supabase-setup.sql"), "utf8");
    await db.exec(ddl);
    const blogMigration = fs.readFileSync(path.join(root, "database/migrations/supabase-public-blog.sql"), "utf8");
    await db.exec(blogMigration);
    await db.exec(blogMigration);
    await db.exec("alter table public.posts drop column video_uid");
    const videoMigration = fs.readFileSync(path.join(root, "database/migrations/supabase-youtube-video.sql"), "utf8");
    await db.exec(videoMigration);
    await db.exec(videoMigration);
    assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='posts' and column_name='video_uid'")).rows[0].n,1,"YouTube video migration adds the post column and can be rerun");
    await db.exec("alter table public.members drop column direction; alter table public.members drop column support_needs; alter table public.members drop column expertise");
    const studentMigration = fs.readFileSync(path.join(root, "database/migrations/supabase-student-fields.sql"), "utf8");
    await db.exec(studentMigration);
    await db.exec(studentMigration);
    assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='members' and column_name in ('direction','support_needs','expertise')")).rows[0].n,3,"Student fields migration adds all columns and can be rerun");
    await db.exec("alter table public.members drop column board_term; alter table public.members drop column term_order; alter table public.members drop column role_title; alter table public.settings drop column current_board_label");
    const boardMigration = fs.readFileSync(path.join(root, "database/migrations/supabase-board-terms.sql"), "utf8");
    await db.exec(boardMigration);
    await db.exec(boardMigration);
    assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='members' and column_name in ('board_term','term_order','role_title')")).rows[0].n,3,"Board migration adds member columns and can be rerun");
    assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='settings' and column_name='current_board_label'")).rows[0].n,1,"Board migration adds current term label");
    await db.exec("alter table public.settings drop column header_label; alter table public.settings drop column header_title; alter table public.settings drop column banner_image");
    const brandingMigration = fs.readFileSync(path.join(root, "database/migrations/supabase-branding-settings.sql"), "utf8");
    await db.exec(brandingMigration);
    await db.exec(brandingMigration);
    assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='settings' and column_name in ('header_label','header_title','banner_image')")).rows[0].n,3,"Branding migration adds all settings fields and can be rerun");
    await db.exec("insert into public.settings(id,banner_image) values('main','assets/images/activity-800.webp')");
    await db.exec("alter table public.settings drop column about_banner_image; alter table public.settings drop column about_hero_image");
    const pageImagesMigration = fs.readFileSync(path.join(root, "database/migrations/supabase-home-about-images.sql"), "utf8");
    await db.exec(pageImagesMigration);
    await db.exec(pageImagesMigration);
    assert.equal((await db.query("select about_banner_image from public.settings where id='main'")).rows[0].about_banner_image,'assets/images/activity-800.webp',"About background starts with the previous shared background");
    assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='settings' and column_name in ('about_banner_image','about_hero_image')")).rows[0].n,2,"Page image migration adds independent About fields and can be rerun");
    await db.exec("alter table public.settings drop column banner_slides; alter table public.settings drop column about_banner_slides");
    const bannerSlidesMigration = fs.readFileSync(path.join(root, "database/migrations/supabase-banner-slides.sql"), "utf8");
    await db.exec(bannerSlidesMigration);
    await db.exec(bannerSlidesMigration);
    assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='settings' and column_name in ('banner_slides','about_banner_slides')")).rows[0].n,2,"Banner slideshow migration adds both page fields and can be rerun");
    await db.exec("delete from public.settings where id='main'");
    await db.exec("alter table public.settings drop column gallery");
    const siteGalleryMigration = fs.readFileSync(path.join(root, "database/migrations/supabase-site-gallery.sql"), "utf8");
    await db.exec(siteGalleryMigration);
    await db.exec(siteGalleryMigration);
    assert.equal((await db.query("select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='settings' and column_name='gallery'")).rows[0].n,1,"Site gallery migration adds the settings column and can be rerun");
    await db.exec("update storage.buckets set file_size_limit=5242880 where id='site-media'");
    await db.exec(ddl);
    await db.exec(fs.readFileSync(path.join(root, "database/migrations/supabase-showcase-video.sql"), "utf8"));
    assert.equal((await db.query("select file_size_limit::int as bytes from storage.buckets where id='site-media'")).rows[0].bytes,20*1024*1024,"Existing media bucket upgraded to 20 MB");
    assert.equal((await db.query("select count(*)::int as n from site_data")).rows[0].n, 1, "Legacy data retained");
    const sessionsSql = fs.readFileSync(path.join(root,"database/migrations/supabase-admin-sessions.sql"),"utf8");
    await db.exec(sessionsSql);
    await db.exec(sessionsSql);
    const hardening = fs.readFileSync(path.join(root,"database/migrations/supabase-session-hardening.sql"),"utf8");
    await db.exec(hardening);
    await db.exec(hardening);
    const sessionCalls = [];
    const quotaSql = fs.readFileSync(path.join(root,"database/migrations/supabase-upload-limits.sql"),"utf8");
    await db.exec(quotaSql);
    await db.exec(quotaSql);
    for (const role of ["authenticated","anon"]) {
      await db.exec("set role " + role);
      await assert.rejects(db.query("select * from public.admin_sessions"), /permission denied/);
      await assert.rejects(db.query("select * from public.admin_session_limits"), /permission denied/);
      await assert.rejects(db.query("select public.consume_upload_grant($1)",["e".repeat(64)]),/permission denied/);
      await assert.rejects(db.query("select public.admin_session('{}'::jsonb)"), /permission denied/);
      await db.exec("reset role");
    }
    await db.exec("set role anon");
    for (const table of tables) {
      await assert.rejects(db.query("select * from public." + identifier(table)), /permission denied/, table + " anonymous access denied");
    }
    await assert.rejects(db.query("select public.consume_admin_login_attempt($1)", ["a".repeat(64)]), /permission denied/);
    await assert.rejects(db.query("select public.consume_public_blog_submission($1,$2)", ["a".repeat(64),"b".repeat(64)]), /permission denied/);
    await db.exec("reset role");
    console.log("SQL rerun, grants, RLS and legacy data retention passed");

    server = http.createServer((request, response) => {
      const task = async () => {
        const url = new URL(request.url, "http://127.0.0.1");
        const parts = url.pathname.split("/").filter(Boolean);
      const send = (status, value, headers = {}) => {
        response.writeHead(status, {"Content-Type":"application/json", ...headers});
          response.end(JSON.stringify(value,(key,entry) =>
            (key === "date" || key === "expires_on") && typeof entry === "string" && /^\d{4}-\d{2}-\d{2}T/.test(entry)
              ? entry.slice(0,10) : entry));
        };
        if (parts.slice(0, 5).join("/") === "storage/v1/object/public/site-media") {
          const object = objects.get(decodeURIComponent(parts[5] || ""));
          if (!object) return send(404, {});
          response.writeHead(200, {"Content-Type": object.mime});
          return response.end(object.bytes);
        }
        if (parts[0] === "v1_1" && parts[1] === "test-cloud" && parts[2] === "image") {
          const chunks = [];
          for await (const chunk of request) chunks.push(chunk);
          const bytes = Buffer.concat(chunks);
          if (parts[3] === "upload") {
            if (cloudinaryUploadError) return send(cloudinaryUploadError.status, cloudinaryUploadError.body);
            const source = bytes.toString("latin1");
            const field = name => new RegExp('name="' + name + '"\\r\\n\\r\\n([^\\r\\n]+)').exec(source)?.[1] || "";
            const publicId = field("public_id");
            if (publicId.startsWith("clb-golf/pending/")) {
              assert.equal(field("type"),"authenticated");
              assert.equal(field("overwrite"),"false");
              const keys = ["allowed_formats","overwrite","public_id","timestamp","type"];
              const expected = require("node:crypto").createHash("sha1").update(keys.map(k=>k+"="+field(k)).join("&")+"cloudinary-test-secret").digest("hex");
              assert.equal(field("signature"),expected);
              cloudinaryObjects.set(publicId,{bytes:1024});
              return send(200,{public_id:publicId});
            }
            assert.match(publicId,/^clb-golf\/(?:activity|gallery|post|team|sponsor|banner|hero)\/[a-f0-9]{32}$/);
            assert.equal(field("api_key"),cloudinaryKey);
            assert.equal(field("format"),"webp");
            assert.equal(field("overwrite"),"false");
            assert.match(field("transformation"),/^c_limit,w_(?:1200|2000|2400),h_\d+\/q_(?:80|82)$/);
            assert.match(field("signature"),/^[a-f0-9]{40}$/);
            cloudinaryObjects.set(publicId,{requestBytes:bytes.length,transformation:field("transformation")});
            return send(200,{secure_url:"https://res.cloudinary.com/test-cloud/image/upload/v1770000000/"+publicId+".webp",public_id:publicId,format:"webp"});
          }
          if (parts[3] === "rename") {
            const params = new URLSearchParams(bytes.toString());
            const id = params.get("from_public_id"), target = params.get("to_public_id");
            assert.equal(params.get("type"),"authenticated");
            assert.equal(params.get("to_type"),"upload");
            assert.equal(params.get("overwrite"),"false");
            const asset = cloudinaryObjects.get(id);
            if (!asset) return send(404,{});
            cloudinaryObjects.delete(id);
            cloudinaryObjects.set(target,asset);
            return send(200,{...asset,public_id:target,width:50,height:25,version:1770000000,resource_type:"image",format:"png"});
          }
          if (parts[3] === "destroy") {
            const form = new URLSearchParams(bytes.toString());
            assert.equal(form.get("api_key"),cloudinaryKey);
            assert.equal(form.get("invalidate"),"true");
            assert.match(form.get("signature") || "",/^[a-f0-9]{40}$/);
            const existed = cloudinaryObjects.delete(form.get("public_id"));
            return send(200,{result:existed ? "ok" : "not found"});
          }
          return send(404,{});
        }
        if (request.headers.apikey !== secret) return send(401, {error:"Unauthorized"});
        assert.equal(request.headers.authorization, undefined, "New secret keys only in apikey");
        if (failBackend) return send(503, {error:"Unavailable"});
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        if (parts.slice(0, 4).join("/") === "storage/v1/object/site-media") {
          const name = decodeURIComponent(parts[4] || "");
          if (storageUploadError) return send(storageUploadError.status, storageUploadError.body);
          if (objects.has(name)) return send(400, {error:"Duplicate",statusCode:"409"});
          assert.equal(request.headers["x-upsert"], "false");
          objects.set(name, {bytes, mime:request.headers["content-type"]});
          return send(200, {Key:"site-media/" + name});
        }
        if (parts[0] !== "rest" || parts[1] !== "v1") return send(404, {});
        if (parts[2] === "rpc" && parts[3] === "consume_upload_grant") {
          const {account_key} = JSON.parse(bytes.toString());
          assert.match(account_key,/^[a-f0-9]{64}$/);
          const result = await db.query("select public.consume_upload_grant($1) as allowed",[account_key]);
          return send(200,result.rows[0].allowed);
        }
        if (parts[2] === "rpc" && parts[3] === "admin_session") {
          const { payload } = JSON.parse(bytes.toString());
          sessionCalls.push(payload.action);
          await db.exec("set role service_role");
          try {
            const result = await db.query("select public.admin_session($1::jsonb) as result",[JSON.stringify(payload)]);
            return send(200,result.rows[0].result);
          } finally { await db.exec("reset role"); }
        }
        if (parts[2] === "rpc" && parts[3] === "consume_admin_login_attempt") {
          const input = JSON.parse(bytes.toString());
          const result = await db.query("select public.consume_admin_login_attempt($1) as allowed", [input.attempt_key]);
          return send(200, result.rows[0].allowed);
        }
        if (parts[2] === "rpc" && parts[3] === "consume_public_blog_submission") {
          const input = JSON.parse(bytes.toString());
          const result = await db.query("select public.consume_public_blog_submission($1,$2) as allowed", [input.attempt_key,input.network_key]);
          return send(200, result.rows[0].allowed);
        }
        const table = parts[2];
        if (!tables.includes(table)) return send(404, {});
        const values = [];
        const conditions = [];
        for (const [field, filter] of url.searchParams) {
          if (["select","order","offset","limit","on_conflict"].includes(field)) continue;
          if (field==="or") {
            const date = /^\(expires_on\.is\.null,expires_on\.gte\.(\d{4}-\d{2}-\d{2})\)$/.exec(filter);
            assert(date);
            values.push(date[1]);
            conditions.push("(expires_on is null or expires_on >= $"+values.length+")");
            continue;
          }
          assert(filter.startsWith("eq."), "Expected equality filter");
          values.push(filter.slice(3));
          conditions.push(identifier(field) + " = $" + values.length);
        }
        const where = conditions.length ? " where " + conditions.join(" and ") : "";
        let rows;
        await db.exec("set role service_role");
        try {
          if (request.method === "GET") {
            const select = (url.searchParams.get("select") || "*").split(",").map(x => x === "*" ? "*" : identifier(x)).join(",");
            const order = (url.searchParams.get("order") || "id.asc").split(",").map(part => {
              const [column, direction, nulls] = part.split(".");
              return identifier(column) + (direction === "desc" ? " desc" : " asc") + (nulls === "nullslast" ? " nulls last" : "");
            }).join(",");
            const limit = Number(url.searchParams.get("limit") || 500);
            const offset = Number(url.searchParams.get("offset") || 0);
            assert(Number.isInteger(limit) && limit > 0 && Number.isInteger(offset) && offset >= 0);
            rows = (await db.query("select " + select + " from " + identifier(table) + where + " order by " + order + " limit " + limit + " offset " + offset, values)).rows;
            const total = String(request.headers.prefer || "").includes("count=exact")
              ? Number((await db.query("select count(*)::int as n from " + identifier(table) + where, values)).rows[0].n)
              : null;
            operations.push({method:request.method,table,count:rows.length,offset,limit,total});
            return send(200, rows, total === null ? {} : {"Content-Range": `${offset}-${offset + rows.length - 1}/${total}`});
          } else if (request.method === "POST") {
            const payload = JSON.parse(bytes.toString());
            const batch = Array.isArray(payload) ? payload : [payload];
            rows = [];
            for (const row of batch) {
              const columns = Object.keys(row);
              const ignore = String(request.headers.prefer).includes("resolution=ignore-duplicates");
              const sql = "insert into " + identifier(table) + "(" + columns.map(identifier).join(",") + ") values(" + columns.map((_, i) => "$" + (i + 1)).join(",") + ")" + (ignore ? " on conflict(id) do nothing" : "") + " returning *";
              rows.push(...(await db.query(sql, Object.values(row))).rows);
            }
          } else if (request.method === "PATCH") {
            assert(url.searchParams.has("id") && url.searchParams.has("version"), "Update must check version");
            const row = JSON.parse(bytes.toString());
            const sets = Object.entries(row).map(([column, value]) => {
              values.push(value);
              return identifier(column) + " = $" + values.length;
            }).join(",");
            rows = (await db.query("update " + identifier(table) + " set " + sets + where + " returning *", values)).rows;
          } else if (request.method === "DELETE") {
            if (table !== "admin_login_attempts") assert(url.searchParams.has("version"), "Delete must check version");
            rows = (await db.query("delete from " + identifier(table) + where + " returning *", values)).rows;
          } else return send(405, {});
          operations.push({method:request.method,table,count:rows.length});
          return send(200, rows);
        } catch (error) {
          return send(error.code === "23505" ? 409 : 400, {error:"Database rejected the request",code:error.code});
        } finally { await db.exec("reset role"); }
      };
      queue = queue.then(task).catch(error => {
        console.error(error);
        if (!response.headersSent) response.writeHead(500);
        response.end();
      });
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const api = "http://127.0.0.1:" + server.address().port;
    const env = {...process.env, APP_ENV:"test", APP_PREVIEW_MODE:"false", APP_UPLOAD_DIR:fixtureUploads, SUPABASE_URL:api, SUPABASE_SECRET_KEY:secret, CLOUDINARY_API_BASE:api, CLOUDINARY_CLOUD_NAME:"test-cloud", CLOUDINARY_API_KEY:cloudinaryKey, CLOUDINARY_API_SECRET:"cloudinary-test-secret", ADMIN_SETUP_PASSWORD:password};
    const nodeRun = (file, args = [], extra = {}) => run(node, ["--experimental-strip-types",file, ...args], {cwd:root, env:{...env,...extra}, maxBuffer:1024*1024});
    await nodeRun("scripts/migrate-supabase.ts", ["--apply"]);
    const initialCount = (await db.query("select count(*)::int as n from posts")).rows[0].n;
    assert(initialCount > 0);
    const memberCount = (await db.query("select count(*)::int as n from members")).rows[0].n;
    await nodeRun("scripts/migrate-supabase.ts", ["--apply"]);
    assert.equal((await db.query("select count(*)::int as n from posts")).rows[0].n, initialCount);
    assert.equal((await db.query("select max(version)::int as n from posts")).rows[0].n, 1, "Import rerun does not overwrite");
    assert((await db.query("select image from members where image <> '' limit 1")).rows[0].image.startsWith(api + "/storage/"));
    await nodeRun("scripts/create-admin.ts", ["--username","admin"]);
    await nodeRun("scripts/create-admin.ts", ["--username","editor","--role","editor"]);
    await assert.rejects(nodeRun("scripts/create-admin.ts", ["--username","admin"]));
    await nodeRun("scripts/check-supabase.ts");
    console.log("Import, repeat import, image migration and account creation passed");

    // Check the row limit at the API boundary: second page is required.
    await db.exec("insert into members(id,type,name,sort_order) select 'page_'||g, 'student','Pagination fixture',g from generate_series(1,501) g");
    const many = await run(node, ["--experimental-strip-types","-e","import('./src/models/repository.ts').then(async m=>console.log((await m.members()).length))"], {cwd:root,env});
    assert.equal(Number(many.stdout), memberCount + 501);
    const studentTotal = Number((await db.query("select count(*)::int as n from members where type='student'")).rows[0].n);
    const paged = await run(node, ["--experimental-strip-types","-e","import('./src/models/member.model.ts').then(async m=>console.log(JSON.stringify(await m.publicStudentsPage(2,10))))"], {cwd:root,env});
    const pageResult = JSON.parse(paged.stdout.trim());
    assert.equal(pageResult.rows.length, 10, "Student API returns only one page");
    assert.equal(pageResult.total, studentTotal, "Student API returns the exact total");
    await db.exec("delete from members where id like 'page_%'");
    console.log("Data API pagination beyond 500 records passed");
    const webPort = await freePort();
    const vercel = process.env.TEST_VERCEL_ENTRY === "1";
    const entry = vercel
      ? ["--no-experimental-require-module", "--input-type=module", "-e", "import {createServer} from 'node:http'; import handler from './api/index.mjs'; createServer(handler).listen(Number(process.env.PORT), '127.0.0.1');"]
      : ["src/server.ts"];
    web = spawn(node, ["--experimental-strip-types", ...entry], {cwd:root,env:{...env,VERCEL:vercel ? "1" : "0",PORT:String(webPort),APP_SESSION_DIR:path.join(temp,"sessions")},stdio:["ignore","ignore","pipe"],windowsHide:true});
    let runtimeErrors = "", diagnostics = "";
    web.stderr.on("data", bytes => { diagnostics += bytes.toString(); });
    web.stderr.on("data", bytes => { const line = bytes.toString(); if (/TypeError|ReferenceError|SyntaxError|uncaughtException/.test(line)) runtimeErrors += line; });
    const base = "http://127.0.0.1:" + webPort;
    for (let attempt = 0; ; attempt++) {
      try { await fetch(base + "/admin/login.php"); break; }
      catch (error) { if (attempt > 30) throw error; await new Promise(resolve => setTimeout(resolve,100)); }
    }
    const sessionsBefore = fs.readdirSync(path.join(temp,"sessions")).length;
    for (let i=0;i<3;i++) assert.equal((await fetch(base+"/admin/index.php",{redirect:"manual"})).status,302);
    assert.equal(fs.readdirSync(path.join(temp,"sessions")).length,sessionsBefore,"Anonymous admin redirects do not create sessions");
    const unauthUpload = new FormData();
    const uploadTemp = path.join(os.tmpdir(),"clb-golf-upload");
    const beforeUploadFiles = new Set(fs.existsSync(uploadTemp) ? fs.readdirSync(uploadTemp) : []);
    unauthUpload.append("image",new Blob([Buffer.alloc(65536)],{type:"image/png"}),"unauthorized.png");
    assert.equal((await fetch(base+"/admin/post-edit.php",{method:"POST",body:unauthUpload,redirect:"manual"})).status,302,"Unauthenticated upload rejected before parsing");
    assert.equal((await fetch(base+"/admin/login.php",{method:"POST",body:unauthUpload,redirect:"manual"})).status,400,"Login rejects multipart");
    assert.deepEqual(new Set(fs.existsSync(uploadTemp) ? fs.readdirSync(uploadTemp) : []),beforeUploadFiles,"Unauthorized upload did not create a temporary image");
    const cssResponse = await fetch(base + "/CSS/site.css",{headers:{"Accept-Encoding":"gzip"}});
    assert.equal(cssResponse.headers.get("content-encoding"),"gzip","CSS is compressed in transit");
    assert(Number(cssResponse.headers.get("content-length")) < fs.statSync(path.join(root,"public/CSS/site.css")).size/2,"Compressed CSS is smaller than the original");
    const cssEtag = cssResponse.headers.get("etag");
    assert(cssEtag && (await cssResponse.text()).includes(".student-card"));
    assert.equal((await fetch(base + "/CSS/site.css",{headers:{"Accept-Encoding":"gzip","If-None-Match":cssEtag}})).status,304,"Unchanged CSS returns 304");
    const htmlResponse = await fetch(base + "/Students.php",{headers:{"Accept-Encoding":"gzip"}});
    assert.equal(htmlResponse.headers.get("content-encoding"),"gzip","Public HTML is compressed in transit");
    assert((await htmlResponse.text()).includes("Hỗ trợ sinh viên"));
    let cookie = "";
    const request = async (route, form = null) => {
      const response = await fetch(base + route, {
        method:form ? "POST" : "GET", redirect:"manual",
        headers:{...(cookie ? {Cookie:cookie} : {}), ...(form && !(form instanceof FormData) ? {"Content-Type":"application/x-www-form-urlencoded"} : {})},
        body:form instanceof FormData ? form : form ? new URLSearchParams(form) : undefined,
      });
      const nextCookie = response.headers.get("set-cookie");
      if (nextCookie) cookie = nextCookie.split(";")[0];
      return {status:response.status, html:await response.text(), location:response.headers.get("location"),requestId:response.headers.get("x-request-id")};
    };
    const startHome = operations.length;
    assert.equal((await request("/")).status,200);
    const homeReads = operations.slice(startHome);
    console.log("Home reads",homeReads.map(r=>r.table+":"+r.count).join(","));
    assert.equal(homeReads.length,5);
    assert.equal(homeReads.find(r=>r.table==="members").limit,3);
    assert.equal(homeReads.find(r=>r.table==="sponsors").limit,1);
    assert(homeReads.some(r=>r.table==="posts" && r.limit===3));
    const field = (html, name) => {
      const match = html.match(new RegExp('name="' + name + '"[^>]*value="([^"]*)"'));
      assert(match, "Missing form field " + name);
      return match[1];
    };
    const login = async username => {
      const page = await request("/admin/login.php");
      return request("/admin/login.php", {token:field(page.html,"token"),username,password});
    };
    const loginPage = await request("/admin/login.php");
    const preLogin = cookie;
    const badLogin = await request("/admin/login.php",{token:field(loginPage.html,"token"),username:"admin",password:"123"});
    assert.equal(badLogin.status,200);
    assert(badLogin.html.includes("Tên đăng nhập hoặc mật khẩu không đúng"));
    assert.equal((await login("admin")).status,302);
    assert.notEqual(cookie,preLogin);
    if (vercel) {
      // The readiness probe also opens an anonymous login form.
      const rows = (await db.query("select * from admin_sessions where admin_id is not null")).rows;
      assert.equal(rows.length,1);
      assert.equal(rows[0].token_hash,require("node:crypto").createHash("sha256").update(cookie.slice(8)).digest("hex"));
      assert(!JSON.stringify(rows).includes(cookie.slice(8)));
      assert.equal(fs.readdirSync(path.join(temp,"sessions")).length,0);
      const probe = await run(node, ["--input-type=module","-e",`
        import {Session} from './src/core/http.ts';
        const session = await Session.open({headers:{cookie:process.env.TEST_COOKIE}});
        if (!session.data.admin_id) process.exitCode = 1;
      `],{cwd:root,env:{...env,VERCEL:"1",TEST_COOKIE:cookie}});
      assert.equal(probe.stderr,"");
      assert.equal((await fetch(base+"/admin/posts.php",{headers:{cookie:preLogin},redirect:"manual"})).status,302);
      failBackend = true;
      assert.equal((await request("/admin/posts.php")).status,503);
      failBackend = false;
    }
    assert.equal((await request("/admin/index.php")).status,200);
    if (vercel) {
      const count = operations.length;
      sessionCalls.length = 0;
      const activity = async () => (await db.query("select last_active_at::text as stamp from admin_sessions where admin_id is not null")).rows[0].stamp;
      const initial = await activity();
      assert.equal((await request("/Activities.php")).status,200);
      assert.deepEqual(sessionCalls,[]);
      assert.equal((await request("/admin/index.php")).status,200);
      assert.deepEqual(sessionCalls,["read"]);
      assert.equal(await activity(),initial,"No writes within five minutes");
      assert(!operations.slice(count).some(op=>op.table==="admin_users"));
      await db.exec("update admin_sessions set last_active_at=now()-interval '6 minutes' where admin_id is not null");
      assert.equal((await request("/admin/index.php")).status,200);
      assert.equal((await db.query("select last_active_at > now()-interval '1 minute' as fresh from admin_sessions where admin_id is not null")).rows[0].fresh,true);
      console.log("One authentication RPC, no account fetch, five minute refresh passed");
    }
    const attemptKey = "b".repeat(64);
    for (let index=0;index<11;index++) {
      assert.equal((await db.query("select consume_admin_login_attempt($1) as allowed",[attemptKey])).rows[0].allowed, index < 10);
    }
    console.log("Login, default-password rejection and shared throttling passed");

    const editor = await request("/admin/post-edit.php?kind=activity");
    const form = {token:field(editor.html,"token"),id:"",version:"1",kind:"activity",title:"Hoạt động kiểm thử Supabase",excerpt:"Nội dung kiểm thử",content:"Nội dung không ghi vào dữ liệu thật.",author:"CLB",role:"CLB",date:"14/10/2026",status:"draft"};
    const forgedVideoPage = await request("/admin/post-edit.php?kind=activity");
    const forgedVideo = await request("/admin/post-edit.php",{...form,title:"Video không hợp lệ",youtube_url:"https://youtube.com.evil.example/watch?v=M7lc1UVf-VE",token:field(forgedVideoPage.html,"token")});
    assert.equal(forgedVideo.status,200,"Non-YouTube video URL is rejected");
    assert(forgedVideo.html.includes("Liên kết YouTube không hợp lệ"));
    assert.equal((await db.query("select count(*)::int as n from posts where title='Video không hợp lệ'")).rows[0].n,0);
    const withGallery = (base, gallery, removed = [], cover = "", positions = []) => {
      const data = new FormData();
      for (const [key,value] of Object.entries(base)) data.append(key,value);
      gallery.forEach((url,index) => {
        data.append("gallery_keep[]",url);
        data.append("gallery_position[]",String(positions[index] || index + 1));
      });
      removed.forEach(url => data.append("gallery_remove[]",url));
      if (cover) data.append("gallery_cover",cover);
      return data;
    };
    const uploadedForm = new FormData();
    for (const [key,value] of Object.entries(form)) uploadedForm.append(key,value);
    uploadedForm.append("youtube_url","https://youtu.be/M7lc1UVf-VE?si=test");
    const photo = fs.readFileSync(path.join(root,"tests/fixtures/upload.png"));
    const signInput = {action:"sign",token:form.token,page:"post-edit.php",field:"gallery[]",mime:"image/png",size:String(photo.length)};
    const sign = params=>request("/admin/upload.php",{...signInput,...params});
    assert.equal((await sign({token:"no"})).status,403);
    assert.equal((await sign({field:"banner_upload"})).status,400);
    assert.equal((await sign({size:10485761})).status,400);
    const quotaKey = require("node:crypto").createHmac("sha256",secret)
      .update("upload-grant:"+(await db.query("select id from admin_users where username='admin'")).rows[0].id).digest("hex");
    for (let i=0;i<59;i++) assert((await db.query("select public.consume_upload_grant($1) as ok",[quotaKey])).rows[0].ok);
    assert.equal((await sign({})).status,200);
    assert.equal((await sign({})).status,429);
    await db.query("update admin_session_limits set window_start=now()-interval '16 minutes' where id=$1",[quotaKey]);
    const stage = async () => {
      const grant = await sign({});
      assert.equal(grant.status,200);
      assert(!grant.html.includes("cloudinary-test-secret"));
      const {endpoint,params,ticket} = JSON.parse(grant.html);
      const data = new FormData();
      for (const [k,v] of Object.entries(params)) data.append(k,v);
      data.append("file",new Blob([photo],{type:"image/png"}),"test.png");
      assert.equal((await fetch(endpoint,{method:"POST",body:data})).status,200);
      return ticket;
    };
    const direct = withGallery({...form,title:"Direct album"},[],[],"new:1");
    for (let i=0;i<2;i++) direct.append("direct_upload","gallery[]:"+await stage());
    assert.equal((await request("/admin/post-edit.php",direct)).status,302);
    const album = (await db.query("select * from posts where title='Direct album'")).rows[0];
    assert.equal(album.gallery.length,2);
    assert.equal(album.image,album.gallery[1]);
    assert.match(album.image,/c_limit,w_2000\/q_80\/v1770000000\/clb-golf\/activity\/[a-f0-9]{32}\.webp$/);
    assert.equal((await request("/admin/post-edit.php",direct)).status,200,"Replayed staging IDs cannot be published twice");
    assert.equal((await db.query("select * from posts where title='Direct album'")).rows.length,1);
    assert.equal((await request("/admin/post-delete.php",{id:album.id,version:album.version,token:form.token})).status,302);
    assert(album.gallery.every(url=>!cloudinaryObjects.has(url.match(/v\d+\/(.*)\.webp$/)[1])));
    const invalid = withGallery({...form,title:""},[]);
    invalid.append("direct_upload","gallery[]:"+await stage());
    assert.equal((await request("/admin/post-edit.php",invalid)).status,200);
    assert(![...cloudinaryObjects.keys()].some(id=>id.startsWith("clb-golf/pending/")));
    const abandoned = await stage();
    assert.equal((await sign({action:"discard",ticket:abandoned})).status,200);
    assert(![...cloudinaryObjects.keys()].some(id=>id.startsWith("clb-golf/pending/")));
    console.log("Signed upload, cover selection, replay rejection and pending cleanup passed");
    for (let index=0;index<3;index++) uploadedForm.append("gallery[]",new Blob([photo],{type:"image/png"}),"image-"+index+".png");
    uploadedForm.append("gallery_cover","new:1");
    assert.equal((await request("/admin/post-edit.php",uploadedForm)).status,302);
    let post = (await db.query("select * from posts where title=$1",[form.title])).rows[0];
    assert(post);
    assert.equal(post.gallery.length,3,"Activity album stores three images");
    assert.equal(post.image,post.gallery[1],"Selected cover is saved");
    assert.equal(post.video_uid,"M7lc1UVf-VE","YouTube URL is stored as a video ID");
    assert(post.image.startsWith("https://res.cloudinary.com/test-cloud/image/upload/v1770000000/clb-golf/activity/"));
    assert(cloudinaryObjects.has(post.image.match(/v\d+\/(.*)\.webp$/)[1]),"Uploaded image is stored by Cloudinary");
    assert.equal((await request("/detail.php?type=activities&id="+post.id)).status,404);
    assert(!(await request("/Activities.php")).html.includes(form.title));
    const saveA = {...form,id:post.id,version:"1",status:"published",title:"Hoạt động Supabase đã xuất bản",youtube_url:"https://www.youtube.com/watch?v=M7lc1UVf-VE"};
    assert.equal((await request("/admin/post-edit.php?id="+post.id,withGallery(saveA,post.gallery,[],post.image))).status,302);
    post = (await db.query("select * from posts where id=$1",[post.id])).rows[0];
    assert.equal(post.version,2);
    assert((await request("/")).html.includes(saveA.title));
    assert((await request("/Activities.php")).html.includes(saveA.title));
    assert.equal((await request("/detail.php?type=activities&id="+post.id)).status,200);
    assert((await request("/detail.php?type=activities&id="+post.id)).html.includes("https://www.youtube-nocookie.com/embed/M7lc1UVf-VE"),"Published activity embeds its YouTube video");
    const stale = {...saveA,version:"1",title:"Không được ghi đè"};
    const conflict = await request("/admin/post-edit.php?id="+post.id,withGallery(stale,post.gallery,[post.image]));
    assert.equal(conflict.status,200);
    assert(conflict.html.includes("người khác sửa"));
    assert.equal((await db.query("select title from posts where id=$1",[post.id])).rows[0].title,saveA.title);
    assert.equal((await db.query("select image from posts where id=$1",[post.id])).rows[0].image,post.image,"Conflict keeps the existing cover");
    const imageEditor = await request("/admin/post-edit.php?id="+post.id);
    assert(imageEditor.html.includes('name="gallery_keep[]"'),"Existing album can be edited");
    const updateGallery = {...saveA,version:"2",token:field(imageEditor.html,"token")};
    const removedGalleryPublicId = post.gallery[1].match(/v\d+\/(.*)\.webp$/)[1];
    assert.equal((await request("/admin/post-edit.php?id="+post.id,withGallery(updateGallery,post.gallery,[post.gallery[1]],post.gallery[2],[2,3,1]))).status,302);
    post = (await db.query("select * from posts where id=$1",[post.id])).rows[0];
    assert.equal(post.gallery.length,2,"Image removed from album");
    assert.equal(cloudinaryObjects.has(removedGalleryPublicId),false,"Removed gallery image is deleted from Cloudinary");
    assert.equal(post.image,post.gallery[0],"Cover follows album selection");
    assert.equal((await request("/detail.php?type=activities&id="+post.id)).html.match(/data-gallery-group="activity"/g).length,2,"Public article shows both remaining photos");
    assert.equal(post.version,3);
    const list = await request("/admin/posts.php?kind=activity");
    const statusToken = field(list.html,"token");
    const invalidDelete = await request("/admin/post-delete.php",{id:post.id,version:"3",token:"bad"});
    assert.equal(invalidDelete.status,302);
    assert.equal((await db.query("select count(*)::int as n from posts where id=$1",[post.id])).rows[0].n,1);
    const staleStatus = await request("/admin/post-status.php",{id:post.id,version:"1",token:statusToken});
    assert.equal(staleStatus.status,302,"Stale status change rejected");
    const statusChange = await request("/admin/post-status.php",{id:post.id,version:"3",token:statusToken});
    assert.equal(statusChange.status,302);
    assert.equal((await request("/detail.php?type=activities&id="+post.id)).status,404);
    const hidden = await request("/admin/post-edit.php?id="+post.id);
    const hiddenToken = field(hidden.html,"token");
    const deletedPostPublicIds = post.gallery.map(url => url.match(/v\d+\/(.*)\.webp$/)[1]);
    assert.equal((await request("/admin/post-delete.php",{id:post.id,version:"4",token:hiddenToken})).status,302);
    assert.equal((await db.query("select count(*)::int as n from posts where id=$1",[post.id])).rows[0].n,0);
    assert(deletedPostPublicIds.every(id => !cloudinaryObjects.has(id)),"Deleting a post deletes its managed Cloudinary images");
    assert.equal((await db.query("select count(*)::int as n from posts")).rows[0].n,initialCount);
    const forged = new FormData();
    const freshEditor = await request("/admin/post-edit.php?kind=activity");
    for (const [key,value] of Object.entries({...form,token:field(freshEditor.html,"token")})) forged.append(key,value);
    forged.append("gallery[]",new Blob(["not an image"],{type:"image/png"}),"fake.png");
    assert.equal((await request("/admin/post-edit.php",forged)).status,200);
    assert.equal((await db.query("select count(*)::int as n from posts")).rows[0].n,initialCount,"Server rejects fake image");
    const failedUploadPage = await request("/admin/post-edit.php?kind=activity");
    const failedUploadForm = new FormData();
    for (const [key,value] of Object.entries({...form,title:"Lỗi Storage kiểm thử",token:field(failedUploadPage.html,"token")})) failedUploadForm.append(key,value);
    failedUploadForm.append("gallery[]",new Blob([photo],{type:"image/png"}),"storage-error.png");
    cloudinaryUploadError = {status:400,body:{error:{http_code:400,message:"Rejected for test"}}};
    try {
      const failedUpload = await request("/admin/post-edit.php",failedUploadForm);
      assert.equal(failedUpload.status,200);
      assert(failedUpload.html.includes("HTTP 400, mã 400"),"Cloudinary error code is shown in admin");
    } finally { cloudinaryUploadError = null; }
    assert.equal((await db.query("select count(*)::int as n from posts where title=$1",["Lỗi Storage kiểm thử"])).rows[0].n,0);
    const largeImage = Buffer.concat([photo, Buffer.alloc(10*1024*1024-photo.length)]);
    const largePage = await request("/admin/post-edit.php?kind=activity");
    const largeForm = new FormData();
    for (const [key,value] of Object.entries({...form,title:"Ảnh 10 MB kiểm thử",token:field(largePage.html,"token")})) largeForm.append(key,value);
    largeForm.append("gallery[]",new Blob([largeImage],{type:"image/png"}),"large.png");
    assert.equal((await request("/admin/post-edit.php",largeForm)).status,302,"Image of exactly 10 MB accepted");
    const largePost = (await db.query("select gallery from posts where title=$1",["Ảnh 10 MB kiểm thử"])).rows[0];
    assert.equal(largePost.gallery.length,1);
    const tooLargePage = await request("/admin/post-edit.php?kind=activity");
    const tooLargeForm = new FormData();
    for (const [key,value] of Object.entries({...form,title:"Ảnh vượt 10 MB kiểm thử",token:field(tooLargePage.html,"token")})) tooLargeForm.append(key,value);
    tooLargeForm.append("gallery[]",new Blob([largeImage,Buffer.from([0])],{type:"image/png"}),"too-large.png");
    assert.equal((await request("/admin/post-edit.php",tooLargeForm)).status,200,"Image over 10 MB rejected");
    assert.equal((await db.query("select count(*)::int as n from posts where title=$1",["Ảnh vượt 10 MB kiểm thử"])).rows[0].n,0);
    const galleryUiPage = await request("/admin/post-edit.php?kind=activity");
    const galleryUiForm = new FormData();
    for (const [key,value] of Object.entries({...form,title:"Album giao diện kiểm thử",status:"published",token:field(galleryUiPage.html,"token")})) galleryUiForm.append(key,value);
    for (let index=0;index<5;index++) galleryUiForm.append("gallery[]",new Blob([photo],{type:"image/png"}),"gallery-"+index+".png");
    assert.equal((await request("/admin/post-edit.php",galleryUiForm)).status,302);
    const galleryUiId = (await db.query("select id from posts where title=$1",["Album giao diện kiểm thử"])).rows[0].id;
    env.UI_TEST_GALLERY_URL = "/detail.php?type=activities&id=" + galleryUiId;
    env.UI_TEST_GALLERY_EDIT_URL = "/admin/post-edit.php?id=" + galleryUiId;
    for (const [kind,route] of [["notification","/Notifications.php"],["blog","/Blog.php"]]) {
      const page = await request("/admin/post-edit.php?kind="+kind);
      const draft = {...form,kind,title:"Kiểm thử "+kind,status:"published",token:field(page.html,"token")};
      const browserForm = new FormData();
      for (const [key,entry] of Object.entries(draft)) browserForm.append(key,entry);
      browserForm.append("image",new Blob([],{type:"application/octet-stream"}),"");
      assert.equal((await request("/admin/post-edit.php",browserForm)).status,302);
      assert((await request(route)).html.includes(draft.title));
    }
    const blogId = (await db.query("select id from posts where title=$1",["Kiểm thử blog"])).rows[0].id;
    const blogEditor = await request("/admin/post-edit.php?id="+blogId);
    const blogUpload = new FormData();
    for (const [key,value] of Object.entries({...form,id:blogId,version:"1",kind:"blog",title:"Kiểm thử blog",status:"published",token:field(blogEditor.html,"token")})) blogUpload.append(key,value);
    blogUpload.append("image",new Blob([photo],{type:"image/png"}),"blog.png");
    assert.equal((await request("/admin/post-edit.php?id="+blogId,blogUpload)).status,302);
    assert((await db.query("select image from posts where id=$1",[blogId])).rows[0].image.includes("/clb-golf/post/"));
    const blogRemoveEditor = await request("/admin/post-edit.php?id="+blogId);
    const blogRemove = {...form,id:blogId,version:"2",kind:"blog",title:"Kiểm thử blog",status:"published",token:field(blogRemoveEditor.html,"token"),remove_image:"1"};
    assert.equal((await request("/admin/post-edit.php?id="+blogId,blogRemove)).status,302);
    assert.equal((await db.query("select image from posts where id=$1",[blogId])).rows[0].image,"","Single-image posts can remove their cover");
    const adminCookie = cookie;
    cookie = "";
    const publicBlogPage = await request("/Blog.php");
    assert(publicBlogPage.html.includes('name="author"') && publicBlogPage.html.includes('name="content"'),"Blog form available without login");
    const visitorForm = {started:field(publicBlogPage.html,"started"),token:field(publicBlogPage.html,"token"),author:"Khách ghé thăm",category:"Lời cảm ơn",title:"Cảm ơn CLB <script>alert(1)</script>",content:"Cảm ơn các anh chị đã giúp đỡ sinh viên. <script>alert(1)</script>",consent:"1"};
    assert.equal((await request("/Blog.php",{...visitorForm,token:"0".repeat(64)})).status,400,"Tampered form token rejected");
    assert.equal((await request("/Blog.php",{...visitorForm,content:"Quá ngắn"})).status,400,"Invalid visitor content rejected");
    assert.equal((await request("/Blog.php",{...visitorForm,consent:""})).status,400,"Submission requires explicit publication consent");
    await new Promise(resolve => setTimeout(resolve,2100));
    assert.equal((await request("/Blog.php",visitorForm)).status,302,"Anonymous visitor can submit");
    const visitorPost=(await db.query("select * from posts where title=$1",[visitorForm.title])).rows[0];
    assert(visitorPost && visitorPost.status === "draft" && visitorPost.kind === "blog" && visitorPost.role === "Lời cảm ơn");
    assert(!(await request("/Blog.php")).html.includes(visitorForm.title),"Submission stays hidden until approved");
    assert.equal((await request("/detail_blog.php?id="+visitorPost.id)).status,404,"Draft direct link stays private");
    cookie = adminCookie;
    const pendingPage = await request("/admin/posts.php?kind=blog");
    assert(pendingPage.html.includes("Cảm ơn CLB &lt;script&gt;"),"Visitor draft reaches admin list escaped");
    assert.equal((await request("/admin/post-status.php",{token:field(pendingPage.html,"token"),id:visitorPost.id,version:String(visitorPost.version)})).status,302,"Admin can approve visitor post");
    cookie = "";
    const approvedPage = await request("/Blog.php");
    assert(approvedPage.html.includes("Cảm ơn CLB &lt;script&gt;") && !approvedPage.html.includes("<script>alert(1)</script>"),"Approved title is escaped");
    const approvedDetail = await request("/detail_blog.php?id="+visitorPost.id);
    assert.equal(approvedDetail.status,200);
    assert(approvedDetail.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"),"Visitor body is rendered as plain text");
    for (let index=0; index<2; index++) assert.equal((await request("/Blog.php",{...visitorForm,title:"Cảm nghĩ thử giới hạn " + index})).status,302);
    assert.equal((await request("/Blog.php",{...visitorForm,title:"Cảm nghĩ vượt giới hạn"})).status,429,"Anonymous submission is limited across requests");
    cookie = adminCookie;
    console.log("Anonymous Blog submission, moderation, escaping and shared throttling passed");
    const pinnedPage = await request("/admin/post-edit.php?kind=notification");
    const pinnedNotice = {...form,kind:"notification",title:"Thông báo được ghim",date:"01/01/2020",status:"published",pinned:"1",expires_on:"31/12/2999",token:field(pinnedPage.html,"token")};
    assert.equal((await request("/admin/post-edit.php",pinnedNotice)).status,302);
    const expiredPage = await request("/admin/post-edit.php?kind=notification");
    const expiredNotice = {...form,kind:"notification",title:"Thông báo đã hết hạn",status:"published",pinned:"1",expires_on:"01/01/2000",token:field(expiredPage.html,"token")};
    assert.equal((await request("/admin/post-edit.php",expiredNotice)).status,302);
    const expiredId = (await db.query("select id from posts where title=$1",[expiredNotice.title])).rows[0].id;
    const notificationsHtml = (await request("/Notifications.php")).html;
    assert(notificationsHtml.includes(pinnedNotice.title));
    assert(notificationsHtml.indexOf(pinnedNotice.title) < notificationsHtml.indexOf("Kiểm thử notification"),"Pinned notification comes first");
    assert(!notificationsHtml.includes(expiredNotice.title),"Expired notification hidden from list");
    assert(!(await request("/")).html.includes(expiredNotice.title),"Expired notification hidden from home");
    assert.equal((await request("/search.php")).status,404,"Global search page removed");
    assert.equal((await request("/Sponsorship.php")).status,404,"Sponsorship page removed");
    assert.equal((await request("/detail.php?id="+expiredId)).status,404,"Expired direct link unavailable");
    assert.equal((await request("/detail.php?type=activities&id=1")).status,200,"Legacy activity link");
    assert.equal((await request("/detail_blog.php?id=1")).status,404,"Unused legacy sheet Blog remains a draft");
    console.log("All three article types, drafts, publish/hide/delete, CSRF, conflicts and old links passed");

    const member = (await db.query("select * from members order by id limit 1")).rows[0];
    const memberPage = await request("/admin/team-edit.php?id="+member.id);
    const memberForm = {id:member.id,version:String(member.version),token:field(memberPage.html,"token"),name:member.name,detail:"Cập nhật bản ghi riêng",position:member.position,type:member.type};
    assert.equal((await request("/admin/team-edit.php?id="+member.id,memberForm)).status,302);
    assert.equal((await db.query("select count(*)::int as n from members")).rows[0].n,memberCount);
    assert.equal((await db.query("select count(*)::int as n from members where version=2")).rows[0].n,1);
    const oldBoardPage = await request("/admin/team-edit.php?type=board");
    const oldBoardForm = {id:"",version:"1",type:"board",token:field(oldBoardPage.html,"token"),name:"Thành viên khóa cũ",position:"Ban điều hành",term_kind:"previous",board_term:"Khóa I (2020–2022)",term_order:"2020",role_title:"Trưởng ban",sort_order:"9",detail:"Giới thiệu kiểm thử"};
    assert.equal((await request("/admin/team-edit.php?type=board",oldBoardForm)).status,302);
    const oldBoard = (await db.query("select id,board_term,term_order,role_title,sort_order,version from members where name=$1",[oldBoardForm.name])).rows[0];
    assert.equal(oldBoard.board_term,oldBoardForm.board_term);
    assert.equal(oldBoard.term_order,2020);
    assert.equal(oldBoard.role_title,"Trưởng ban");
    assert.equal(oldBoard.sort_order,9);
    const boardHtml = (await request("/ExecutiveBoard.php")).html;
    assert(boardHtml.indexOf("Ban cố vấn") < boardHtml.indexOf("Ban điều hành khóa hiện tại"));
    assert(boardHtml.indexOf("Ban điều hành khóa hiện tại") < boardHtml.indexOf("Ban điều hành các khóa trước"));
    assert(boardHtml.includes(oldBoardForm.name));
    assert(boardHtml.includes('Trưởng ban'));
    assert.equal((await request("/admin/team-delete.php",{id:oldBoard.id,version:String(oldBoard.version),token:oldBoardForm.token})).status,302);
    const studentPage = await request("/admin/team-edit.php?type=student");
    assert(!studentPage.html.includes('name="image"'),"Student editor has no photo upload");
    const studentForm = {id:"",version:"1",type:"student",token:field(studentPage.html,"token"),name:"Sinh viên kiểm thử",school:"Trường Đại học A",major:"Kỹ thuật",direction:"Mục tiêu học tập và nghề nghiệp",support_needs:"Học bổng và thiết bị học tập",expertise:"Phát triển phần mềm"};
    const invalidStudent = await request("/admin/team-edit.php?type=student",{...studentForm,direction:""});
    assert.equal(invalidStudent.status,200,"Direction is required");
    assert.equal((await request("/admin/team-edit.php?type=student",studentForm)).status,302);
    const studentId = (await db.query("select id from members where name=$1",[studentForm.name])).rows[0].id;
    await db.query("update members set image=$1,detail=$2 where id=$3",["https://example.com/private-photo.jpg","Ghi chú riêng không công khai",studentId]);
    const studentsHtml = (await request("/Students.php")).html;
    assert(studentsHtml.includes('Hỗ trợ sinh viên'),"Public student page has support heading");
    for (const value of [studentForm.name,studentForm.school,studentForm.major]) assert(studentsHtml.includes(value),"Public page includes the approved student fields");
    for (const value of [studentForm.support_needs,"private-photo.jpg","Ghi chú riêng"]) assert(!studentsHtml.includes(value),"Public page hides private student fields and photo");
    const publicStudentCard = /<(?:a|article) class="student-card student-directory-card"[\s\S]*?<\/(?:a|article)>/.exec(studentsHtml);
    assert(publicStudentCard && !publicStudentCard[0].includes('<img') && !publicStudentCard[0].includes('student-initial'),"Student card exists and contains no image or initial avatar");
    assert(publicStudentCard[0].includes('Xem hồ sơ'),"Student card includes clear profile link");
    const profile = await request("/Students.php?id="+encodeURIComponent(studentId));
    for (const value of [studentForm.name,studentForm.direction,studentForm.school,studentForm.major,studentForm.expertise]) assert(profile.html.includes(value),"Profile shows the approved student fields");
    for (const value of [studentForm.support_needs,"private-photo.jpg","Ghi chú riêng"]) assert(!profile.html.includes(value),"Profile hides internal data and photos");
    const publicStudentProfile = /<main\b[^>]*\bstudent-profile\b[^>]*>[\s\S]*?<\/main>/.exec(profile.html);
    assert(publicStudentProfile && !publicStudentProfile[0].includes('<img') && !publicStudentProfile[0].includes('student-initial'),"Student profile content contains no image or initial avatar");
    const studentListHtml = (await request("/admin/team.php?type=student")).html;
    for (const value of [studentForm.school,studentForm.major,studentForm.support_needs,studentForm.expertise]) assert(studentListHtml.includes(value),"Student admin list includes private fields");
    const sponsorPage = await request("/admin/content-edit.php?type=sponsor");
    const sponsorForm = {id:"",version:"1",token:field(sponsorPage.html,"token"),title:"Tài trợ kiểm thử",excerpt:"Đóng góp kiểm thử",content:"Nội dung",date:"14/10/2026",sort_order:"99"};
    assert.equal((await request("/admin/content-edit.php?type=sponsor",sponsorForm)).status,302);
    assert((await request("/HonorList.php")).html.includes(sponsorForm.title));
    const aboutPage = await request("/admin/content-edit.php?type=about");
    assert.equal((await request("/admin/content-edit.php?type=about",{id:"",version:"1",token:field(aboutPage.html,"token"),section_key:"method",category:"",content:"Phương thức kiểm thử",sort_order:"99"})).status,302);
    assert((await request("/About.php")).html.includes("Phương thức kiểm thử"));
    const setting = await request("/admin/settings.php");
    const current = (await db.query("select * from settings where id='main'")).rows[0];
    const settingsForm = {...current,token:field(setting.html,"token"),email:"clb@example.com",contact:"Liên hệ kiểm thử",header_label:"Quỹ học bổng thử",header_title:"CLB THỬ VÀ NHỮNG NGƯỜI BẠN",banner_image:"assets/images/activity-800.webp",about_banner_image:"assets/images/hero-clb.jpg",hero_image:"Image/act-1.jpg",about_hero_image:"assets/images/activity-800.webp","banner_slide[]":["","","",""],"about_banner_slide[]":["","","",""]};
    const settingsFields = (row) => { const params = new URLSearchParams(); for (const [key,value] of Object.entries(row)) { if (Array.isArray(value)) value.forEach(item => params.append(key,String(item))); else params.append(key,String(value ?? "")); } return params; };
    for (const key of ["created_at","updated_at"]) delete settingsForm[key];
    assert.equal((await request("/admin/settings.php",settingsFields(settingsForm))).status,302);
    const staleSettingsForm = new FormData();
    for (const [key,value] of settingsFields(settingsForm)) staleSettingsForm.append(key,value);
    staleSettingsForm.append("banner_slide_upload_0",new Blob([photo],{type:"image/png"}),"stale-banner.png");
    const cloudinaryCount = cloudinaryObjects.size;
    const staleSettings = await request("/admin/settings.php",staleSettingsForm);
    assert.equal(staleSettings.status,200);
    assert(staleSettings.html.includes("Trang Cài đặt đã cũ"),"Stale settings report a specific conflict");
    assert.equal(cloudinaryObjects.size,cloudinaryCount,"Stale settings do not upload the selected photo");
    assert((await request("/contact.php")).html.includes("clb@example.com"));
    const brandedHome = (await request("/")).html;
    const brandedAbout = (await request("/About.php")).html;
    assert(brandedHome.includes("Quỹ học bổng thử") && brandedHome.includes("CLB THỬ VÀ NHỮNG NGƯỜI BẠN"),"Header branding follows admin settings");
    assert.equal((await db.query("select banner_image from settings where id='main'")).rows[0].banner_image,"assets/images/activity-800.webp","Home banner setting is saved");
    assert(brandedHome.includes('class="foundation-about-media"') && brandedHome.includes('src="Image/act-1.jpg"'),"Home about image follows admin settings");
    assert(brandedAbout.includes('about-banner-photo" data-hero-slide fetchpriority="high" src="assets/images/hero-clb.jpg"'),"About background is independent from Home");
    assert(brandedAbout.includes('class="tsnt-collage-sub"') && brandedAbout.includes('src="assets/images/activity-800.webp"'),"About image follows admin settings");
    assert(!(await request("/")).html.includes(secret));
    const blankPage = await request("/admin/settings.php");
    const blank = {...settingsForm,version:"2",token:field(blankPage.html,"token"),email:"",phone:"",facebook:""};
    assert.equal((await request("/admin/settings.php",settingsFields(blank))).status,302);
    for (const route of ["/","/contact.php","/Blog.php"]) {
      const html = (await request(route)).html;
      assert(!html.includes('href="mailto:"') && !html.includes('href="mailto:?') && !html.includes('href="tel:"'),"Blank contact links hidden: "+route);
    }
    await db.query("update settings set email=$1,phone=$2,facebook=$3 where id='main'",[current.email,current.phone,current.facebook]);
    const settingsData = (row,token) => {
      const data = new FormData();
      for (const [key,value] of Object.entries(row)) {
        if (["gallery","created_at","updated_at"].includes(key)) continue;
        data.append(key,String(value ?? ""));
      }
      data.set("token",token);
      for (let index=0;index<4;index++) {
        data.append("banner_slide[]",row.banner_slides?.[index] || "");
        data.append("about_banner_slide[]",row.about_banner_slides?.[index] || "");
      }
      return data;
    };
    const gallerySettingsPage = await request("/admin/settings.php");
    let gallerySettings = (await db.query("select * from settings where id='main'")).rows[0];
    const gallerySettingsForm = settingsData(gallerySettings,field(gallerySettingsPage.html,"token"));
    for (let index=0;index<3;index++) gallerySettingsForm.append("gallery[]",new Blob([photo],{type:"image/png"}),"site-gallery-"+index+".png");
    assert.equal((await request("/admin/settings.php",gallerySettingsForm)).status,302);
    gallerySettings = (await db.query("select * from settings where id='main'")).rows[0];
    assert.equal(gallerySettings.gallery.length,3,"Website settings stores a multi-image gallery");
    const removedSiteGalleryId = gallerySettings.gallery[1].match(/v\d+\/(.*)\.webp$/)[1];
    const reorderPage = await request("/admin/settings.php");
    const reorderForm = settingsData(gallerySettings,field(reorderPage.html,"token"));
    gallerySettings.gallery.forEach((url,index) => {
      reorderForm.append("gallery_keep[]",url);
      reorderForm.append("gallery_position[]",String([2,3,1][index]));
    });
    reorderForm.append("gallery_remove[]",gallerySettings.gallery[1]);
    assert.equal((await request("/admin/settings.php",reorderForm)).status,302);
    gallerySettings = (await db.query("select * from settings where id='main'")).rows[0];
    assert.equal(gallerySettings.gallery.length,2,"Website gallery supports removing images");
    assert.equal(cloudinaryObjects.has(removedSiteGalleryId),false,"Removed website gallery image is deleted from Cloudinary");
    const imageSettingsPage = await request("/admin/settings.php");
    const imageSettingsForm = settingsData(gallerySettings,field(imageSettingsPage.html,"token"));
    gallerySettings.gallery.forEach((url,index) => {
      imageSettingsForm.append("gallery_keep[]",url);
      imageSettingsForm.append("gallery_position[]",String(index+1));
    });
    imageSettingsForm.append("about_banner_upload",new Blob([photo],{type:"image/png"}),"about-background.png");
    imageSettingsForm.append("about_hero_upload",new Blob([photo],{type:"image/png"}),"about-central.png");
    imageSettingsForm.append("banner_slide_upload_0",new Blob([photo],{type:"image/png"}),"home-slide-2.png");
    imageSettingsForm.append("about_banner_slide_upload_0",new Blob([photo],{type:"image/png"}),"about-slide-2.png");
    assert.equal((await request("/admin/settings.php",imageSettingsForm)).status,302,"Admin uploads the two About images");
    const uploadedSettings = (await db.query("select * from settings where id='main'")).rows[0];
    assert(uploadedSettings.about_banner_image.includes('/clb-golf/banner/') && uploadedSettings.about_hero_image.includes('/clb-golf/hero/'),"About background and central image are stored separately");
    assert.equal(uploadedSettings.banner_image,settingsForm.banner_image,"Uploading About background keeps Home background");
    const uploadedAbout = (await request("/About.php")).html;
    assert(uploadedAbout.includes(`about-banner-photo" data-hero-slide fetchpriority="high" src="${uploadedSettings.about_banner_image}"`));
    assert.equal(uploadedSettings.banner_slides.length,1,"Home accepts additional banner photos");
    const uploadedHome = (await request("/")).html;
    assert(uploadedHome.includes(`home-banner-photo" data-hero-slide fetchpriority="high" src="${uploadedSettings.banner_image}"`));
    assert(uploadedHome.includes(`src="${uploadedSettings.banner_slides[0]}"`) && uploadedHome.includes('data-hero-next'));
    assert.equal(uploadedSettings.about_banner_slides.length,1,"About accepts additional banner photos");
    assert(uploadedAbout.includes('data-hero-next'),"About offers photo navigation");
    assert(uploadedAbout.includes(`src="${uploadedSettings.about_hero_image}"`));
    env.UI_TEST_SITE_GALLERY = "1";
    console.log("Members, sponsors, about sections and public settings binding passed");
    await db.exec("update admin_users set role='editor' where username='admin'");
    assert.equal((await request("/admin/posts.php")).status,302,"Changed account invalidates old session");
    assert.equal((await login("admin")).status,302);
    assert.equal((await request("/admin/settings.php")).status,403,"Downgraded account loses owner permissions");
    await db.exec("update admin_users set role='admin' where username='admin'");

    assert.equal((await login("admin")).status,302);
    const beforeLogout = await request("/admin/posts.php");
    const beforeLogoutCookie = cookie;
    assert.equal((await request("/admin/logout.php")).status,405,"GET cannot log out");
    assert.equal((await request("/admin/posts.php")).status,200,"GET logout leaves session active");
    assert.equal((await request("/admin/logout.php",{logout_token:"invalid"})).status,405,"Logout requires CSRF token");
    assert.equal((await request("/admin/logout.php",{logout_token:field(beforeLogout.html,"logout_token")})).status,302,"POST logout succeeds with CSRF token");
    assert.equal((await fetch(base+"/admin/posts.php",{headers:{cookie:beforeLogoutCookie},redirect:"manual"})).status,302);
    if (vercel) {
      const hash = require("node:crypto").createHash("sha256").update(beforeLogoutCookie.slice(8)).digest("hex");
      const stale = await db.query("select public.admin_session($1) as saved",[JSON.stringify({action:"update",hash,data:{}})]);
      assert.equal(stale.rows[0].saved,false,"Late saves cannot restore a logged out session");
      assert.equal((await login("admin")).status,302);
      await db.exec("update admin_sessions set created_at=now()-interval '25 hours' where admin_id is not null");
      assert.equal((await request("/admin/posts.php")).status,302,"Absolute expiry");
      assert.equal((await login("admin")).status,302);
      await db.exec("update admin_users set password_hash=password_hash where username='admin'");
      assert.equal((await request("/admin/posts.php")).status,302,"Password update revokes session");
      assert.equal((await login("admin")).status,302);
      await db.exec("update admin_sessions set expires_at=now()-interval '1 minute'");
      assert.equal((await request("/admin/posts.php")).status,302,"Expired cookie rejected");
      cookie = "";
      await request("/admin/login.php");
      assert.equal((await db.query("select count(*)::int as n from admin_sessions where expires_at<=now()")).rows[0].n,0);
      console.log("Shared session rotation, expiry, cleanup, logout and replay checks passed");
    }
    assert.equal((await login("editor")).status,302);
    const editorPage = await request("/admin/post-edit.php?kind=activity");
    assert.equal((await sign({token:field(editorPage.html,"token"),page:"settings.php"})).status,403);
    assert.equal((await request("/admin/posts.php")).status,200);
    assert.equal((await request("/admin/settings.php")).status,403);
    assert.equal((await request("/admin/content.php?type=sponsor")).status,403);
    await db.exec("update admin_users set disabled=true where username='editor'");
    assert.equal((await request("/admin/posts.php")).status,302,"Disabled account rejected");
    cookie = "";
    // Exercise login before the burst exhausts the local server's in-memory quota.
    if (process.env.UI_PLAYWRIGHT_MODULE) {
      const output = await run(process.execPath, ["tests/ui-smoke.cjs"], {cwd:root,env:{...env,UI_TEST_BASE_URL:base,UI_TEST_ADMIN_PASSWORD:password},maxBuffer:1024*1024});
      process.stdout.write(output.stdout);
    }
    const sessionCountBeforeRateTest = fs.readdirSync(path.join(temp,"sessions")).length;
    if (vercel) {
      await db.exec("update admin_session_limits set window_start=now()-interval '16 minutes'");
      const batch = await Promise.all(Array.from({length:34},()=>fetch(base+"/admin/login.php")));
      assert.equal(batch.filter(r=>r.status===200).length,30);
      assert.equal(batch.filter(r=>r.status===429).length,4);
      const counters = (await db.query("select * from admin_session_limits")).rows;
      assert.equal(counters.length,2);
      assert(counters.every(row=>row.attempts===30 && /^(global|[a-f0-9]{64})$/.test(row.id)));
      await db.exec("update admin_session_limits set attempts=case when id='global' then 1000 else 1 end");
      assert.equal((await fetch(base+"/admin/login.php")).status,429);
      console.log("Shared anonymous quotas and concurrent HTTP burst passed");
    }
    let limited = false;
    for(let i=0;i<35;i++) if ((await fetch(base+"/admin/login.php",{redirect:"manual"})).status===429) limited=true;
    assert(limited,"Anonymous session creation is rate limited");
    assert(fs.readdirSync(path.join(temp,"sessions")).length <= sessionCountBeforeRateTest+30,"Anonymous session creation is bounded per address");
    failBackend = true;
    const unavailable = await request("/Activities.php");
    assert.equal(unavailable.status,503);
    assert(unavailable.html.includes("Chưa kết nối được dữ liệu"));
    assert(!unavailable.html.includes(secret));
    assert(unavailable.requestId && unavailable.html.includes(unavailable.requestId));
    await new Promise(resolve=>setImmediate(resolve));
    assert(diagnostics.includes(unavailable.requestId));
    for (const privateValue of [secret,password,"cloudinary-test-secret","clb_sid=","Rejected for test"]) assert(!diagnostics.includes(privateValue));
    assert.deepEqual(await (await fetch(base+"/healthz")).json(),{ok:true});
    failBackend = false;
    await assert.rejects(run(node, ["--experimental-strip-types","-e","import('./src/models/repository.ts').then(m=>m.posts())"], {cwd:root,env:{...env,APP_ENV:"production",SUPABASE_URL:"",SUPABASE_SECRET_KEY:""}}));
    console.log("Authorization, account revocation, outage handling and production config required passed");

    assert.equal(runtimeErrors,"","Node runtime errors");
    assert(operations.some(op=>op.method==="PATCH"&&op.count===0),"A stale update was rejected by PostgreSQL");
    console.log("Integration passed using local PostgreSQL plus emulated Supabase and Cloudinary APIs; real services still need verification.");
  } finally {
    if (web) web.kill();
    if (server) await new Promise(resolve => server.close(resolve));
    await db.close();
    const resolved = path.resolve(temp);
    assert.equal(path.dirname(resolved),path.resolve(os.tmpdir()));
    assert(path.basename(resolved).startsWith("clb-supabase-test-"));
    fs.rmSync(resolved,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

