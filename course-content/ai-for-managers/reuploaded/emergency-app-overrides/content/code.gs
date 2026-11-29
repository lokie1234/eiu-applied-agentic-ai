/**
 * QUẢN LÝ PHÊ DUYỆT NỘI DUNG - GOOGLE APPS SCRIPT BACKEND
 */

const PROP_SHEET_ID = 'CONTENT_APPROVAL_SHEET_ID';
const PROP_FORM_CFG = 'CONTENT_APPROVAL_FORM_CFG';
const SEED_BATCH_ID = 'SEED_CONTENT_V1';
const SESSION_HOURS = 8;

const DEFAULT_FORM_CONFIG = {
  fields: {
    category: {
      label: 'Loại nội dung',
      required: true,
      visible: true,
      options: ['Thông báo', 'Bài viết', 'Tài liệu']
    },
    title: { label: 'Tiêu đề nội dung', required: true, visible: true },
    details: { label: 'Nội dung cần duyệt', required: true, visible: true },
    startDate: { label: 'Ngày bắt đầu', required: true, visible: true },
    endDate: { label: 'Ngày kết thúc', required: true, visible: true },
    reason: { label: 'Lý do / Mục đích', required: true, visible: true }
  },
  customFields: []
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Quản lý phê duyệt nội dung')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function setup() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const props = PropertiesService.getScriptProperties();
    let sheetId = props.getProperty(PROP_SHEET_ID);
    let ss = null;

    if (sheetId) {
      try {
        ss = SpreadsheetApp.openById(sheetId);
      } catch (e) {
        ss = null;
      }
    }

    if (!ss) {
      ss = SpreadsheetApp.create('Quản lý phê duyệt nội dung - DB');
      sheetId = ss.getId();
      props.setProperty(PROP_SHEET_ID, sheetId);
    }

    if (!props.getProperty(PROP_FORM_CFG)) {
      props.setProperty(PROP_FORM_CFG, JSON.stringify(DEFAULT_FORM_CONFIG));
    }

    const sheetsMeta = [
      {
        name: 'Users',
        headers: ['userId', 'username', 'fullName', 'email', 'department', 'role', 'active', 'passwordHash', 'salt', 'mustChangePassword', 'isSample']
      },
      {
        name: 'Requests',
        headers: ['requestId', 'userId', 'category', 'title', 'details', 'startDate', 'endDate', 'reason', 'status', 'adminNote', 'decidedBy', 'decidedAt', 'createdAt', 'updatedAt', 'isSample', 'seedBatchId', 'customData']
      },
      {
        name: 'Sessions',
        headers: ['tokenHash', 'userId', 'expiresAt']
      },
      {
        name: 'Logs',
        headers: ['actor', 'action', 'requestId', 'note', 'timestamp']
      }
    ];

    sheetsMeta.forEach(meta => {
      let sh = ss.getSheetByName(meta.name);
      if (!sh) {
        sh = ss.insertSheet(meta.name);
      }
      if (sh.getLastRow() === 0) {
        sh.getRange(1, 1, 1, meta.headers.length).setValues([meta.headers]);
        sh.setFrozenRows(1);
      }
    });

    const defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính1');
    if (defaultSheet && ss.getSheets().length > 1) {
      try { ss.deleteSheet(defaultSheet); } catch (e) {}
    }

    const userSheet = ss.getSheetByName('Users');
    const existingUsers = getSheetData_(userSheet);
    const existingIds = new Set(existingUsers.map(u => String(u.userId)));
    const existingUsernames = new Set(existingUsers.map(u => String(u.username).toLowerCase()));

    const usersToAdd = [];
    if (!existingIds.has('USR_ADMIN') && !existingUsernames.has('admin')) {
      const salt = Utilities.getUuid();
      const hash = hashString_('123456', salt);
      usersToAdd.push([
        'USR_ADMIN', 'admin', 'Quản trị viên Hệ thống', 'admin@example.local',
        'Ban Điều Hành', 'Admin', true, hash, salt, true, false
      ]);
    }

    const sampleProfiles = [
      { id: 'USR_SMP_01', un: 'sample_linh', name: 'Nguyễn Thùy Linh', email: 'linh.nt@sample.local', dept: 'Truyền thông & PR' },
      { id: 'USR_SMP_02', un: 'sample_minh', name: 'Trần Hoàng Minh', email: 'minh.th@sample.local', dept: 'Marketing' },
      { id: 'USR_SMP_03', un: 'sample_huong', name: 'Lê Lan Hương', email: 'huong.ll@sample.local', dept: 'Nhân sự' },
      { id: 'USR_SMP_04', un: 'sample_tuan', name: 'Phạm Anh Tuấn', email: 'tuan.pa@sample.local', dept: 'Sản phẩm' },
      { id: 'USR_SMP_05', un: 'sample_vy', name: 'Đỗ Khánh Vy', email: 'vy.dk@sample.local', dept: 'Kinh doanh' }
    ];

    sampleProfiles.forEach(p => {
      if (!existingIds.has(p.id)) {
        usersToAdd.push([
          p.id, p.un, p.name, p.email, p.dept, 'User', false, '', '', false, true
        ]);
      }
    });

    if (usersToAdd.length > 0) {
      userSheet.getRange(userSheet.getLastRow() + 1, 1, usersToAdd.length, 11).setValues(usersToAdd);
    }

    const reqSheet = ss.getSheetByName('Requests');
    const existingReqs = getSheetData_(reqSheet);
    const existingReqIds = new Set(existingReqs.map(r => String(r.requestId)));

    const statuses = [
      ...Array(20).fill('Chờ duyệt'),
      ...Array(18).fill('Đã duyệt'),
      ...Array(8).fill('Từ chối'),
      ...Array(4).fill('Đã rút')
    ];

    const categories = ['Thông báo', 'Bài viết', 'Tài liệu'];
    const titlesPool = [
      'Thông báo lịch nghỉ lễ và trực vận hành toàn công ty',
      'Bài viết giới thiệu tính năng mới trên cổng khách hàng',
      'Tài liệu hướng dẫn quy trình bảo mật thông tin nội bộ',
      'Thông báo cập nhật chính sách phúc lợi quý mới',
      'Bài viết tổng kết sự kiện hội thảo chuyển đổi số',
      'Tài liệu đào tạo hội nhập dành cho nhân sự mới',
      'Thông báo điều chỉnh khung giờ làm việc linh hoạt',
      'Bài viết chia sẻ câu chuyện khách hàng tiêu biểu tháng',
      'Tài liệu quy chuẩn nhận diện thương hiệu trên mạng xã hội',
      'Thông báo tổ chức chương trình khám sức khỏe định kỳ'
    ];
    const reasonsPool = [
      'Truyền thông kịp thời tới toàn thể cán bộ nhân viên trước kỳ áp dụng',
      'Đăng tải trên fanpage và website chính thức phục vụ chiến dịch tháng',
      'Chuẩn hóa tài liệu lưu hành nội bộ theo quy định mới của ban điều hành',
      'Tăng cường nhận diện thương hiệu và thu hút tương tác khách hàng mục tiêu',
      'Cập nhật thông tin chính xác cho các phòng ban phối hợp triển khai'
    ];
    const adminNotesApprove = [
      'Nội dung rõ ràng, đúng chuẩn thương hiệu. Đồng ý ban hành.',
      'Đã rà soát câu chữ và thời gian áp dụng. Phê duyệt đăng tải.',
      'Thông tin đầy đủ, bố cục mạch lạc. Duyệt triển khai theo kế hoạch.'
    ];
    const adminNotesReject = [
      'Cần bổ sung số liệu dẫn chứng cụ thể và điều chỉnh lại tiêu đề ngắn gọn hơn.',
      'Thời gian áp dụng chưa khớp với lịch chung của công ty, vui lòng rà soát lại.',
      'Nội dung còn trùng lặp thông báo cũ, đề nghị biên tập lại trọng tâm.'
    ];

    const now = new Date();
    const reqRows = [];

    for (let i = 1; i <= 50; i++) {
      const reqId = 'REQ_SMP_' + String(i).padStart(3, '0');
      if (existingReqIds.has(reqId)) continue;

      const status = statuses[i - 1];
      const profile = sampleProfiles[(i - 1) % sampleProfiles.length];
      const category = categories[(i - 1) % categories.length];
      const title = titlesPool[(i - 1) % titlesPool.length] + ' (Đợt ' + ((i % 5) + 1) + ')';
      const details = 'Nội dung chi tiết cho "' + title + '". Đã kiểm tra chính tả, bố cục trình bày và thông tin liên hệ đầu mối của phòng ' + profile.dept + '.';
      const reason = reasonsPool[(i - 1) % reasonsPool.length];

      const daysAgo = Math.floor(((i - 1) * 89) / 49);
      const createdDate = new Date(now.getTime() - daysAgo * 86400000 - ((i % 8) * 3600000));
      const startDate = new Date(createdDate.getTime() + 2 * 86400000);
      const endDate = new Date(startDate.getTime() + (7 + (i % 14)) * 86400000);

      const createdStr = formatDateTime_(createdDate);
      const startStr = formatDate_(startDate);
      const endStr = formatDate_(endDate);

      let adminNote = '';
      let decidedBy = '';
      let decidedAt = '';
      let updatedAt = createdStr;

      if (status === 'Đã duyệt') {
        adminNote = adminNotesApprove[i % adminNotesApprove.length];
        decidedBy = 'USR_ADMIN';
        const dDate = new Date(createdDate.getTime() + 14400000);
        decidedAt = formatDateTime_(dDate);
        updatedAt = decidedAt;
      } else if (status === 'Từ chối') {
        adminNote = adminNotesReject[i % adminNotesReject.length];
        decidedBy = 'USR_ADMIN';
        const dDate = new Date(createdDate.getTime() + 18000000);
        decidedAt = formatDateTime_(dDate);
        updatedAt = decidedAt;
      } else if (status === 'Đã rút') {
        const dDate = new Date(createdDate.getTime() + 7200000);
        updatedAt = formatDateTime_(dDate);
      }

      reqRows.push([
        reqId, profile.id, category, title, details, startStr, endStr, reason,
        status, adminNote, decidedBy, decidedAt, createdStr, updatedAt,
        true, SEED_BATCH_ID, '{}'
      ]);
    }

    if (reqRows.length > 0) {
      reqSheet.getRange(reqSheet.getLastRow() + 1, 1, reqRows.length, 17).setValues(reqRows);
    }

    const url = ss.getUrl();
    Logger.log('Google Sheet: ' + url);
    return {
      ok: true,
      spreadsheetUrl: url,
      addedUsers: usersToAdd.length,
      addedRequests: reqRows.length
    };
  } finally {
    lock.releaseLock();
  }
}

