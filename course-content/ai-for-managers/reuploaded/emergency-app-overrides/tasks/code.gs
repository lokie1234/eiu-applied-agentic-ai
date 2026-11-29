/**
 * QUẢN LÝ THEO DÕI CÔNG VIỆC - GOOGLE APPS SCRIPT BACKEND
 */

const PROP_SHEET_ID = 'APP_SPREADSHEET_ID';
const PROP_FORM_CFG = 'APP_FORM_CONFIG_V1';
const SEED_BATCH_ID = 'SEED_BATCH_2026_01';

const SHEET_USERS = 'Users';
const SHEET_REQUESTS = 'Requests';
const SHEET_SESSIONS = 'Sessions';
const SHEET_LOGS = 'Logs';

const HEADERS_USERS = [
  'userId', 'username', 'fullName', 'email', 'department',
  'role', 'active', 'passwordHash', 'salt', 'mustChangePassword', 'isSample'
];

const HEADERS_REQUESTS = [
  'requestId', 'userId', 'category', 'title', 'details',
  'startDate', 'endDate', 'reason', 'status', 'adminNote',
  'decidedBy', 'decidedAt', 'createdAt', 'updatedAt', 'isSample',
  'seedBatchId', 'extraData'
];

const HEADERS_SESSIONS = ['tokenHash', 'userId', 'expiresAt'];
const HEADERS_LOGS = ['actor', 'action', 'requestId', 'note', 'timestamp'];

const DEFAULT_FORM_CONFIG = {
  fields: [
    {
      id: 'category',
      label: 'Nhóm công việc',
      type: 'select',
      required: true,
      visible: true,
      options: ['Vận hành', 'Dự án', 'Hành chính']
    },
    {
      id: 'title',
      label: 'Tên công việc',
      type: 'text',
      required: true,
      visible: true
    },
    {
      id: 'details',
      label: 'Nội dung và tiến độ',
      type: 'textarea',
      required: true,
      visible: true
    },
    {
      id: 'startDate',
      label: 'Ngày bắt đầu',
      type: 'date',
      required: true,
      visible: true
    },
    {
      id: 'endDate',
      label: 'Ngày kết thúc',
      type: 'date',
      required: true,
      visible: true
    },
    {
      id: 'reason',
      label: 'Lý do / Ghi chú đề xuất',
      type: 'textarea',
      required: false,
      visible: true
    }
  ],
  customFields: []
};

function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Quản lý theo dõi công việc')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Hàm khởi tạo hệ thống: tạo Spreadsheet, 4 sheet, Admin mặc định,
 * 5 hồ sơ mẫu và 50 yêu cầu mẫu. Có thể chạy lại an toàn mà không trùng dữ liệu.
 */
function setup() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const props = PropertiesService.getScriptProperties();
    let ssId = props.getProperty(PROP_SHEET_ID);
    let ss = null;

    if (ssId) {
      try {
        ss = SpreadsheetApp.openById(ssId);
      } catch (err) {
        ss = null;
      }
    }

    if (!ss) {
      ss = SpreadsheetApp.create('Quản lý theo dõi công việc - Dữ liệu');
      ssId = ss.getId();
      props.setProperty(PROP_SHEET_ID, ssId);
    }

    if (!props.getProperty(PROP_FORM_CFG)) {
      props.setProperty(PROP_FORM_CFG, JSON.stringify(DEFAULT_FORM_CONFIG));
    }

    const shUsers = ensureSheet_(ss, SHEET_USERS, HEADERS_USERS);
    const shReqs = ensureSheet_(ss, SHEET_REQUESTS, HEADERS_REQUESTS);
    const shSess = ensureSheet_(ss, SHEET_SESSIONS, HEADERS_SESSIONS);
    const shLogs = ensureSheet_(ss, SHEET_LOGS, HEADERS_LOGS);

    // Dọn Sheet1 mặc định nếu còn
    const defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính1');
    if (defaultSheet && ss.getSheets().length > 1) {
      ss.deleteSheet(defaultSheet);
    }

    // 1. Tạo Admin mặc định nếu chưa tồn tại (không reset nếu đã đổi mật khẩu)
    const userRows = getSheetData_(shUsers);
    const existingUserIds = new Set(userRows.map(r => String(r[0])));
    const existingUsernames = new Set(userRows.map(r => String(r[1]).toLowerCase()));

    const newUsers = [];
    const nowIso = new Date().toISOString();

    if (!existingUsernames.has('admin')) {
      const salt = Utilities.getUuid().replace(/-/g, '');
      const hash = hashPassword_('123456', salt);
      newUsers.push([
        'USR_ADMIN_01',
        'admin',
        'Quản trị viên Hệ thống',
        Session.getEffectiveUser().getEmail() || 'admin@local.app',
        'Ban Điều Hành',
        'Admin',
        true,
        hash,
        salt,
        true,
        false
      ]);
    }

    // 2. Tạo 5 hồ sơ mẫu active=false, isSample=true
    const sampleProfiles = [
      ['USR_SAMPLE_01', 'sample_an', 'Nguyễn Văn An', 'an.sample@example.local', 'Kỹ thuật'],
      ['USR_SAMPLE_02', 'sample_binh', 'Trần Thị Bình', 'binh.sample@example.local', 'Vận hành'],
      ['USR_SAMPLE_03', 'sample_cuong', 'Lê Minh Cường', 'cuong.sample@example.local', 'Kinh doanh'],
      ['USR_SAMPLE_04', 'sample_dung', 'Phạm Thu Dung', 'dung.sample@example.local', 'Nhân sự'],
      ['USR_SAMPLE_05', 'sample_em', 'Hoàng Đức Em', 'em.sample@example.local', 'Tài chính']
    ];

    sampleProfiles.forEach(p => {
      if (!existingUserIds.has(p[0])) {
        newUsers.push([
          p[0], p[1], p[2], p[3], p[4],
          'User', false, '', '', false, true
        ]);
      }
    });

    if (newUsers.length > 0) {
      shUsers.getRange(shUsers.getLastRow() + 1, 1, newUsers.length, HEADERS_USERS.length)
        .setValues(newUsers);
    }

    // 3. Tạo đúng 50 yêu cầu mẫu (ID cố định chống trùng)
    const reqRows = getSheetData_(shReqs);
    const existingReqIds = new Set(reqRows.map(r => String(r[0])));
    const sampleReqs = build50SampleRequests_(sampleProfiles);
    const toInsertReqs = sampleReqs.filter(r => !existingReqIds.has(r[0]));

    if (toInsertReqs.length > 0) {
      shReqs.getRange(shReqs.getLastRow() + 1, 1, toInsertReqs.length, HEADERS_REQUESTS.length)
        .setValues(toInsertReqs);
    }

    // 4. Ghi log khởi tạo nếu bảng Logs trống
    if (shLogs.getLastRow() <= 1) {
      shLogs.getRange(2, 1, 1, HEADERS_LOGS.length).setValues([[
        'system', 'SETUP', '-', 'Khởi tạo cấu trúc dữ liệu và 50 bản ghi mẫu', nowIso
      ]]);
    }

    const url = ss.getUrl();
    Logger.log('Google Sheet: ' + url);
    return {
      ok: true,
      spreadsheetId: ssId,
      spreadsheetUrl: url,
      insertedUsers: newUsers.length,
      insertedSampleRequests: toInsertReqs.length
    };
  } finally {
    lock.releaseLock();
  }
}

