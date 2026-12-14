import {it,expect} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
it('adds a display name without changing existing recipient credentials or encrypted keys',()=>{
 const db=new DatabaseSync(':memory:');
 try{
 db.exec('CREATE TABLE users(id TEXT PRIMARY KEY); INSERT INTO users VALUES (\'owner\');');
 db.exec(readFileSync('migrations/0007_private_pilot.sql','utf8'));
 db.prepare('INSERT INTO private_recipients VALUES (?,?,?,?,?,?,?,?,?)').run('r','owner','a@example.com','invite',1,'credential','public-key','encrypted-vault',2);
 const before={...db.prepare('SELECT * FROM private_recipients').get()};
 db.exec(readFileSync('migrations/0010_recipient_display_name.sql','utf8'));
 const {name,...after}=db.prepare('SELECT * FROM private_recipients').get();
 expect(name).toBe('');expect(after).toEqual(before);
 }finally{db.close();}
});