function clearSampleData_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = getSpreadsheet_();
    ['Requests', 'Users'].forEach(name => {
      const sh = ss.getSheetByName(name);
      const data = sh.getDataRange().getValues();
      if (data.length <= 1) return;
      const headers = data[0];
      const sampleIdx = headers.indexOf('isSample');
      if (sampleIdx === -1) return;

      const kept = [headers];
      for (let i = 1; i < data.length; i++) {
        const isSmp = data[i][sampleIdx] === true || String(data[i][sampleIdx]).toLowerCase() === 'true';
        if (!isSmp) kept.push(data[i]);
      }
      sh.clearContents();
      sh.getRange(1, 1, kept.length, headers.length).setValues(kept);
    });
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiLogin(username, password) {
  username = String(username || '').trim();
  password = String(password || '');
  if (!username || !password) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' };
  }

  const ss = getSpreadsheet_();
  const users = getSheetData_(ss.getSheetByName('Users'));
  const user = users.find(u => String(u.username).toLowerCase() === username.toLowerCase());

  if (!user) {
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
  }
  if (user.isSample === true || String(user.isSample).toLowerCase() === 'true') {
    return { ok: false, error: 'Tài khoản dữ liệu mẫu không được phép đăng nhập.' };
  }
  if (!(user.active === true || String(user.active).toLowerCase() === 'true')) {
    return { ok: false, error: 'Tài khoản đã bị khóa. Liên hệ Admin để được hỗ trợ.' };
  }
  if (!user.passwordHash || !user.salt) {
    return { ok: false, error: 'Tài khoản chưa thiết lập mật khẩu hợp lệ.' };
  }

  const calcHash = hashString_(password, String(user.salt));
  if (calcHash !== String(user.passwordHash)) {
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
  }

  const rawToken = Utilities.getUuid();
  const tokenHash = hashString_(rawToken, 'SESSION_STATIC_PEPPER');
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600000).toISOString();

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sessSheet = ss.getSheetByName('Sessions');
    sessSheet.appendRow([tokenHash, user.userId, expiresAt]);
    writeLog_(ss, user.username, 'ĐĂNG_NHẬP', '', 'Đăng nhập thành công');
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    token: rawToken,
    user: sanitizeUser_(user),
    formConfig: getFormConfig_()
  };
}