/* ================= CÁC HÀM HELPER NỘI BỘ ================= */

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  } else if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function getSpreadsheet_() {
  const ssId = PropertiesService.getScriptProperties().getProperty(PROP_SHEET_ID);
  if (!ssId) {
    throw new Error('Hệ thống chưa được khởi tạo. Vui lòng chạy hàm setup() trong Apps Script trước.');
  }
  return SpreadsheetApp.openById(ssId);
}

function getSheetData_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  return sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
}

function sha256Hex_(input) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return bytes.map(b => {
    const v = (b < 0) ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function hashPassword_(password, salt) {
  return sha256Hex_(String(salt) + ':' + String(password));
}

function hashToken_(token) {
  return sha256Hex_('SESSION_TOKEN:' + String(token));
}

function formatDateYMD_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return s;
}

function build50SampleRequests_(sampleProfiles) {
  // Phân bổ chính xác: 20 Chờ duyệt, 18 Đã duyệt, 8 Từ chối, 4 Đã rút (Tổng = 50)
  const statuses = [];
  for (let i = 0; i < 20; i++) statuses.push('Chờ duyệt');
  for (let i = 0; i < 18; i++) statuses.push('Đã duyệt');
  for (let i = 0; i < 8; i++) statuses.push('Từ chối');
  for (let i = 0; i < 4; i++) statuses.push('Đã rút');

  const categories = ['Vận hành', 'Dự án', 'Hành chính'];
  const taskSamples = [
    ['Kiểm tra định kỳ hạ tầng máy chủ', 'Hoàn thành rà soát 100% node, tối ưu tải CPU giảm 18%.', 'Đảm bảo vận hành ổn định cuối tháng'],
    ['Triển khai module báo cáo tự động', 'Đã hoàn thiện API xuất số liệu, đang kiểm thử UAT với phòng ban.', 'Tự động hóa quy trình tổng hợp'],
    ['Cập nhật quy trình lưu trữ hồ sơ', 'Chuẩn hóa biểu mẫu điện tử cho toàn bộ 5 phòng ban.', 'Đồng bộ quy chuẩn ISO nội bộ'],
    ['Tối ưu luồng xử lý đơn hàng nội bộ', 'Rút ngắn thời gian phê duyệt từ 48h xuống còn 12h.', 'Nâng cao hiệu suất phối hợp liên phòng'],
    ['Đánh giá chất lượng nhà cung cấp Q1', 'Tổng hợp 14 tiêu chí đánh giá và đề xuất gia hạn hợp đồng.', 'Phục vụ kế hoạch mua sắm quý tới'],
    ['Bảo trì hệ thống kiểm soát ra vào', 'Thay thế đầu đọc tầng 3 và đồng bộ dữ liệu thẻ nhân viên.', 'Khắc phục lỗi nhận diện giờ cao điểm'],
    ['Xây dựng tài liệu hướng dẫn nghiệp vụ', 'Biên soạn xong 6 chương tài liệu đào tạo nhân sự mới.', 'Chuẩn hóa đào tạo nội bộ'],
    ['Rà soát ngân sách vận hành tháng', 'Đối chiếu chi phí thực tế với dự toán, tiết kiệm 7.5% định mức.', 'Báo cáo tài chính định kỳ']
  ];

  const adminNotes = {
    'Chờ duyệt': '',
    'Đã duyệt': 'Xác nhận tiến độ đạt yêu cầu. Tiếp tục triển khai bước tiếp theo.',
    'Từ chối': 'Chưa đủ số liệu đối chiếu thực tế, đề nghị bổ sung minh chứng và gửi lại.',
    'Đã rút': 'Người tạo chủ động rút yêu cầu để cập nhật lại phạm vi công việc.'
  };

  const baseTime = new Date('2026-11-28T10:00:00+07:00').getTime();
  const rows = [];

  for (let i = 0; i < 50; i++) {
    const num = ('00' + (i + 1)).slice(-2);
    const reqId = 'REQ_SAMPLE_' + num;
    const profile = sampleProfiles[i % sampleProfiles.length];
    const cat = categories[i % categories.length];
    const tpl = taskSamples[i % taskSamples.length];
    // Xen kẽ trạng thái đều qua 90 ngày
    const status = statuses[(i * 7 + Math.floor(i / 5)) % 50];

    const daysAgo = Math.floor((i / 50) * 89); // rải đều trong 90 ngày
    const createdMs = baseTime - daysAgo * 86400000 - (i % 9) * 3600000;
    const createdDate = new Date(createdMs);
    const startStr = formatDateYMD_(new Date(createdMs - 2 * 86400000));
    const endStr = formatDateYMD_(new Date(createdMs + 3 * 86400000));
    const createdIso = createdDate.toISOString();
    const updatedIso = new Date(createdMs + 7200000).toISOString();

    const decidedBy = (status === 'Đã duyệt' || status === 'Từ chối') ? 'admin' : '';
    const decidedAt = (status === 'Đã duyệt' || status === 'Từ chối') ? updatedIso : '';

    rows.push([
      reqId,
      profile[0],
      cat,
      tpl[0] + ' #' + (i + 1),
      tpl[1],
      startStr,
      endStr,
      tpl[2],
      status,
      adminNotes[status],
      decidedBy,
      decidedAt,
      createdIso,
      updatedIso,
      true,
      SEED_BATCH_ID,
      '{}'
    ]);
  }
  return rows;
}

function appendLog_(ss, actor, action, requestId, note) {
  const sh = ss.getSheetByName(SHEET_LOGS);
  if (!sh) return;
  sh.appendRow([actor, action, requestId || '-', note || '', new Date().toISOString()]);
}

function revokeUserSessions_(ss, userId) {
  const sh = ss.getSheetByName(SHEET_SESSIONS);
  if (!sh || sh.getLastRow() <= 1) return;
  const data = getSheetData_(sh);
  const kept = data.filter(r => String(r[1]) !== String(userId));
  sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS_SESSIONS.length).clearContent();
  if (kept.length > 0) {
    sh.getRange(2, 1, kept.length, HEADERS_SESSIONS.length).setValues(kept);
  }
}

