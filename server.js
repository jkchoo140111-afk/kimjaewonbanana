'use strict';
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '32kb' }));
app.use(cookieParser());
app.use(express.static('public'));

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('환경변수 SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET(32자 이상)을 설정하세요.');
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const COOKIE = 'banana_session';
const CHAR_IDS = new Set(['mask','neodu','jjinta','koone','iljjin','giyoung','jaeil']);
const streams = new Set();

function cleanNick(v) { return String(v || '').trim().replace(/\s+/g, ' '); }
function nickError(n) { return /^[가-힣A-Za-z0-9_ ]{2,10}$/.test(n) ? '' : '닉네임은 2~10자, 한글·영문·숫자만 쓸 수 있어요.'; }
function pwError(p) {
  if (typeof p !== 'string' || p.length < 6 || p.length > 20) return '비밀번호는 6~20자로 만들어 주세요.';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return '비밀번호에 영문과 숫자를 모두 넣어 주세요.';
  return '';
}
function issue(res, player) {
  const token = jwt.sign({ sub: player.id }, JWT_SECRET, { expiresIn: '30d' });
  res.cookie(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 30 * 86400000, path: '/' });
}
async function auth(req, res, next) {
  try {
    const token = req.cookies[COOKIE];
    if (!token) return res.status(401).json({ error: '로그인이 필요해요.' });
    const payload = jwt.verify(token, JWT_SECRET);
    const { data, error } = await db.from('players').select('id,nick,best,ch,cb,st,sec,by_char').eq('id', payload.sub).single();
    if (error || !data) return res.status(401).json({ error: '로그인 정보가 만료됐어요.' });
    req.player = data;
    next();
  } catch { res.status(401).json({ error: '로그인 정보가 만료됐어요.' }); }
}
function publicPlayer(p) {
  return { id: p.id, nick: p.nick, best: p.best || 0, ch: p.ch || '', cb: p.cb || 0, st: p.st || 0, sec: p.sec || 0, by: p.by_char || {}, at: p.updated_at ? new Date(p.updated_at).getTime() : 0 };
}
async function leaderboard() {
  const { data, error } = await db.from('players').select('id,nick,best,ch,cb,st,sec,by_char,updated_at').gt('best', 0).order('best', { ascending: false }).order('updated_at', { ascending: true }).limit(50);
  if (error) throw error;
  return (data || []).map(p => ({ id: p.id, v: publicPlayer(p) }));
}
async function broadcast() {
  try {
    const payload = 'data: ' + JSON.stringify(await leaderboard()) + '\n\n';
    for (const res of streams) res.write(payload);
  } catch (e) { console.error('랭킹 방송 오류:', e.message); }
}
function asyncRoute(fn) { return (req, res) => Promise.resolve(fn(req, res)).catch(e => { console.error(e); res.status(500).json({ error: '서버 오류가 발생했어요. 잠시 후 다시 시도해 주세요.' }); }); }

app.get('/api/me', asyncRoute(async (req, res) => {
  const token = req.cookies[COOKIE];
  if (!token) return res.json({ player: null });
  try {
    const p = jwt.verify(token, JWT_SECRET);
    const { data, error } = await db.from('players').select('id,nick,best,ch,cb,st,sec,by_char').eq('id', p.sub).single();
    if (error || !data) return res.json({ player: null });
    return res.json({ player: publicPlayer(data) });
  } catch { return res.json({ player: null }); }
}));

app.post('/api/signup', asyncRoute(async (req, res) => {
  const nick = cleanNick(req.body.nick), password = String(req.body.password || '');
  const err = nickError(nick) || pwError(password);
  if (err) return res.status(400).json({ error: err });
  const password_hash = await bcrypt.hash(password, 12);
  const { data, error } = await db.from('players').insert({ nick, nick_key: nick.toLocaleLowerCase('ko-KR'), password_hash }).select('id,nick,best,ch,cb,st,sec,by_char').single();
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: '이미 사용 중인 닉네임이에요.' });
    throw error;
  }
  issue(res, data);
  res.json({ player: publicPlayer(data) });
}));