function apiRestoreSession(token) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  return {
    ok: true,
    user: sanitizeUser_(auth.user),
    formConfig: getFormConfig_()
  };
}

function apiLogout(token) {
  if (!token) return { ok: true };
  const tokenHash = hashString_(String(token), 'SESSION_STATIC_PEPPER');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    revokeSessionsByFilter_(ss, row => row[0] === tokenHash);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiChangePassword(token, oldPassword, newPassword) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  oldPassword = String(oldPassword || '');
  newPassword = String(newPassword || '');
  if (newPassword.length < 6) {
    return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
  }
  if (oldPassword === newPassword) {
    return { ok: false, error: 'Mật khẩu mới không được trùng mật khẩu cũ.' };
  }

  const ss = getSpreadsheet_();
  const userSheet = ss.getSheetByName('Users');
  const data = userSheet.getDataRange().getValues();
  const headers = data[0];
  const rowIdx = data.findIndex((r, i) => i > 0 && r[0] === auth.user.userId);
  if (rowIdx === -1) return { ok: false, error: 'Không tìm thấy tài khoản.' };

  const currentHash = String(data[rowIdx][headers.indexOf('passwordHash')]);
  const currentSalt = String(data[rowIdx][headers.indexOf('salt')]);
  if (hashString_(oldPassword, currentSalt) !== currentHash) {
    return { ok: false, error: 'Mật khẩu hiện tại không chính xác.' };
  }

  const newSalt = Utilities.getUuid();
  const newHash = hashString_(newPassword, newSalt);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    data[rowIdx][headers.indexOf('passwordHash')] = newHash;
    data[rowIdx][headers.indexOf('salt')] = newSalt;
    data[rowIdx][headers.indexOf('mustChangePassword')] = false;
    userSheet.getRange(rowIdx + 1, 1, 1, headers.length).setValues([data[rowIdx]]);
    writeLog_(ss, auth.user.username, 'ĐỔI_MẬT_KHẨU', '', 'Người dùng đổi mật khẩu cá nhân');
  } finally {
    lock.releaseLock();
  }

  return { ok: true };
}