function authenticate_(token, requireAdmin) {
  if (!token) throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
  const ss = getSpreadsheet_();
  const shSess = ss.getSheetByName(SHEET_SESSIONS);
  const shUsers = ss.getSheetByName(SHEET_USERS);

  const tokenHash = hashToken_(token);
  const sessRows = getSheetData_(shSess);
  const now = Date.now();
  let matchedUserId = null;

  for (let i = 0; i < sessRows.length; i++) {
    if (String(sessRows[i][0]) === tokenHash) {
      const exp = new Date(sessRows[i][2]).getTime();
      if (!isNaN(exp) && exp > now) {
        matchedUserId = String(sessRows[i][1]);
      }
      break;
    }
  }

  if (!matchedUserId) {
    throw new Error('Phiên làm việc đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.');
  }

  const userRows = getSheetData_(shUsers);
  let userObj = null;
  for (let i = 0; i < userRows.length; i++) {
    const r = userRows[i];
    if (String(r[0]) === matchedUserId) {
      const active = r[6] === true || String(r[6]).toUpperCase() === 'TRUE';
      const isSample = r[10] === true || String(r[10]).toUpperCase() === 'TRUE';
      if (!active || isSample) {
        throw new Error('Tài khoản đã bị khóa hoặc không được phép truy cập.');
      }
      userObj = {
        userId: String(r[0]),
        username: String(r[1]),
        fullName: String(r[2]),
        email: String(r[3]),
        department: String(r[4]),
        role: String(r[5]),
        active: active,
        mustChangePassword: r[9] === true || String(r[9]).toUpperCase() === 'TRUE'
      };
      break;
    }
  }

  if (!userObj) {
    throw new Error('Không tìm thấy thông tin tài khoản.');
  }
  if (requireAdmin && userObj.role !== 'Admin') {
    throw new Error('Bạn không có quyền Admin để thực hiện thao tác này.');
  }

  return { ss: ss, user: userObj };
}

