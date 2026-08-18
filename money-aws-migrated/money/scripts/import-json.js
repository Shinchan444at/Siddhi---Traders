import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDocument } from '../server/db.js';

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const file=process.argv[2];
if(!file){console.error('Usage: npm run migrate -- ./export.json');process.exit(1);}
const input=JSON.parse(fs.readFileSync(path.resolve(process.cwd(),file),'utf8'));
const collections=['products','categories','brands','settings','activity','stockHistory'];
let count=0;
for(const collection of collections){
  const items=Array.isArray(input[collection])?input[collection]:[];
  for(const item of items){await addDocument(collection,item);count++;}
}
console.log(`Imported ${count} documents into DynamoDB.`);