function apiLoadAppData(token) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };
  if (auth.user.mustChangePassword) {
    return { ok: false, error: 'MUST_CHANGE_PASSWORD' };
  }

  const ss = getSpreadsheet_();
  const users = getSheetData_(ss.getSheetByName('Users'));
  const userMap = {};
  users.forEach(u => {
    userMap[u.userId] = {
      userId: u.userId,
      username: u.username,
      fullName: u.fullName,
      department: u.department,
      role: u.role,
      active: u.active === true || String(u.active).toLowerCase() === 'true',
      isSample: u.isSample === true || String(u.isSample).toLowerCase() === 'true'
    };
  });

  const isAdmin = auth.user.role === 'Admin';
  const rawRequests = getSheetData_(ss.getSheetByName('Requests'));

  const requests = rawRequests
    .filter(r => isAdmin || String(r.userId) === String(auth.user.userId))
    .map(r => {
      const owner = userMap[r.userId] || { fullName: 'Không rõ', department: 'Khác', username: '' };
      let customObj = {};
      try {
        if (r.customData) customObj = JSON.parse(r.customData);
      } catch (e) {}
      return {
        requestId: String(r.requestId),
        userId: String(r.userId),
        ownerName: owner.fullName,
        ownerUsername: owner.username,
        department: owner.department,
        category: String(r.category || ''),
        title: String(r.title || ''),
        details: String(r.details || ''),
        startDate: normalizeDateCell_(r.startDate),
        endDate: normalizeDateCell_(r.endDate),
        reason: String(r.reason || ''),
        status: String(r.status || 'Chờ duyệt'),
        adminNote: String(r.adminNote || ''),
        decidedBy: r.decidedBy ? (userMap[r.decidedBy] ? userMap[r.decidedBy].fullName : String(r.decidedBy)) : '',
        decidedAt: normalizeDateTimeCell_(r.decidedAt),
        createdAt: normalizeDateTimeCell_(r.createdAt),
        updatedAt: normalizeDateTimeCell_(r.updatedAt),
        isSample: r.isSample === true || String(r.isSample).toLowerCase() === 'true',
        customData: customObj
      };
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const rawLogs = getSheetData_(ss.getSheetByName('Logs'));
  const logs = rawLogs
    .filter(l => isAdmin || String(l.actor) === String(auth.user.username))
    .slice(-100)
    .reverse()
    .map(l => ({
      actor: String(l.actor || ''),
      action: String(l.action || ''),
      requestId: String(l.requestId || ''),
      note: String(l.note || ''),
      timestamp: normalizeDateTimeCell_(l.timestamp)
    }));

  const userList = isAdmin ? users.map(u => sanitizeUser_(u)) : [];

  return {
    ok: true,
    user: sanitizeUser_(auth.user),
    formConfig: getFormConfig_(),
    requests: requests,
    users: userList,
    logs: logs
  };
}

function apiCreateRequest(token, payload) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const cfg = getFormConfig_();
  const valid = validateRequestPayload_(payload, cfg);
  if (!valid.ok) return { ok: false, error: valid.error };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const reqSheet = ss.getSheetByName('Requests');
    const reqId = 'REQ_' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMdd_HHmmss') + '_' + Math.floor(100 + Math.random() * 900);
    const nowStr = formatDateTime_(new Date());

    reqSheet.appendRow([
      reqId,
      auth.user.userId,
      valid.data.category,
      valid.data.title,
      valid.data.details,
      valid.data.startDate,
      valid.data.endDate,
      valid.data.reason,
      'Chờ duyệt',
      '',
      '',
      '',
      nowStr,
      nowStr,
      false,
      '',
      JSON.stringify(valid.data.customData)
    ]);

    writeLog_(ss, auth.user.username, 'TẠO_YÊU_CẦU', reqId, valid.data.title);
    return { ok: true, requestId: reqId };
  } finally {
    lock.releaseLock();
  }
}