function getFormConfigInternal_() {
  const raw = PropertiesService.getScriptProperties().getProperty(PROP_FORM_CFG);
  if (!raw) return DEFAULT_FORM_CONFIG;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed.fields || !Array.isArray(parsed.fields)) return DEFAULT_FORM_CONFIG;
    if (!parsed.customFields || !Array.isArray(parsed.customFields)) parsed.customFields = [];
    return parsed;
  } catch (e) {
    return DEFAULT_FORM_CONFIG;
  }
}

function clearSampleData_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const shReqs = ss.getSheetByName(SHEET_REQUESTS);
    if (shReqs && shReqs.getLastRow() > 1) {
      const rows = getSheetData_(shReqs);
      const realRows = rows.filter(r => !(r[14] === true || String(r[14]).toUpperCase() === 'TRUE'));
      shReqs.getRange(2, 1, shReqs.getLastRow() - 1, HEADERS_REQUESTS.length).clearContent();
      if (realRows.length > 0) {
        shReqs.getRange(2, 1, realRows.length, HEADERS_REQUESTS.length).setValues(realRows);
      }
    }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/* ================= PUBLIC API CHO CLIENT ================= */

function apiLogin(username, password) {
  const uname = String(username || '').trim().toLowerCase();
  const pwd = String(password || '');
  if (!uname || !pwd) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const shUsers = ss.getSheetByName(SHEET_USERS);
    const shSess = ss.getSheetByName(SHEET_SESSIONS);
    const rows = getSheetData_(shUsers);

    let found = null;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (String(r[1]).trim().toLowerCase() === uname) {
        found = r;
        break;
      }
    }

    if (!found) {
      return { ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' };
    }

    const active = found[6] === true || String(found[6]).toUpperCase() === 'TRUE';
    const isSample = found[10] === true || String(found[10]).toUpperCase() === 'TRUE';
    if (isSample || !active) {
      return { ok: false, error: 'Tài khoản này đang bị khóa hoặc là hồ sơ mẫu không thể đăng nhập.' };
    }

    const storedHash = String(found[7] || '');
    const salt = String(found[8] || '');
    if (!storedHash || !salt || hashPassword_(pwd, salt) !== storedHash) {
      return { ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' };
    }

    // Dọn phiên hết hạn và tạo token mới hạn 8 giờ
    const now = Date.now();
    const sessRows = getSheetData_(shSess);
    const validSess = sessRows.filter(s => {
      const exp = new Date(s[2]).getTime();
      return !isNaN(exp) && exp > now;
    });

    const rawToken = Utilities.getUuid();
    const tokenHash = hashToken_(rawToken);
    const expiresAt = new Date(now + 8 * 3600 * 1000).toISOString();
    validSess.push([tokenHash, String(found[0]), expiresAt]);

    if (shSess.getLastRow() > 1) {
      shSess.getRange(2, 1, shSess.getLastRow() - 1, HEADERS_SESSIONS.length).clearContent();
    }
    shSess.getRange(2, 1, validSess.length, HEADERS_SESSIONS.length).setValues(validSess);

    appendLog_(ss, String(found[1]), 'LOGIN', '-', 'Đăng nhập thành công');

    return {
      ok: true,
      token: rawToken,
      expiresAt: expiresAt,
      user: {
        userId: String(found[0]),
        username: String(found[1]),
        fullName: String(found[2]),
        email: String(found[3]),
        department: String(found[4]),
        role: String(found[5]),
        mustChangePassword: found[9] === true || String(found[9]).toUpperCase() === 'TRUE'
      }
    };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function apiLogout(token) {
  if (!token) return { ok: true };
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const shSess = ss.getSheetByName(SHEET_SESSIONS);
    if (shSess && shSess.getLastRow() > 1) {
      const tHash = hashToken_(token);
      const rows = getSheetData_(shSess);
      const kept = rows.filter(r => String(r[0]) !== tHash);
      shSess.getRange(2, 1, shSess.getLastRow() - 1, HEADERS_SESSIONS.length).clearContent();
      if (kept.length > 0) {
        shSess.getRange(2, 1, kept.length, HEADERS_SESSIONS.length).setValues(kept);
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiGetBootstrapData(token) {
  try {
    const auth = authenticate_(token, false);
    const ss = auth.ss;
    const currentUser = auth.user;
    const isAdmin = currentUser.role === 'Admin';

    // Map thông tin user để gắn họ tên & phòng ban vào yêu cầu
    const userRows = getSheetData_(ss.getSheetByName(SHEET_USERS));
    const userMap = {};
    const usersList = [];

    userRows.forEach(r => {
      const uid = String(r[0]);
      const isSample = r[10] === true || String(r[10]).toUpperCase() === 'TRUE';
      const active = r[6] === true || String(r[6]).toUpperCase() === 'TRUE';
      userMap[uid] = {
        userId: uid,
        username: String(r[1]),
        fullName: String(r[2]),
        email: String(r[3]),
        department: String(r[4]),
        role: String(r[5]),
        active: active,
        isSample: isSample
      };
      if (isAdmin && !isSample) {
        usersList.push(userMap[uid]);
      }
    });

    const reqRows = getSheetData_(ss.getSheetByName(SHEET_REQUESTS));
    const requests = [];

    reqRows.forEach(r => {
      const ownerId = String(r[1]);
      if (!isAdmin && ownerId !== currentUser.userId) return;

      const owner = userMap[ownerId] || {
        fullName: 'Người dùng ẩn',
        department: 'Khác',
        username: ownerId
      };
      let extraObj = {};
      try {
        extraObj = r[16] ? JSON.parse(String(r[16])) : {};
      } catch (err) {
        extraObj = {};
      }

      requests.push({
        requestId: String(r[0]),
        userId: ownerId,
        fullName: owner.fullName,
        username: owner.username,
        department: owner.department,
        category: String(r[2] || ''),
        title: String(r[3] || ''),
        details: String(r[4] || ''),
        startDate: formatDateYMD_(r[5]),
        endDate: formatDateYMD_(r[6]),
        reason: String(r[7] || ''),
        status: String(r[8] || 'Chờ duyệt'),
        adminNote: String(r[9] || ''),
        decidedBy: String(r[10] || ''),
        decidedAt: String(r[11] || ''),
        createdAt: String(r[12] || ''),
        updatedAt: String(r[13] || ''),
        isSample: r[14] === true || String(r[14]).toUpperCase() === 'TRUE',
        seedBatchId: String(r[15] || ''),
        extraData: extraObj
      });
    });

    requests.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    let logs = [];
    if (isAdmin) {
      const logRows = getSheetData_(ss.getSheetByName(SHEET_LOGS));
      logs = logRows.slice(-80).reverse().map(l => ({
        actor: String(l[0]),
        action: String(l[1]),
        requestId: String(l[2]),
        note: String(l[3]),
        timestamp: String(l[4])
      }));
    }

    return {
      ok: true,
      user: currentUser,
      formConfig: getFormConfigInternal_(),
      requests: requests,
      users: usersList,
      logs: logs
    };
  } catch (e) {
    return { ok: false, error: e.message, unauthorized: true };
  }
}

function apiChangePassword(token, oldPassword, newPassword) {
  const newPwd = String(newPassword || '');
  if (newPwd.length < 6) {
    return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const auth = authenticate_(token, false);
    const shUsers = auth.ss.getSheetByName(SHEET_USERS);
    const rows = getSheetData_(shUsers);

    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === auth.user.userId) {
        const curHash = String(rows[i][7]);
        const curSalt = String(rows[i][8]);
        if (hashPassword_(String(oldPassword || ''), curSalt) !== curHash) {
          return { ok: false, error: 'Mật khẩu hiện tại không chính xác.' };
        }
        const nextSalt = Utilities.getUuid().replace(/-/g, '');
        const nextHash = hashPassword_(newPwd, nextSalt);
        shUsers.getRange(i + 2, 8, 1, 3).setValues([[nextHash, nextSalt, false]]);
        appendLog_(auth.ss, auth.user.username, 'CHANGE_PASSWORD', '-', 'Đổi mật khẩu cá nhân');
        return { ok: true };
      }
    }
    return { ok: false, error: 'Không tìm thấy tài khoản.' };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function apiSubmitRequest(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const auth = authenticate_(token, false);
    if (auth.user.mustChangePassword) {
      return { ok: false, error: 'Vui lòng đổi mật khẩu lần đầu trước khi gửi yêu cầu.' };
    }

    const cfg = getFormConfigInternal_();
    const data = payload || {};
    validateRequestByConfig_(cfg, data);

    const nowIso = new Date().toISOString();
    const reqId = 'REQ_' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMddHHmmss') + '_' +
      Math.floor(100 + Math.random() * 900);

    const extraClean = sanitizeExtraData_(cfg, data.extraData || {});

    const row = [
      reqId,
      auth.user.userId,
      String(data.category || '').trim(),
      String(data.title || '').trim(),
      String(data.details || '').trim(),
      String(data.startDate || '').trim(),
      String(data.endDate || '').trim(),
      String(data.reason || '').trim(),
      'Chờ duyệt',
      '',
      '',
      '',
      nowIso,
      nowIso,
      false,
      '',
      JSON.stringify(extraClean)
    ];

    const shReqs = auth.ss.getSheetByName(SHEET_REQUESTS);
    shReqs.appendRow(row);
    appendLog_(auth.ss, auth.user.username, 'CREATE_REQUEST', reqId, 'Gửi công việc: ' + row[3]);

    return { ok: true, requestId: reqId };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function apiUpdateOwnRequest(token, requestId, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const auth = authenticate_(token, false);
    const cfg = getFormConfigInternal_();
    const data = payload || {};
    validateRequestByConfig_(cfg, data);

    const shReqs = auth.ss.getSheetByName(SHEET_REQUESTS);
    const rows = getSheetData_(shReqs);

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (String(r[0]) === String(requestId)) {
        if (String(r[1]) !== auth.user.userId) {
          return { ok: false, error: 'Bạn chỉ được sửa yêu cầu của chính mình.' };
        }
        if (String(r[8]) !== 'Chờ duyệt') {
          return { ok: false, error: 'Chỉ được chỉnh sửa yêu cầu khi đang ở trạng thái Chờ duyệt.' };
        }
        const nowIso = new Date().toISOString();
        const extraClean = sanitizeExtraData_(cfg, data.extraData || {});

        r[2] = String(data.category || '').trim();
        r[3] = String(data.title || '').trim();
        r[4] = String(data.details || '').trim();
        r[5] = String(data.startDate || '').trim();
        r[6] = String(data.endDate || '').trim();
        r[7] = String(data.reason || '').trim();
        r[13] = nowIso;
        r[16] = JSON.stringify(extraClean);

        shReqs.getRange(i + 2, 1, 1, HEADERS_REQUESTS.length).setValues([r]);
        appendLog_(auth.ss, auth.user.username, 'USER_EDIT_REQUEST', requestId, 'Cập nhật nội dung yêu cầu');
        return { ok: true };
      }
    }
    return { ok: false, error: 'Không tìm thấy yêu cầu cần sửa.' };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function apiWithdrawRequest(token, requestId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const auth = authenticate_(token, false);
    const shReqs = auth.ss.getSheetByName(SHEET_REQUESTS);
    const rows = getSheetData_(shReqs);

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (String(r[0]) === String(requestId)) {
        if (String(r[1]) !== auth.user.userId) {
          return { ok: false, error: 'Không có quyền thao tác trên yêu cầu này.' };
        }
        if (String(r[8]) !== 'Chờ duyệt') {
          return { ok: false, error: 'Chỉ có thể rút yêu cầu khi đang Chờ duyệt.' };
        }
        const nowIso = new Date().toISOString();
        r[8] = 'Đã rút';
        r[13] = nowIso;
        shReqs.getRange(i + 2, 1, 1, HEADERS_REQUESTS.length).setValues([r]);
        appendLog_(auth.ss, auth.user.username, 'WITHDRAW_REQUEST', requestId, 'Người dùng rút yêu cầu');
        return { ok: true };
      }
    }
    return { ok: false, error: 'Không tìm thấy yêu cầu.' };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminProcessRequest(token, requestId, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const auth = authenticate_(token, true);
    const cfg = getFormConfigInternal_();
    const data = payload || {};
    const nextStatus = String(data.status || '').trim();
    const adminNote = String(data.adminNote || '').trim();

    const allowedStatuses = ['Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Đã rút'];
    if (allowedStatuses.indexOf(nextStatus) === -1) {
      return { ok: false, error: 'Trạng thái xử lý không hợp lệ.' };
    }
    if (nextStatus === 'Từ chối' && !adminNote) {
      return { ok: false, error: 'Bắt buộc nhập lý do vào ghi chú Admin khi Từ chối yêu cầu.' };
    }

    validateRequestByConfig_(cfg, data);

    const shReqs = auth.ss.getSheetByName(SHEET_REQUESTS);
    const rows = getSheetData_(shReqs);

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (String(r[0]) === String(requestId)) {
        const nowIso = new Date().toISOString();
        const extraClean = sanitizeExtraData_(cfg, data.extraData || {});

        r[2] = String(data.category || '').trim();
        r[3] = String(data.title || '').trim();
        r[4] = String(data.details || '').trim();
        r[5] = String(data.startDate || '').trim();
        r[6] = String(data.endDate || '').trim();
        r[7] = String(data.reason || '').trim();
        r[8] = nextStatus;
        r[9] = adminNote;
        r[10] = auth.user.username;
        r[11] = nowIso;
        r[13] = nowIso;
        r[16] = JSON.stringify(extraClean);

        shReqs.getRange(i + 2, 1, 1, HEADERS_REQUESTS.length).setValues([r]);
        appendLog_(
          auth.ss,
          auth.user.username,
          'ADMIN_PROCESS',
          requestId,
          'Trạng thái: ' + nextStatus + (adminNote ? ' | Ghi chú: ' + adminNote : '')
        );
        return { ok: true };
      }
    }
    return { ok: false, error: 'Không tìm thấy yêu cầu.' };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function apiSaveFormConfig(token, newConfig) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const auth = authenticate_(token, true);
    if (!newConfig || !Array.isArray(newConfig.fields)) {
      return { ok: false, error: 'Dữ liệu cấu hình biểu mẫu không hợp lệ.' };
    }

    const baseIds = ['category', 'title', 'details', 'startDate', 'endDate', 'reason'];
    const cleanFields = baseIds.map(id => {
      const found = newConfig.fields.find(f => f.id === id) || {};
      const def = DEFAULT_FORM_CONFIG.fields.find(f => f.id === id);
      const item = {
        id: id,
        label: String(found.label || def.label).trim() || def.label,
        type: def.type,
        required: id === 'title' ? true : Boolean(found.required),
        visible: id === 'title' ? true : (found.visible !== false)
      };
      if (id === 'category') {
        const opts = Array.isArray(found.options)
          ? found.options.map(o => String(o).trim()).filter(Boolean)
          : def.options;
        item.options = opts.length > 0 ? opts : def.options;
      }
      return item;
    });

    const allowedCustomTypes = ['text', 'number', 'date', 'select'];
    const rawCustom = Array.isArray(newConfig.customFields) ? newConfig.customFields.slice(0, 4) : [];
    const cleanCustom = rawCustom.map((cf, idx) => {
      const cid = String(cf.id || ('custom_' + (idx + 1))).replace(/[^a-zA-Z0-9_]/g, '');
      const ctype = allowedCustomTypes.indexOf(cf.type) !== -1 ? cf.type : 'text';
      const obj = {
        id: cid || ('custom_' + (idx + 1)),
        label: String(cf.label || ('Trường bổ sung ' + (idx + 1))).trim(),
        type: ctype,
        required: Boolean(cf.required),
        visible: cf.visible !== false
      };
      if (ctype === 'select') {
        const opts = Array.isArray(cf.options)
          ? cf.options.map(o => String(o).trim()).filter(Boolean)
          : [];
        obj.options = opts.length > 0 ? opts : ['Lựa chọn 1', 'Lựa chọn 2'];
      }
      return obj;
    });

    const finalCfg = { fields: cleanFields, customFields: cleanCustom };
    PropertiesService.getScriptProperties().setProperty(PROP_FORM_CFG, JSON.stringify(finalCfg));
    appendLog_(auth.ss, auth.user.username, 'UPDATE_FORM_CONFIG', '-', 'Cập nhật cấu hình biểu mẫu công việc');

    return { ok: true, formConfig: finalCfg };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function apiCreateUser(token, userPayload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let createdUser = null;
  let tempPassword = '';

  try {
    const auth = authenticate_(token, true);
    const p = userPayload || {};
    const username = String(p.username || '').trim().toLowerCase();
    const fullName = String(p.fullName || '').trim();
    const email = String(p.email || '').trim();
    const department = String(p.department || '').trim();
    const role = p.role === 'Admin' ? 'Admin' : 'User';
    const sendEmail = Boolean(p.sendEmail);

    if (!username || !/^[a-z0-9._-]{3,30}$/.test(username)) {
      return { ok: false, error: 'Username phải từ 3–30 ký tự (chữ thường, số, dấu chấm, gạch dưới).' };
    }
    if (!fullName || !department) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ Họ tên và Phòng ban.' };
    }
    if (sendEmail && (!email || email.indexOf('@') === -1)) {
      return { ok: false, error: 'Vui lòng nhập email hợp lệ để gửi thông báo.' };
    }

    const shUsers = auth.ss.getSheetByName(SHEET_USERS);
    const rows = getSheetData_(shUsers);
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][1]).trim().toLowerCase() === username) {
        return { ok: false, error: 'Tên đăng nhập "' + username + '" đã tồn tại.' };
      }
    }

    tempPassword = 'Temp@' + Math.floor(100000 + Math.random() * 900000);
    const salt = Utilities.getUuid().replace(/-/g, '');
    const hash = hashPassword_(tempPassword, salt);
    const userId = 'USR_' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMddHHmmss') + '_' +
      Math.floor(10 + Math.random() * 89);

    shUsers.appendRow([
      userId, username, fullName, email, department,
      role, true, hash, salt, true, false
    ]);

    appendLog_(auth.ss, auth.user.username, 'CREATE_USER', '-', 'Tạo tài khoản: ' + username + ' (' + role + ')');

    createdUser = {
      userId: userId,
      username: username,
      fullName: fullName,
      email: email,
      department: department,
      role: role,
      active: true,
      sendEmail: sendEmail
    };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }

  // Lưu User xong mới gửi email (tách riêng lỗi gửi mail)
  let emailSent = false;
  let emailError = '';
  if (createdUser && createdUser.sendEmail && createdUser.email) {
    try {
      const appUrl = ScriptApp.getService().getUrl() || '(URL Web App chưa xuất bản)';
      const subject = '[Quản lý theo dõi công việc] Thông tin tài khoản mới';
      const body =
        'Xin chào ' + createdUser.fullName + ',\n\n' +
        'Tài khoản truy cập hệ thống Quản lý theo dõi công việc của bạn đã được tạo:\n' +
        '- Đường dẫn truy cập: ' + appUrl + '\n' +
        '- Tên đăng nhập: ' + createdUser.username + '\n' +
        '- Mật khẩu tạm thời: ' + tempPassword + '\n\n' +
        'Vui lòng đăng nhập và đổi mật khẩu ngay ở lần truy cập đầu tiên.\n' +
        'Trân trọng.';
      MailApp.sendEmail(createdUser.email, subject, body);
      emailSent = true;
    } catch (mailErr) {
      emailError = mailErr.message;
    }
  }

  return {
    ok: true,
    user: createdUser,
    tempPassword: tempPassword,
    emailSent: emailSent,
    emailError: emailError
  };
}

function apiAdminManageUser(token, targetUserId, actionType, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const auth = authenticate_(token, true);
    const shUsers = auth.ss.getSheetByName(SHEET_USERS);
    const rows = getSheetData_(shUsers);

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (String(r[0]) === String(targetUserId)) {
        const isSample = r[10] === true || String(r[10]).toUpperCase() === 'TRUE';
        if (isSample) {
          return { ok: false, error: 'Không thể chỉnh sửa hồ sơ mẫu.' };
        }
        const uname = String(r[1]);

        if (actionType === 'UPDATE_INFO') {
          const p = payload || {};
          const fullName = String(p.fullName || r[2]).trim();
          const email = String(p.email || '').trim();
          const department = String(p.department || r[4]).trim();
          const role = p.role === 'Admin' ? 'Admin' : 'User';
          if (uname === 'admin' && role !== 'Admin') {
            return { ok: false, error: 'Không thể hạ quyền tài khoản admin gốc.' };
          }
          r[2] = fullName;
          r[3] = email;
          r[4] = department;
          r[5] = role;
          shUsers.getRange(i + 2, 1, 1, HEADERS_USERS.length).setValues([r]);
          appendLog_(auth.ss, auth.user.username, 'UPDATE_USER', '-', 'Cập nhật hồ sơ: ' + uname);
          return { ok: true };
        }

        if (actionType === 'TOGGLE_ACTIVE') {
          if (uname === 'admin') {
            return { ok: false, error: 'Không thể khóa tài khoản admin gốc.' };
          }
          const curActive = r[6] === true || String(r[6]).toUpperCase() === 'TRUE';
          const nextActive = !curActive;
          r[6] = nextActive;
          shUsers.getRange(i + 2, 7).setValue(nextActive);
          if (!nextActive) {
            revokeUserSessions_(auth.ss, targetUserId);
          }
          appendLog_(
            auth.ss,
            auth.user.username,
            nextActive ? 'UNLOCK_USER' : 'LOCK_USER',
            '-',
            (nextActive ? 'Mở khóa: ' : 'Khóa tài khoản: ') + uname
          );
          return { ok: true, active: nextActive };
        }

        if (actionType === 'RESET_PASSWORD') {
          const tempPwd = 'Reset@' + Math.floor(100000 + Math.random() * 900000);
          const salt = Utilities.getUuid().replace(/-/g, '');
          const hash = hashPassword_(tempPwd, salt);
          shUsers.getRange(i + 2, 8, 1, 3).setValues([[hash, salt, true]]);
          revokeUserSessions_(auth.ss, targetUserId);
          appendLog_(auth.ss, auth.user.username, 'RESET_PASSWORD', '-', 'Đặt lại mật khẩu cho: ' + uname);
          return { ok: true, tempPassword: tempPwd, username: uname };
        }

        return { ok: false, error: 'Hành động quản lý tài khoản không hợp lệ.' };
      }
    }
    return { ok: false, error: 'Không tìm thấy tài khoản.' };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

/* ================= KIỂM TRA DỮ LIỆU THEO CẤU HÌNH ================= */

function validateRequestByConfig_(cfg, data) {
  const fieldMap = {};
  (cfg.fields || []).forEach(f => { fieldMap[f.id] = f; });

  if (fieldMap.category && fieldMap.category.visible && fieldMap.category.required) {
    if (!String(data.category || '').trim()) {
      throw new Error('Vui lòng chọn "' + fieldMap.category.label + '".');
    }
  }
  if (!String(data.title || '').trim()) {
    throw new Error('Vui lòng nhập "' + ((fieldMap.title && fieldMap.title.label) || 'Tên công việc') + '".');
  }
  if (fieldMap.details && fieldMap.details.visible && fieldMap.details.required) {
    if (!String(data.details || '').trim()) {
      throw new Error('Vui lòng nhập "' + fieldMap.details.label + '".');
    }
  }
  if (fieldMap.startDate && fieldMap.startDate.visible && fieldMap.startDate.required && !data.startDate) {
    throw new Error('Vui lòng chọn "' + fieldMap.startDate.label + '".');
  }
  if (fieldMap.endDate && fieldMap.endDate.visible && fieldMap.endDate.required && !data.endDate) {
    throw new Error('Vui lòng chọn "' + fieldMap.endDate.label + '".');
  }
  if (fieldMap.reason && fieldMap.reason.visible && fieldMap.reason.required && !String(data.reason || '').trim()) {
    throw new Error('Vui lòng nhập "' + fieldMap.reason.label + '".');
  }

  if (data.startDate && data.endDate) {
    if (String(data.endDate) < String(data.startDate)) {
      throw new Error('Ngày kết thúc không được nhỏ hơn ngày bắt đầu.');
    }
  }

  const extra = data.extraData || {};
  (cfg.customFields || []).forEach(cf => {
    if (cf.visible && cf.required) {
      const val = extra[cf.id];
      if (val === undefined || val === null || String(val).trim() === '') {
        throw new Error('Vui lòng nhập "' + cf.label + '".');
      }
    }
  });
}

function sanitizeExtraData_(cfg, rawExtra) {
  const out = {};
  (cfg.customFields || []).forEach(cf => {
    if (rawExtra && Object.prototype.hasOwnProperty.call(rawExtra, cf.id)) {
      out[cf.id] = String(rawExtra[cf.id] == null ? '' : rawExtra[cf.id]).trim();
    }
  });
  return out;
}