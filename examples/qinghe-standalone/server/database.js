const { DatabaseSync } = require('node:sqlite');
const { randomBytes, scryptSync, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DAY = 86400000;
const GIFT_CATALOG = [
  ['福大创意键帽', '把福州大学的灵感放在键盘上 · 校园限定创意键帽', 80, 40, '校园文创'],
  ['福大冰箱贴 · 四季系列', '把福大的四季风景带回宿舍 · 四款可收藏冰箱贴', 45, 60, '校园周边'],
  ['福大棒球帽', '新生入学礼同款 · 轻便日常校园棒球帽', 150, 24, '校园服饰'],
  ['繁花似锦帆布包', '把福大的繁花似锦装进日常 · 原色棉麻帆布包', 100, 30, '生活好物']
];
function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + scryptSync(password, salt, 32).toString('hex');
}
function checkPassword(password, stored) {
  const [salt, digest] = stored.split(':');
  return timingSafeEqual(Buffer.from(digest, 'hex'), scryptSync(password, salt, 32));
}
function openDatabase(filename, now = Date.now(), seed = true) {
  if (filename !== ':memory:') fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student','publisher','admin','verifier')),
      name TEXT NOT NULL, student_no TEXT UNIQUE NOT NULL, college TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 0 CHECK(points>=0), minutes INTEGER NOT NULL DEFAULT 0,
      blocked_until INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id), name TEXT NOT NULL, mime TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY, publisher_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL,
      category TEXT NOT NULL, reward_type TEXT NOT NULL, reward INTEGER NOT NULL,
      audience TEXT NOT NULL, capacity INTEGER NOT NULL, start_at INTEGER NOT NULL, end_at INTEGER NOT NULL,
      deadline INTEGER NOT NULL, location TEXT NOT NULL, attendance_mode TEXT NOT NULL,
      description TEXT NOT NULL, notes TEXT NOT NULL, evidence_id TEXT REFERENCES files(id),
      status TEXT NOT NULL DEFAULT 'pending', review_note TEXT NOT NULL DEFAULT '',
      checkin_code TEXT NOT NULL, checkout_code TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY, activity_id INTEGER NOT NULL REFERENCES activities(id), user_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'registered', checkin_at INTEGER, checkout_at INTEGER,
      rewarded INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, UNIQUE(activity_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS gifts (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, cost INTEGER NOT NULL CHECK(cost>0),
      stock INTEGER NOT NULL CHECK(stock>=0), category TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), gift_id INTEGER NOT NULL REFERENCES gifts(id),
      gift_name TEXT NOT NULL, cost INTEGER NOT NULL, code TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, redeemed_by INTEGER REFERENCES users(id), redeemed_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS grants (verifier_id INTEGER REFERENCES users(id), gift_id INTEGER REFERENCES gifts(id), PRIMARY KEY(verifier_id,gift_id));
    CREATE TABLE IF NOT EXISTS ledger (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), delta INTEGER NOT NULL,
      reason TEXT NOT NULL, ref TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), action TEXT NOT NULL, detail TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS registrations_user ON registrations(user_id);
    CREATE INDEX IF NOT EXISTS orders_expiry ON orders(status,expires_at);
  `);
  if (seed && !db.prepare('SELECT id FROM users LIMIT 1').get()) seedDatabase(db, now);
  migrateGiftCatalog(db);
  return db;
}

function migrateGiftCatalog(db) {
  const legacyNames = ['青禾随行杯', '校园帆布袋', '灵感手账本', '青禾纪念徽章'];
  const update = db.prepare('UPDATE gifts SET name=?,description=?,cost=?,stock=?,category=? WHERE id=? AND name=?');
  GIFT_CATALOG.forEach((gift, index) => update.run(...gift, index + 1, legacyNames[index]));
}

function seedDatabase(db, now) {
  const users = [
    ['student','student123','student','林同学','2026001001','信息工程学院',160,720],
    ['student2','student123','student','陈同学','2026001002','人文学院',90,360],
    ['publisher','publisher123','publisher','青禾志愿服务队','ORG001','团委',0,0],
    ['admin','admin123','admin','平台管理员','ADMIN001','校团委',0,0],
    ['verifier','verifier123','verifier','礼品服务站','STAFF001','服务中心',0,0]
  ];
  const insertUser = db.prepare('INSERT INTO users(username,password,role,name,student_no,college,points,minutes,created_at) VALUES (?,?,?,?,?,?,?,?,?)');
  users.forEach(([username,password,role,name,no,college,points,minutes]) => {
    const id = Number(insertUser.run(username, hashPassword(password), role, name, no, college, points, minutes, now).lastInsertRowid);
    if(points) db.prepare('INSERT INTO ledger(user_id,delta,reason,ref,created_at) VALUES (?,?,?,?,?)').run(id, points, '演示初始积分', 'initial:'+id, now);
  });
  const act = db.prepare(`INSERT INTO activities(publisher_id,title,category,reward_type,reward,audience,capacity,start_at,end_at,deadline,location,attendance_mode,description,notes,status,checkin_code,checkout_code,created_at) VALUES(3,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const samples = [
    ['让书香流动，遇见阅读的力量','文化教育','hours',120,'全校学生',30,now+2*DAY,now+2*DAY+7200000,now+DAY,'图书馆 · 一楼服务台','both','协助图书整理、书架归位与读者引导，让每一本书找到自己的位置。我们期待认真、有耐心的你，一起守护校园的阅读时光。','请提前 10 分钟到场，穿着舒适得体。','approved'],
    ['把绿色还给校园','绿色环保','points',35,'全校学生',40,now+3*DAY,now+3*DAY+5400000,now+2*DAY,'校园南门 · 青禾花园','checkin','一起清洁校园步道，学习垃圾分类，为校园添一分绿意。现场提供手套与清洁工具。','建议自带水杯，注意防晒。','approved'],
    ['周末社区陪伴计划','社区服务','hours',180,'全校学生',20,now+5*DAY,now+5*DAY+10800000,now+4*DAY,'青禾社区 · 党群服务中心','both','走进社区，为长者提供手机使用指导、阅读陪伴与便民服务。用一个下午，交换温暖的笑容。','统一在校门口集合，请留意活动通知。','approved'],
    ['校园文明引导 · 正在进行','校园服务','points',20,'全校学生',25,now-1800000,now+1800000,now-3600000,'学生服务中心','both','协助新生办理业务、维护服务大厅秩序。此活动用于体验签到签退流程。','演示签到码 123456，签退码 654321；签退开放于结束前 15 分钟。','approved'],
    ['暖冬物资整理行动','公益关怀','points',50,'全校学生',35,now+7*DAY,now+7*DAY+7200000,now+6*DAY,'大学生活动中心','checkin','整理、分类、打包爱心捐赠物资，为需要的人送去冬日温暖。','请携带学生证。','pending']
  ];
  samples.forEach(row => act.run(...row, '123456','654321',now));
  db.prepare('INSERT INTO registrations(activity_id,user_id,created_at) VALUES (4,1,?)').run(now-7200000);
  const gift = db.prepare('INSERT INTO gifts(name,description,cost,stock,category) VALUES(?,?,?,?,?)');
  GIFT_CATALOG.forEach(row=>gift.run(...row));
  db.prepare('INSERT INTO grants VALUES (5,1),(5,2)').run();
}

module.exports = { openDatabase, checkPassword, DAY };