function apiUpdateOwnRequest(token, requestId, payload) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const cfg = getFormConfig_();
  const valid = validateRequestPayload_(payload, cfg);
  if (!valid.ok) return { ok: false, error: valid.error };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const reqSheet = ss.getSheetByName('Requests');
    const data = reqSheet.getDataRange().getValues();
    const headers = data[0];
    const rowIdx = data.findIndex((r, i) => i > 0 && String(r[0]) === String(requestId));

    if (rowIdx === -1) return { ok: false, error: 'Không tìm thấy yêu cầu.' };
    if (String(data[rowIdx][headers.indexOf('userId')]) !== String(auth.user.userId)) {
      return { ok: false, error: 'Bạn không có quyền sửa yêu cầu của người khác.' };
    }
    if (String(data[rowIdx][headers.indexOf('status')]) !== 'Chờ duyệt') {
      return { ok: false, error: 'Chỉ được chỉnh sửa yêu cầu khi trạng thái là Chờ duyệt.' };
    }

    const nowStr = formatDateTime_(new Date());
    data[rowIdx][headers.indexOf('category')] = valid.data.category;
    data[rowIdx][headers.indexOf('title')] = valid.data.title;
    data[rowIdx][headers.indexOf('details')] = valid.data.details;
    data[rowIdx][headers.indexOf('startDate')] = valid.data.startDate;
    data[rowIdx][headers.indexOf('endDate')] = valid.data.endDate;
    data[rowIdx][headers.indexOf('reason')] = valid.data.reason;
    data[rowIdx][headers.indexOf('updatedAt')] = nowStr;
    data[rowIdx][headers.indexOf('customData')] = JSON.stringify(valid.data.customData);

    reqSheet.getRange(rowIdx + 1, 1, 1, headers.length).setValues([data[rowIdx]]);
    writeLog_(ss, auth.user.username, 'SỬA_YÊU_CẦU', requestId, 'Cập nhật nội dung khi Chờ duyệt');
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiWithdrawRequest(token, requestId) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const reqSheet = ss.getSheetByName('Requests');
    const data = reqSheet.getDataRange().getValues();
    const headers = data[0];
    const rowIdx = data.findIndex((r, i) => i > 0 && String(r[0]) === String(requestId));

    if (rowIdx === -1) return { ok: false, error: 'Không tìm thấy yêu cầu.' };
    if (String(data[rowIdx][headers.indexOf('userId')]) !== String(auth.user.userId)) {
      return { ok: false, error: 'Bạn không có quyền rút yêu cầu của người khác.' };
    }
    if (String(data[rowIdx][headers.indexOf('status')]) !== 'Chờ duyệt') {
      return { ok: false, error: 'Chỉ có thể rút yêu cầu đang Chờ duyệt.' };
    }

    const nowStr = formatDateTime_(new Date());
    data[rowIdx][headers.indexOf('status')] = 'Đã rút';
    data[rowIdx][headers.indexOf('updatedAt')] = nowStr;

    reqSheet.getRange(rowIdx + 1, 1, 1, headers.length).setValues([data[rowIdx]]);
    writeLog_(ss, auth.user.username, 'RÚT_YÊU_CẦU', requestId, 'Người gửi chủ động rút yêu cầu');
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminProcessRequest(token, requestId, payload) {
  const auth = requireAdmin_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const allowedStatus = ['Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Đã rút'];
  const status = String(payload.status || '').trim();
  const adminNote = String(payload.adminNote || '').trim();

  if (!allowedStatus.includes(status)) {
    return { ok: false, error: 'Trạng thái xử lý không hợp lệ.' };
  }
  if (status === 'Từ chối' && !adminNote) {
    return { ok: false, error: 'Vui lòng nhập lý do/ghi chú khi từ chối yêu cầu.' };
  }

  const cfg = getFormConfig_();
  const valid = validateRequestPayload_(payload, cfg);
  if (!valid.ok) return { ok: false, error: valid.error };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const reqSheet = ss.getSheetByName('Requests');
    const data = reqSheet.getDataRange().getValues();
    const headers = data[0];
    const rowIdx = data.findIndex((r, i) => i > 0 && String(r[0]) === String(requestId));
    if (rowIdx === -1) return { ok: false, error: 'Không tìm thấy yêu cầu.' };

    const nowStr = formatDateTime_(new Date());
    data[rowIdx][headers.indexOf('category')] = valid.data.category;
    data[rowIdx][headers.indexOf('title')] = valid.data.title;
    data[rowIdx][headers.indexOf('details')] = valid.data.details;
    data[rowIdx][headers.indexOf('startDate')] = valid.data.startDate;
    data[rowIdx][headers.indexOf('endDate')] = valid.data.endDate;
    data[rowIdx][headers.indexOf('reason')] = valid.data.reason;
    data[rowIdx][headers.indexOf('status')] = status;
    data[rowIdx][headers.indexOf('adminNote')] = adminNote;
    data[rowIdx][headers.indexOf('updatedAt')] = nowStr;
    data[rowIdx][headers.indexOf('customData')] = JSON.stringify(valid.data.customData);

    if (status === 'Đã duyệt' || status === 'Từ chối') {
      data[rowIdx][headers.indexOf('decidedBy')] = auth.user.userId;
      data[rowIdx][headers.indexOf('decidedAt')] = nowStr;
    }

    reqSheet.getRange(rowIdx + 1, 1, 1, headers.length).setValues([data[rowIdx]]);
    writeLog_(ss, auth.user.username, 'XỬ_LÝ_YÊU_CẦU', requestId, 'Trạng thái: ' + status + (adminNote ? ' | Ghi chú: ' + adminNote : ''));
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminCreateUser(token, payload) {
  const auth = requireAdmin_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const fullName = String(payload.fullName || '').trim();
  const email = String(payload.email || '').trim();
  const username = String(payload.username || '').trim();
  const department = String(payload.department || '').trim();
  const sendEmail = payload.sendEmail === true;

  if (!fullName || !email || !username || !department) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ Họ tên, Email, Username và Phòng ban.' };
  }
  if (!/^[a-zA-Z0-9._-]{3,30}$/.test(username)) {
    return { ok: false, error: 'Username chỉ gồm chữ, số, dấu chấm, gạch ngang/dưới (3-30 ký tự).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Định dạng email không hợp lệ.' };
  }

  const tempPassword = generateTempPassword_();
  const salt = Utilities.getUuid();
  const passwordHash = hashString_(tempPassword, salt);
  const newUserId = 'USR_' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMddHHmmss') + '_' + Math.floor(10 + Math.random() * 89);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const userSheet = ss.getSheetByName('Users');
    const existing = getSheetData_(userSheet);
    if (existing.some(u => String(u.username).toLowerCase() === username.toLowerCase())) {
      return { ok: false, error: 'Username "' + username + '" đã tồn tại trong hệ thống.' };
    }

    userSheet.appendRow([
      newUserId, username, fullName, email, department,
      'User', true, passwordHash, salt, true, false
    ]);
    writeLog_(ss, auth.user.username, 'TẠO_TÀI_KHOẢN', newUserId, 'Tạo user ' + username + ' (' + fullName + ')');
  } finally {
    lock.releaseLock();
  }

  let emailStatus = { sent: false, error: '' };
  if (sendEmail) {
    try {
      const appUrl = ScriptApp.getService().getUrl() || '(URL Web App triển khai)';
      const subject = '[Quản lý phê duyệt nội dung] Thông tin tài khoản đăng nhập';
      const body =
        'Xin chào ' + fullName + ',\n\n' +
        'Quản trị viên đã tạo tài khoản cho bạn trên hệ thống Quản lý phê duyệt nội dung.\n\n' +
        '- Đường dẫn truy cập: ' + appUrl + '\n' +
        '- Tên đăng nhập: ' + username + '\n' +
        '- Mật khẩu tạm thời: ' + tempPassword + '\n\n' +
        'Lưu ý: Bạn sẽ được yêu cầu đổi mật khẩu ngay trong lần đăng nhập đầu tiên.\n\n' +
        'Trân trọng.';
      MailApp.sendEmail(email, subject, body);
      emailStatus.sent = true;
    } catch (e) {
      emailStatus.error = 'Đã tạo tài khoản nhưng gửi email thất bại: ' + e.message;
    }
  }

  return {
    ok: true,
    userId: newUserId,
    username: username,
    tempPassword: tempPassword,
    emailStatus: emailStatus
  };
}

