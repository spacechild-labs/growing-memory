// On the server, by hand. node site/admin.mjs list | hide <id> | show <id> | rescore (then restart the site)      (DATA is the data folder)
import { DatabaseSync } from 'node:sqlite'; import { join } from 'node:path';
const db = new DatabaseSync(join(process.env.DATA, 'grow.db')), [what, id] = process.argv.slice(2);
if (what === 'hide' || what === 'show') console.log(db.prepare('UPDATE entries SET hidden=? WHERE id=?').run(what === 'hide' ? 1 : 0, Number(id)).changes, 'changed');
else if (what === 'rescore') console.log(db.prepare("UPDATE entries SET status='waiting', tries=0, led='', checked=0 WHERE status IN ('scored','failed')").run().changes, 'will be scored again, oldest first, at the next start');
else for (const e of db.prepare('SELECT id,kind,name,agent,status,lasting,readable,led,hidden,person,at FROM entries ORDER BY id DESC LIMIT 60').all()) console.log(JSON.stringify({ ...e, at: new Date(e.at).toISOString() }));
