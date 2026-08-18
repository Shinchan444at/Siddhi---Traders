import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import { fileURLToPath } from 'node:url';
import { config } from './server/config.js';
import api from './server/routes.js';

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const app=express();
app.disable('x-powered-by');
app.set('trust proxy', config.nodeEnv==='production' ? Number(process.env.TRUST_PROXY||1) : 0);
app.use(helmet({contentSecurityPolicy:false,crossOriginEmbedderPolicy:false}));
app.use(compression({threshold:1024}));
app.use(cors({origin:config.corsOrigin||true,credentials:true}));
app.use(express.json({limit:'1mb'}));
app.use(morgan(config.nodeEnv==='production'?'combined':'dev'));

app.get('/robots.txt',(_req,res)=>{res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: /sitemap.xml\n');});
app.get('/sitemap.xml',(_req,res)=>{const pages=['/','/products.html','/about.html','/contact.html'];res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map(p=>`<url><loc>${escapeXml(publicOrigin(_req)+p)}</loc></url>`).join('')}</urlset>`);});
function publicOrigin(req){const proto=(req.headers['x-forwarded-proto']||req.protocol).split(',')[0];return `${proto}://${req.get('host')}`;}
function escapeXml(v){return String(v).replace(/[<>&'"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','"':'&quot;'}[c]));}

app.use('/api',api);

// SEO without modifying the supplied frontend HTML files: inject lightweight,
// page-specific metadata at response time.
const publicMeta={
  '/':'Siddhi Traders | Paints, Building Materials & Hardware in Gorakhpur',
  '/products.html':'Products | Siddhi Traders Gorakhpur',
  '/about.html':'About Siddhi Traders | Gorakhpur',
  '/contact.html':'Contact Siddhi Traders | Gorakhpur'
};
app.use((req,res,next)=>{
  if(req.method!=='GET'||!req.path.endsWith('.html')&&!['/'].includes(req.path)) return next();
  let file=req.path==='/'?'index.html':req.path.slice(1);
  const full=path.join(__dirname,file);
  if(!fs.existsSync(full)) return next();
  let html=fs.readFileSync(full,'utf8');
  const title=publicMeta[req.path]||'Siddhi Traders';
  const desc='Shop paints, building materials and hardware from Siddhi Traders in Gorakhpur, Uttar Pradesh.';
  const tags=`<meta name="description" content="${desc}"><meta name="robots" content="index,follow"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><link rel="canonical" href="${escapeXml(publicOrigin(req)+req.path)}">`;
  html=html.replace('</head>',`${tags}</head>`);
  res.set({'Cache-Control':'public,max-age=300,stale-while-revalidate=3600','Content-Type':'text/html; charset=utf-8'});
  res.send(html);
});
app.use(express.static(__dirname,{etag:true,maxAge:'7d',extensions:['html']}));
app.use((req,res,next)=>{if(req.method!=='GET'||req.path.startsWith('/api/')||req.path.includes('.')) return next(); res.sendFile(path.join(__dirname,'index.html'));});
app.use((err,_req,res,_next)=>{console.error(err);res.status(500).json({message:config.nodeEnv==='production'?'Internal server error':err.message});});

app.listen(config.port,()=>console.log(`Siddhi Traders AWS server listening on :${config.port}`));