function apiAdminUpdateUser(token, targetUserId, actionType, payload) {
  const auth = requireAdmin_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const userSheet = ss.getSheetByName('Users');
    const data = userSheet.getDataRange().getValues();
    const headers = data[0];
    const rowIdx = data.findIndex((r, i) => i > 0 && String(r[0]) === String(targetUserId));
    if (rowIdx === -1) return { ok: false, error: 'Không tìm thấy người dùng.' };

    const isSample = data[rowIdx][headers.indexOf('isSample')] === true || String(data[rowIdx][headers.indexOf('isSample')]).toLowerCase() === 'true';
    if (isSample) {
      return { ok: false, error: 'Không thao tác tài khoản trên hồ sơ dữ liệu mẫu.' };
    }

    const targetUsername = String(data[rowIdx][headers.indexOf('username')]);

    if (actionType === 'EDIT_INFO') {
      const fullName = String(payload.fullName || '').trim();
      const email = String(payload.email || '').trim();
      const department = String(payload.department || '').trim();
      if (!fullName || !email || !department) {
        return { ok: false, error: 'Họ tên, email và phòng ban không được để trống.' };
      }
      data[rowIdx][headers.indexOf('fullName')] = fullName;
      data[rowIdx][headers.indexOf('email')] = email;
      data[rowIdx][headers.indexOf('department')] = department;
      userSheet.getRange(rowIdx + 1, 1, 1, headers.length).setValues([data[rowIdx]]);
      writeLog_(ss, auth.user.username, 'SỬA_TÀI_KHOẢN', targetUserId, 'Cập nhật hồ sơ ' + targetUsername);
      return { ok: true };
    }

    if (actionType === 'TOGGLE_ACTIVE') {
      if (String(targetUserId) === String(auth.user.userId)) {
        return { ok: false, error: 'Không thể tự khóa tài khoản Admin đang đăng nhập.' };
      }
      const currentActive = data[rowIdx][headers.indexOf('active')] === true || String(data[rowIdx][headers.indexOf('active')]).toLowerCase() === 'true';
      const nextActive = !currentActive;
      data[rowIdx][headers.indexOf('active')] = nextActive;
      userSheet.getRange(rowIdx + 1, 1, 1, headers.length).setValues([data[rowIdx]]);

      if (!nextActive) {
        revokeSessionsByFilter_(ss, row => String(row[1]) === String(targetUserId));
      }
      writeLog_(ss, auth.user.username, nextActive ? 'MỞ_KHÓA_TK' : 'KHÓA_TK', targetUserId, (nextActive ? 'Mở khóa ' : 'Khóa ') + targetUsername);
      return { ok: true, active: nextActive };
    }

    if (actionType === 'RESET_PASSWORD') {
      const tempPassword = generateTempPassword_();
      const salt = Utilities.getUuid();
      const hash = hashString_(tempPassword, salt);
      data[rowIdx][headers.indexOf('passwordHash')] = hash;
      data[rowIdx][headers.indexOf('salt')] = salt;
      data[rowIdx][headers.indexOf('mustChangePassword')] = true;
      userSheet.getRange(rowIdx + 1, 1, 1, headers.length).setValues([data[rowIdx]]);

      revokeSessionsByFilter_(ss, row => String(row[1]) === String(targetUserId));
      writeLog_(ss, auth.user.username, 'RESET_MẬT_KHẨU', targetUserId, 'Cấp lại mật khẩu tạm cho ' + targetUsername);

      let emailMsg = '';
      if (payload && payload.sendEmail === true) {
        try {
          const email = String(data[rowIdx][headers.indexOf('email')]);
          const fullName = String(data[rowIdx][headers.indexOf('fullName')]);
          const appUrl = ScriptApp.getService().getUrl() || '';
          MailApp.sendEmail(
            email,
            '[Quản lý phê duyệt nội dung] Cấp lại mật khẩu đăng nhập',
            'Xin chào ' + fullName + ',\n\nMật khẩu tài khoản (' + targetUsername + ') của bạn đã được đặt lại.\n- Mật khẩu tạm thời mới: ' + tempPassword + '\n- Đường dẫn: ' + appUrl + '\n\nVui lòng đăng nhập và đổi mật khẩu mới.'
          );
          emailMsg = 'Đã gửi email mật khẩu mới.';
        } catch (e) {
          emailMsg = 'Reset thành công nhưng lỗi gửi mail: ' + e.message;
        }
      }
      return { ok: true, tempPassword: tempPassword, username: targetUsername, emailMsg: emailMsg };
    }

    return { ok: false, error: 'Thao tác không hợp lệ.' };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminSaveFormConfig(token, newConfig) {
  const auth = requireAdmin_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  if (!newConfig || !newConfig.fields) {
    return { ok: false, error: 'Dữ liệu cấu hình không hợp lệ.' };
  }

  const baseKeys = ['category', 'title', 'details', 'startDate', 'endDate', 'reason'];
  const sanitized = { fields: {}, customFields: [] };

  baseKeys.forEach(k => {
    const src = newConfig.fields[k] || DEFAULT_FORM_CONFIG.fields[k];
    sanitized.fields[k] = {
      label: String(src.label || DEFAULT_FORM_CONFIG.fields[k].label).trim() || DEFAULT_FORM_CONFIG.fields[k].label,
      required: src.required === true,
      visible: src.visible !== false
    };
    if (k === 'category') {
      const opts = Array.isArray(src.options)
        ? src.options.map(o => String(o).trim()).filter(Boolean)
        : DEFAULT_FORM_CONFIG.fields.category.options;
      sanitized.fields[k].options = opts.length > 0 ? opts : ['Thông báo', 'Bài viết', 'Tài liệu'];
    }
  });

  const allowedTypes = ['text', 'number', 'date', 'select'];
  const rawCustom = Array.isArray(newConfig.customFields) ? newConfig.customFields.slice(0, 4) : [];

  rawCustom.forEach((cf, idx) => {
    const id = String(cf.id || ('cf_' + (idx + 1))).replace(/[^a-zA-Z0-9_]/g, '');
    const label = String(cf.label || '').trim();
    if (!label) return;
    const type = allowedTypes.includes(cf.type) ? cf.type : 'text';
    const item = {
      id: id || ('cf_' + (idx + 1)),
      label: label,
      type: type,
      required: cf.required === true,
      visible: cf.visible !== false,
      options: []
    };
    if (type === 'select') {
      item.options = Array.isArray(cf.options)
        ? cf.options.map(o => String(o).trim()).filter(Boolean)
        : [];
    }
    sanitized.customFields.push(item);
  });

  PropertiesService.getScriptProperties().setProperty(PROP_FORM_CFG, JSON.stringify(sanitized));

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    writeLog_(ss, auth.user.username, 'CẤU_HÌNH_FORM', '', 'Cập nhật cấu hình trường nhập liệu');
  } finally {
    lock.releaseLock();
  }

  return { ok: true, formConfig: sanitized };
}