app.post('/api/login', asyncRoute(async (req, res) => {
  const nick = cleanNick(req.body.nick), password = String(req.body.password || '');
  if (!nick || !password) return res.status(400).json({ error: '닉네임과 비밀번호를 입력해 주세요.' });
  const { data, error } = await db.from('players').select('id,nick,password_hash,best,ch,cb,st,sec,by_char').eq('nick_key', nick.toLocaleLowerCase('ko-KR')).maybeSingle();
  if (error) throw error;
  if (!data || !(await bcrypt.compare(password, data.password_hash))) return res.status(401).json({ error: '닉네임 또는 비밀번호가 맞지 않아요.' });
  issue(res, data);
  res.json({ player: publicPlayer(data) });
}));

app.post('/api/logout', (req, res) => { res.clearCookie(COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' }); res.json({ ok: true }); });

app.post('/api/score', auth, asyncRoute(async (req, res) => {
  const score = Math.max(0, Math.min(100000000, Math.floor(Number(req.body.score) || 0)));
  const ch = CHAR_IDS.has(req.body.ch) ? req.body.ch : '';
  const cb = Math.max(0, Math.min(100000, Math.floor(Number(req.body.cb) || 0)));
  const st = Math.max(0, Math.min(100000, Math.floor(Number(req.body.st) || 0)));
  const sec = Math.max(0, Math.min(86400, Math.floor(Number(req.body.sec) || 0)));
  if (score <= (req.player.best || 0)) return res.json({ updated: false, player: req.player });
  const { data, error } = await db.from('players').update({ best: score, ch, cb, st, sec, updated_at: new Date().toISOString() }).eq('id', req.player.id).select('id,nick,best,ch,cb,st,sec,by_char').single();
  if (error) throw error;
  res.json({ updated: true, player: publicPlayer(data) });
  broadcast();
}));

app.post('/api/profile/nick', auth, asyncRoute(async (req, res) => {
  const nick = cleanNick(req.body.nick), err = nickError(nick);
  if (err) return res.status(400).json({ error: err });
  const { data, error } = await db.from('players').update({ nick, nick_key: nick.toLocaleLowerCase('ko-KR'), updated_at: new Date().toISOString() }).eq('id', req.player.id).select('id,nick,best,ch,cb,st,sec,by_char').single();
  if (error) { if (error.code === '23505') return res.status(409).json({ error: '이미 사용 중인 닉네임이에요.' }); throw error; }
  res.json({ player: publicPlayer(data) });
  broadcast();
}));

app.post('/api/profile/password', auth, asyncRoute(async (req, res) => {
  const oldPassword = String(req.body.oldPassword || ''), newPassword = String(req.body.newPassword || '');
  const { data, error } = await db.from('players').select('password_hash').eq('id', req.player.id).single();
  if (error) throw error;
  if (!(await bcrypt.compare(oldPassword, data.password_hash))) return res.status(400).json({ error: '현재 비밀번호가 맞지 않아요.' });
  const err = pwError(newPassword);
  if (err) return res.status(400).json({ error: err });
  const { error: updateError } = await db.from('players').update({ password_hash: await bcrypt.hash(newPassword, 12) }).eq('id', req.player.id);
  if (updateError) throw updateError;
  res.json({ ok: true });
}));

app.get('/api/my-rank', auth, asyncRoute(async (req, res) => {
  if (!(req.player.best > 0)) return res.json({ rank: null });
  const { count, error } = await db.from('players').select('id', { count: 'exact', head: true }).gt('best', req.player.best);
  if (error) throw error;
  res.json({ rank: (count || 0) + 1 });
}));

app.get('/api/leaderboard', asyncRoute(async (_req, res) => res.json({ players: await leaderboard() })));
app.get('/api/leaderboard/stream', asyncRoute(async (_req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  streams.add(res);
  res.write('retry: 3000\n\n');
  try { res.write('data: ' + JSON.stringify(await leaderboard()) + '\n\n'); } catch {}
  const keepAlive = setInterval(() => res.write(': ping\n\n'), 25000);
  res.on('close', () => { clearInterval(keepAlive); streams.delete(res); });
}));

app.get(/.*/, (_req, res) => res.sendFile(require('path').join(__dirname, 'public', 'index.html')));
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Banana Operation listening on ${port}`));
