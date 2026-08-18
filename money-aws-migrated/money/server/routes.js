import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { InitiateAuthCommand } from '@aws-sdk/client-cognito-identity-provider';
import { config } from './config.js';
import { s3, cognito } from './aws.js';
import { requireAuth } from './auth.js';
import { listCollection, getDocument, addDocument, patchDocument, batchPatch } from './db.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
const PUBLIC = new Set(['products','categories','brands','settings']);

router.post('/auth/login', async (req,res) => {
  try {
    if (!config.cognitoClientId) return res.status(503).json({ message:'Cognito is not configured on the server.' });
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ message:'Email and password are required.' });
    const out = await cognito.send(new InitiateAuthCommand({
      ClientId: config.cognitoClientId,
      AuthFlow: 'USER_PASSWORD_AUTH',
      AuthParameters: { USERNAME: email, PASSWORD: password }
    }));
    return res.json({ accessToken: out.AuthenticationResult?.AccessToken, idToken: out.AuthenticationResult?.IdToken, refreshToken: out.AuthenticationResult?.RefreshToken, expiresIn: out.AuthenticationResult?.ExpiresIn });
  } catch (err) {
    console.error('Cognito login:', err.name);
    const message = ['NotAuthorizedException','UserNotFoundException'].includes(err.name) ? 'Incorrect email or password.' : 'Unable to sign in. Please try again.';
    res.status(401).json({ message, code: err.name });
  }
});

router.get('/health', (_req,res) => res.json({ ok:true, service:'siddhi-traders-api', time:new Date().toISOString() }));

router.post('/uploads/image', requireAuth, upload.single('file'), async (req,res,next)=>{
  try{
    if(!config.bucket)return res.status(503).json({message:'S3 is not configured.'});
    if(!req.file || !req.file.mimetype.startsWith('image/'))return res.status(400).json({message:'An image file is required.'});
    const folder=String(req.body.folder||'product-images').replace(/[^a-zA-Z0-9_-]/g,'');
    const id=String(req.body.entityId||'image').replace(/[^a-zA-Z0-9_-]/g,'');
    const buffer=await sharp(req.file.buffer).rotate().resize(1200,1200,{fit:'inside',withoutEnlargement:true}).jpeg({quality:82,mozjpeg:true}).toBuffer();
    const key=`${folder}/${id}-${Date.now()}.jpg`;
    await s3.send(new PutObjectCommand({Bucket:config.bucket,Key:key,Body:buffer,ContentType:'image/jpeg',CacheControl:'public,max-age=31536000,immutable'}));
    const url=config.publicBaseUrl?`${config.publicBaseUrl}/${key}`:`https://${config.bucket}.s3.${config.region}.amazonaws.com/${key}`;
    res.status(201).json({url,path:key});
  }catch(e){next(e);}
});
router.delete('/uploads', requireAuth, async (req,res,next)=>{try{const path=String(req.body?.path||'');if(!path||!config.bucket)return res.json({ok:true});await s3.send(new DeleteObjectCommand({Bucket:config.bucket,Key:path}));res.json({ok:true});}catch(e){next(e);}});


router.get('/:collection', async (req,res,next) => {
  try {
    const collection=req.params.collection;
    if (!PUBLIC.has(collection) && !req.headers.authorization) return res.status(401).json({message:'Authentication required.'});
    if (!PUBLIC.has(collection)) await new Promise((resolve,reject)=>requireAuth(req,res,e=>e?reject(e):resolve()));
    const items=await listCollection(collection, req.query);
    const filtered = collection==='products' && !req.headers.authorization ? items.filter(x=>x.status==='published'&&x.deleted!==true) : items;
    const visible = ['categories','brands'].includes(collection) && !req.headers.authorization ? filtered.filter(x=>(x.status||'active')==='active'&&x.deleted!==true) : filtered;
    res.set('Cache-Control', PUBLIC.has(collection)?'public, max-age=30, stale-while-revalidate=120':'no-store');
    res.json({items:visible});
  } catch(e){next(e);}
});

router.get('/:collection/:id', async (req,res,next) => {
  try {
    const collection=req.params.collection;
    const isPublic=PUBLIC.has(collection);
    if(!isPublic) await new Promise((resolve,reject)=>requireAuth(req,res,e=>e?reject(e):resolve()));
    const item=await getDocument(collection,req.params.id);
    if(!item) return res.status(404).json({message:'Not found'});
    if(isPublic && collection==='products' && (item.status!=='published'||item.deleted===true)) return res.status(404).json({message:'Not found'});
    res.json(item);
  }catch(e){next(e);}
});

router.post('/:collection', requireAuth, async (req,res,next)=>{try{const item=await addDocument(req.params.collection,req.body||{});res.status(201).json(item);}catch(e){next(e);}});
router.patch('/:collection/batch', requireAuth, async (req,res,next)=>{try{const {ids,data}=req.body||{};if(!Array.isArray(ids)||!data)return res.status(400).json({message:'ids and data are required'});await batchPatch(req.params.collection,ids,data);res.json({ok:true});}catch(e){next(e);}});
router.patch('/:collection/:id', requireAuth, async (req,res,next)=>{try{res.json(await patchDocument(req.params.collection,req.params.id,req.body||{}));}catch(e){next(e);}});
router.put('/:collection/:id', requireAuth, async (req,res,next)=>{try{const {_merge=true,...data}=req.body||{};res.json(await patchDocument(req.params.collection,req.params.id,data));}catch(e){next(e);}});
router.delete('/:collection/:id', requireAuth, async (req,res,next)=>{try{res.status(405).json({message:'Hard delete is disabled. Use the existing soft-delete workflow.'});}catch(e){next(e);}});

export default router;