/* ==================== HELPER FUNCTIONS ==================== */

function getSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty(PROP_SHEET_ID);
  if (!id) throw new Error('Chưa chạy setup() để khởi tạo Google Sheet.');
  return SpreadsheetApp.openById(id);
}

function getFormConfig_() {
  const raw = PropertiesService.getScriptProperties().getProperty(PROP_FORM_CFG);
  if (!raw) return DEFAULT_FORM_CONFIG;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return DEFAULT_FORM_CONFIG;
  }
}

function getSheetData_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0];
  const list = [];
  for (let i = 1; i < values.length; i++) {
    const rowObj = {};
    for (let c = 0; c < headers.length; c++) {
      rowObj[headers[c]] = values[i][c];
    }
    list.push(rowObj);
  }
  return list;
}

function hashString_(input, salt) {
  const raw = String(salt) + ':' + String(input);
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return bytes.map(b => {
    const v = b < 0 ? b + 256 : b;
    return (v < 16 ? '0' : '') + v.toString(16);
  }).join('');
}

function generateTempPassword_() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#';
  let out = '';
  for (let i = 0; i < 10; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function requireAuth_(token) {
  if (!token) return { ok: false, error: 'Phiên đăng nhập không tồn tại.' };
  const tokenHash = hashString_(String(token), 'SESSION_STATIC_PEPPER');
  const ss = getSpreadsheet_();
  const sessSheet = ss.getSheetByName('Sessions');
  const sessions = getSheetData_(sessSheet);
  const now = Date.now();

  const found = sessions.find(s => String(s.tokenHash) === tokenHash);
  if (!found) {
    return { ok: false, error: 'Phiên đăng nhập không hợp lệ hoặc đã đăng xuất.' };
  }
  if (new Date(found.expiresAt).getTime() <= now) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      revokeSessionsByFilter_(ss, row => row[0] === tokenHash);
    } finally {
      lock.releaseLock();
    }
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn (8 giờ). Vui lòng đăng nhập lại.' };
  }

  const users = getSheetData_(ss.getSheetByName('Users'));
  const user = users.find(u => String(u.userId) === String(found.userId));
  if (!user) return { ok: false, error: 'Tài khoản không tồn tại.' };
  if (user.isSample === true || String(user.isSample).toLowerCase() === 'true') {
    return { ok: false, error: 'Tài khoản mẫu không hợp lệ.' };
  }
  if (!(user.active === true || String(user.active).toLowerCase() === 'true')) {
    return { ok: false, error: 'Tài khoản đã bị khóa.' };
  }

  user.mustChangePassword = user.mustChangePassword === true || String(user.mustChangePassword).toLowerCase() === 'true';
  return { ok: true, user: user };
}

function requireAdmin_(token) {
  const auth = requireAuth_(token);
  if (!auth.ok) return auth;
  if (auth.user.role !== 'Admin') {
    return { ok: false, error: 'Bạn không có quyền quản trị (Admin) để thực hiện thao tác này.' };
  }
  return auth;
}

function sanitizeUser_(u) {
  return {
    userId: String(u.userId),
    username: String(u.username),
    fullName: String(u.fullName),
    email: String(u.email),
    department: String(u.department),
    role: String(u.role),
    active: u.active === true || String(u.active).toLowerCase() === 'true',
    mustChangePassword: u.mustChangePassword === true || String(u.mustChangePassword).toLowerCase() === 'true',
    isSample: u.isSample === true || String(u.isSample).toLowerCase() === 'true'
  };
}

function revokeSessionsByFilter_(ss, predicateFn) {
  const sessSheet = ss.getSheetByName('Sessions');
  const data = sessSheet.getDataRange().getValues();
  if (data.length <= 1) return;
  const kept = [data[0]];
  for (let i = 1; i < data.length; i++) {
    if (!predicateFn(data[i])) kept.push(data[i]);
  }
  sessSheet.clearContents();
  sessSheet.getRange(1, 1, kept.length, data[0].length).setValues(kept);
}

function writeLog_(ss, actor, action, requestId, note) {
  const logSheet = ss.getSheetByName('Logs');
  logSheet.appendRow([actor, action, requestId, note, formatDateTime_(new Date())]);
}

function validateRequestPayload_(payload, cfg) {
  payload = payload || {};
  const f = cfg.fields;
  const data = {
    category: String(payload.category || '').trim(),
    title: String(payload.title || '').trim(),
    details: String(payload.details || '').trim(),
    startDate: String(payload.startDate || '').trim(),
    endDate: String(payload.endDate || '').trim(),
    reason: String(payload.reason || '').trim(),
    customData: {}
  };

  if (f.category.visible && f.category.required && !data.category) {
    return { ok: false, error: 'Vui lòng chọn ' + f.category.label + '.' };
  }
  if (f.title.visible && f.title.required && !data.title) {
    return { ok: false, error: 'Vui lòng nhập ' + f.title.label + '.' };
  }
  if (f.details.visible && f.details.required && !data.details) {
    return { ok: false, error: 'Vui lòng nhập ' + f.details.label + '.' };
  }
  if (f.startDate.visible && f.startDate.required && !data.startDate) {
    return { ok: false, error: 'Vui lòng chọn ' + f.startDate.label + '.' };
  }
  if (f.endDate.visible && f.endDate.required && !data.endDate) {
    return { ok: false, error: 'Vui lòng chọn ' + f.endDate.label + '.' };
  }
  if (data.startDate && data.endDate && data.endDate < data.startDate) {
    return { ok: false, error: 'Ngày kết thúc không được nhỏ hơn ngày bắt đầu.' };
  }
  if (f.reason.visible && f.reason.required && !data.reason) {
    return { ok: false, error: 'Vui lòng nhập ' + f.reason.label + '.' };
  }

  const incomingCustom = payload.customData && typeof payload.customData === 'object' ? payload.customData : {};
  (cfg.customFields || []).forEach(cf => {
    const val = incomingCustom[cf.id] !== undefined ? String(incomingCustom[cf.id]).trim() : '';
    data.customData[cf.id] = val;
  });

  for (let i = 0; i < (cfg.customFields || []).length; i++) {
    const cf = cfg.customFields[i];
    if (cf.visible && cf.required && !data.customData[cf.id]) {
      return { ok: false, error: 'Vui lòng nhập trường bắt buộc: ' + cf.label + '.' };
    }
  }

  return { ok: true, data: data };
}

function formatDate_(d) {
  return Utilities.formatDate(d, 'GMT+7', 'yyyy-MM-dd');
}

function formatDateTime_(d) {
  return Utilities.formatDate(d, 'GMT+7', 'yyyy-MM-dd HH:mm:ss');
}

function normalizeDateCell_(val) {
  if (!val) return '';
  if (val instanceof Date) return formatDate_(val);
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) return formatDate_(parsed);
  return str.slice(0, 10);
}

function normalizeDateTimeCell_(val) {
  if (!val) return '';
  if (val instanceof Date) return formatDateTime_(val);
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str;
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) return formatDateTime_(parsed);
  return str;
}