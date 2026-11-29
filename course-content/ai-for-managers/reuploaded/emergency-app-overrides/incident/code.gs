/**
 * QUẢN LÝ BÁO CÁO SỰ CỐ - GOOGLE APPS SCRIPT BACKEND
 * Kiến trúc: Single-file GS + Single-file HTML, lưu trữ Google Sheets & ScriptProperties.
 */

const APP_TITLE = "Quản lý báo cáo sự cố";
const PROP_SHEET_ID = "INCIDENT_APP_SHEET_ID";
const PROP_FORM_CONFIG = "INCIDENT_APP_FORM_CONFIG";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 giờ

const SHEET_NAMES = {
  USERS: "Users",
  REQUESTS: "Requests",
  SESSIONS: "Sessions",
  LOGS: "Logs"
};

const HEADERS = {
  Users: ["userId", "username", "fullName", "email", "department", "role", "active", "passwordHash", "salt", "mustChangePassword", "isSample"],
  Requests: ["requestId", "userId", "category", "title", "details", "startDate", "endDate", "reason", "status", "adminNote", "decidedBy", "decidedAt", "createdAt", "updatedAt", "isSample", "seedBatchId", "customData"],
  Sessions: ["tokenHash", "userId", "expiresAt"],
  Logs: ["actor", "action", "requestId", "note", "timestamp"]
};

const DEFAULT_FORM_CONFIG = {
  fields: {
    category: { label: "Loại sự cố", required: true, visible: true, options: ["Kỹ thuật", "Vận hành", "An toàn"] },
    title: { label: "Sự cố cần báo cáo", required: true, visible: true },
    details: { label: "Diễn biến và ảnh hưởng", required: true, visible: true },
    startDate: { label: "Ngày bắt đầu", required: true, visible: true },
    endDate: { label: "Ngày kết thúc", required: true, visible: true },
    reason: { label: "Lý do / Nguyên nhân sơ bộ", required: true, visible: true }
  },
  customFields: [] // Tối đa 4 trường: { id, label, type: 'text'|'number'|'date'|'select', required, visible, options: [] }
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle(APP_TITLE)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Hàm khởi tạo hệ thống: tạo Google Sheet, các bảng, tài khoản admin, 5 hồ sơ mẫu và 50 yêu cầu mẫu.
 * An toàn khi chạy lại nhiều lần (idempotent).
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
      } catch (e) {
        ss = null;
      }
    }

    if (!ss) {
      ss = SpreadsheetApp.create(APP_TITLE + " - Database");
      ssId = ss.getId();
      props.setProperty(PROP_SHEET_ID, ssId);
    }

    // Khởi tạo 4 sheets và header nếu chưa có
    Object.keys(SHEET_NAMES).forEach(key => {
      const name = SHEET_NAMES[key];
      let sheet = ss.getSheetByName(name);
      if (!sheet) {
        sheet = ss.insertSheet(name);
      }
      if (sheet.getLastRow() === 0) {
        sheet.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]);
        sheet.getRange(1, 1, 1, HEADERS[name].length).setFontWeight("bold");
        sheet.setFrozenRows(1);
      }
    });

    // Giữ định dạng văn bản cho cột ngày bắt đầu / kết thúc
    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
    reqSheet.getRange("F2:G").setNumberFormat("@");

    // Xóa sheet mặc định "Sheet1" hoặc "Trang tính1" nếu còn trống và thừa
    const allSheets = ss.getSheets();
    if (allSheets.length > 4) {
      allSheets.forEach(s => {
        if (!Object.values(SHEET_NAMES).includes(s.getName()) && s.getLastRow() === 0) {
          ss.deleteSheet(s);
        }
      });
    }

    // Khởi tạo Form Config nếu chưa có
    if (!props.getProperty(PROP_FORM_CONFIG)) {
      props.setProperty(PROP_FORM_CONFIG, JSON.stringify(DEFAULT_FORM_CONFIG));
    }

    // Khởi tạo tài khoản Admin mặc định & 5 hồ sơ mẫu
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const existingUsers = getSheetObjects_(userSheet);
    const existingUserIds = new Set(existingUsers.map(u => String(u.userId)));
    const existingUsernames = new Set(existingUsers.map(u => String(u.username).toLowerCase()));

    const newUsers = [];
    if (!existingUsernames.has("admin")) {
      const salt = Utilities.getUuid();
      const hash = hashString_("123456" + salt);
      newUsers.push([
        "USR-ADMIN-001", "admin", "Quản trị viên Hệ thống", "admin@example.local",
        "Quản trị hệ thống", "Admin", true, hash, salt, true, false
      ]);
    }

    const sampleProfiles = [
      { id: "USR-SAMPLE-01", username: "sample_kt", fullName: "Nguyễn Văn Minh", email: "minh.nv@example.local", dept: "Kỹ thuật hạ tầng" },
      { id: "USR-SAMPLE-02", username: "sample_vh", fullName: "Trần Thị Lan", email: "lan.tt@example.local", dept: "Vận hành sản xuất" },
      { id: "USR-SAMPLE-03", username: "sample_at", fullName: "Lê Hoàng Nam", email: "nam.lh@example.local", dept: "An toàn lao động" },
      { id: "USR-SAMPLE-04", username: "sample_it", fullName: "Phạm Thu Hà", email: "ha.pt@example.local", dept: "Công nghệ thông tin" },
      { id: "USR-SAMPLE-05", username: "sample_kv", fullName: "Đặng Quốc Bảo", email: "bao.dq@example.local", dept: "Kho vận & Logistics" }
    ];

    sampleProfiles.forEach(p => {
      if (!existingUserIds.has(p.id)) {
        newUsers.push([
          p.id, p.username, p.fullName, p.email,
          p.dept, "User", false, "", "", false, true
        ]);
      }
    });

    if (newUsers.length > 0) {
      userSheet.getRange(userSheet.getLastRow() + 1, 1, newUsers.length, HEADERS.Users.length).setValues(newUsers);
    }

    // Khởi tạo 50 yêu cầu mẫu cố định ID chống trùng
    const existingReqs = getSheetObjects_(reqSheet);
    const existingReqIds = new Set(existingReqs.map(r => String(r.requestId)));

    const sampleRows = buildSampleRequests_(sampleProfiles);
    const rowsToInsert = sampleRows.filter(row => !existingReqIds.has(row[0]));

    if (rowsToInsert.length > 0) {
      reqSheet.getRange(reqSheet.getLastRow() + 1, 1, rowsToInsert.length, HEADERS.Requests.length).setValues(rowsToInsert);
    }

    const url = ss.getUrl();
    Logger.log("Google Sheet: " + url);
    return { ok: true, spreadsheetUrl: url, insertedUsers: newUsers.length, insertedRequests: rowsToInsert.length };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Dựng 50 yêu cầu mẫu trong RAM: 20 Chờ duyệt, 18 Đã duyệt, 8 Từ chối, 4 Đã rút.
 * Phân bổ rải đều 90 ngày, 3 loại sự cố và 5 phòng ban.
 */
function buildSampleRequests_(profiles) {
  const scenarios = [
    { cat: "Kỹ thuật", title: "Máy in tầng 2 kẹt giấy và báo lỗi drum", details: "Máy in HP LaserJet khu vực hành chính liên tục kẹt giấy, đèn báo lỗi đỏ nhấp nháy làm gián đoạn in ấn chứng từ xuất kho.", reason: "Cụm trống từ hết tuổi thọ và cảm biến kéo giấy bám bụi." },
    { cat: "Kỹ thuật", title: "Mất kết nối mạng LAN khu vực phòng Kế toán", details: "Toàn bộ 8 máy trạm phòng Kế toán mất kết nối nội bộ và Internet từ 08:30 sáng, không thể truy cập phần mềm ERP.", reason: "Switch chia mạng nhánh tầng 3 bị treo nguồn." },
    { cat: "Vận hành", title: "Băng tải số 2 dừng đột ngột giữa ca sáng", details: "Dây chuyền đóng gói số 2 ngừng hoạt động 45 phút, gây ùn ứ bán thành phẩm tại khâu kiểm tra chất lượng.", reason: "Rơ-le nhiệt bảo vệ động cơ ngắt do quá tải." },
    { cat: "An toàn", title: "Rò rỉ nước làm mát gần tủ điện tổng khu B", details: "Phát hiện vũng nước đọng cách tủ điện phân phối 1.5m, tiềm ẩn nguy cơ chập điện và trơn trượt cho nhân viên qua lại.", reason: "Khớp nối ống dẫn nước điều hòa trung tâm bị lỏng." },
    { cat: "Kỹ thuật", title: "Điều hòa phòng máy chủ tăng nhiệt độ bất thường", details: "Nhiệt độ phòng server tăng lên 29°C, hệ thống cảnh báo nhiệt phát tín hiệu liên tục.", reason: "Dàn nóng số 1 bám bẩn và thiếu gas làm lạnh." },
    { cat: "Vận hành", title: "Xe nâng điện số 04 sụt pin nhanh bất thường", details: "Xe chỉ vận hành được 1.5 giờ thay vì 6 giờ như tiêu chuẩn, ảnh hưởng tiến độ bốc xếp hàng hóa tại cửa xuất.", reason: "Ắc quy axit-chì có dấu hiệu chai cell sau 3 năm sử dụng." },
    { cat: "An toàn", title: "Đèn chiếu sáng thoát hiểm cầu thang bộ không sáng", details: "Hai đèn sự cố tại chiếu nghỉ tầng 2 và tầng 3 không tự bật khi kiểm tra ngắt điện định kỳ.", reason: "Pin lưu điện dự phòng bên trong đèn đã hỏng." },
    { cat: "Vận hành", title: "Lỗi đồng bộ máy quét mã vạch khu vực nhận hàng", details: "Máy quét cầm tay không truyền dữ liệu phiếu nhập về hệ thống quản lý kho, nhân viên phải nhập tay mã lô.", reason: "Đầu thu sóng Bluetooth trên trạm tiếp nhận bị lỏng cổng USB." },
    { cat: "An toàn", title: "Nắp hố ga kỹ thuật sân nội bộ bị kênh", details: "Nắp gang hố thoát nước gần lối xe tải ra vào bị lệch khớp, tạo tiếng ồn lớn và nguy cơ sập bánh xe.", reason: "Gioăng cao su đệm bị mòn và khung đỡ biến dạng nhẹ." },
    { cat: "Kỹ thuật", title: "Máy chấm công vân tay cổng chính phản hồi chậm", details: "Thiết bị mất 5-8 giây mới nhận diện được vân tay vào giờ cao điểm đầu ca sáng gây ùn tắc tại cổng.", reason: "Bộ nhớ đệm log chấm công đầy và mắt đọc trầy xước." }
  ];

  // Đúng tỷ lệ: 20 Chờ duyệt, 18 Đã duyệt, 8 Từ chối, 4 Đã rút
  const statuses = [];
  for (let i = 0; i < 20; i++) statuses.push("Chờ duyệt");
  for (let i = 0; i < 18; i++) statuses.push("Đã duyệt");
  for (let i = 0; i < 8; i++) statuses.push("Từ chối");
  for (let i = 0; i < 4; i++) statuses.push("Đã rút");

  const baseDate = new Date("2026-11-28T09:00:00+07:00");
  const rows = [];
  const batchId = "BATCH-INCIDENT-2026";

  for (let i = 0; i < 50; i++) {
    const reqId = "REQ-SAMPLE-" + String(i + 1).padStart(3, "0");
    const profile = profiles[i % profiles.length];
    const sc = scenarios[i % scenarios.length];
    const status = statuses[i];

    // Rải đều 90 ngày ngược về trước (cố định theo chỉ số i)
    const daysAgo = Math.floor((i * 89) / 49);
    const createdObj = new Date(baseDate.getTime() - daysAgo * 24 * 60 * 60 * 1000 - (i % 7) * 3600 * 1000);
    const startStr = formatDateYMD_(createdObj);
    const endObj = new Date(createdObj.getTime() + ((i % 3) + 1) * 24 * 60 * 60 * 1000);
    const endStr = formatDateYMD_(endObj);
    const createdIso = createdObj.toISOString();

    let adminNote = "";
    let decidedBy = "";
    let decidedAt = "";
    let updatedIso = createdIso;

    if (status === "Đã duyệt") {
      adminNote = "Đã xác nhận sự cố. Bộ phận chuyên trách đã tiếp nhận và bố trí vật tư khắc phục.";
      decidedBy = "admin";
      const decObj = new Date(createdObj.getTime() + 4 * 3600 * 1000);
      decidedAt = decObj.toISOString();
      updatedIso = decidedAt;
    } else if (status === "Từ chối") {
      adminNote = "Báo cáo trùng lặp với phiếu xử lý trước đó hoặc thiếu thông tin mã thiết bị cụ thể.";
      decidedBy = "admin";
      const decObj = new Date(createdObj.getTime() + 5 * 3600 * 1000);
      decidedAt = decObj.toISOString();
      updatedIso = decidedAt;
    } else if (status === "Đã rút") {
      adminNote = "Người báo cáo chủ động rút yêu cầu sau khi tự kiểm tra lại nguồn thiết bị.";
      const updObj = new Date(createdObj.getTime() + 2 * 3600 * 1000);
      updatedIso = updObj.toISOString();
    }

    rows.push([
      reqId,
      profile.id,
      sc.cat,
      sc.title + " (#" + (i + 1) + ")",
      sc.details,
      startStr,
      endStr,
      sc.reason,
      status,
      adminNote,
      decidedBy,
      decidedAt,
      createdIso,
      updatedIso,
      true,
      batchId,
      "{}"
    ]);
  }
  return rows;
}

/* ==================== HELPER & BẢO MẬT ==================== */

function getSpreadsheet_() {
  const ssId = PropertiesService.getScriptProperties().getProperty(PROP_SHEET_ID);
  if (!ssId) throw new Error("Hệ thống chưa được khởi tạo. Vui lòng chạy hàm setup() trong trình soạn thảo Apps Script.");
  return SpreadsheetApp.openById(ssId);
}

function hashString_(str) {
  const rawHash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8);
  return rawHash.map(b => {
    const v = (b < 0) ? b + 256 : b;
    return ("0" + v.toString(16)).slice(-2);
  }).join("");
}

function formatDateYMD_(dateObj) {
  return Utilities.formatDate(dateObj, "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
}

function normalizeDateStr_(val) {
  if (!val) return "";
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
  }
  return s;
}

function getSheetObjects_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  const data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = data[0];
  const list = [];
  for (let r = 1; r < data.length; r++) {
    const obj = { _rowIndex: r + 1 };
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = data[r][c];
    }
    list.push(obj);
  }
  return list;
}

function appendLog_(ss, actor, action, requestId, note) {
  const logSheet = ss.getSheetByName(SHEET_NAMES.LOGS);
  logSheet.appendRow([actor, action, requestId || "-", note || "", new Date().toISOString()]);
}

function verifySession_(token, requireAdmin) {
  if (!token) throw new Error("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.");
  const ss = getSpreadsheet_();
  const sessionSheet = ss.getSheetByName(SHEET_NAMES.SESSIONS);
  const sessions = getSheetObjects_(sessionSheet);
  const tokenHash = hashString_(token);
  const now = Date.now();

  const matched = sessions.find(s => String(s.tokenHash) === tokenHash);
  if (!matched) throw new Error("Phiên đăng nhập đã hết hạn hoặc bị thu hồi.");

  const expiresAt = Number(matched.expiresAt);
  if (isNaN(expiresAt) || expiresAt < now) {
    sessionSheet.deleteRow(matched._rowIndex);
    throw new Error("Phiên đăng nhập đã hết hạn (8 giờ). Vui lòng đăng nhập lại.");
  }

  const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
  const users = getSheetObjects_(userSheet);
  const user = users.find(u => String(u.userId) === String(matched.userId));

  if (!user || user.active !== true || user.isSample === true) {
    sessionSheet.deleteRow(matched._rowIndex);
    throw new Error("Tài khoản đã bị khóa hoặc không hợp lệ.");
  }

  if (requireAdmin && user.role !== "Admin") {
    throw new Error("Bạn không có quyền quản trị để thực hiện thao tác này.");
  }

  return { ss, user, sessionRowIndex: matched._rowIndex };
}

function revokeUserSessions_(ss, userId) {
  const sessionSheet = ss.getSheetByName(SHEET_NAMES.SESSIONS);
  const sessions = getSheetObjects_(sessionSheet);
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (String(sessions[i].userId) === String(userId)) {
      sessionSheet.deleteRow(sessions[i]._rowIndex);
    }
  }
}

function sanitizeUser_(u) {
  return {
    userId: String(u.userId),
    username: String(u.username),
    fullName: String(u.fullName),
    email: String(u.email),
    department: String(u.department),
    role: String(u.role),
    active: u.active === true,
    mustChangePassword: u.mustChangePassword === true,
    isSample: u.isSample === true
  };
}

function getFormConfigInternal_() {
  const raw = PropertiesService.getScriptProperties().getProperty(PROP_FORM_CONFIG);
  if (!raw) return JSON.parse(JSON.stringify(DEFAULT_FORM_CONFIG));
  try {
    return JSON.parse(raw);
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_FORM_CONFIG));
  }
}

/* ==================== PUBLIC API (CLIENT CALLABLE) ==================== */

function login(username, password) {
  const uname = String(username || "").trim().toLowerCase();
  const pwd = String(password || "");
  if (!uname || !pwd) return { ok: false, error: "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const users = getSheetObjects_(userSheet);
    const user = users.find(u => String(u.username).toLowerCase() === uname);

    if (!user || user.isSample === true) {
      return { ok: false, error: "Tên đăng nhập hoặc mật khẩu không đúng." };
    }
    if (user.active !== true) {
      return { ok: false, error: "Tài khoản này đã bị vô hiệu hóa. Liên hệ quản trị viên." };
    }

    const computedHash = hashString_(pwd + String(user.salt));
    if (computedHash !== String(user.passwordHash)) {
      return { ok: false, error: "Tên đăng nhập hoặc mật khẩu không đúng." };
    }

    const rawToken = Utilities.getUuid();
    const tokenHash = hashString_(rawToken);
    const expiresAt = Date.now() + SESSION_TTL_MS;

    const sessionSheet = ss.getSheetByName(SHEET_NAMES.SESSIONS);
    sessionSheet.appendRow([tokenHash, user.userId, expiresAt]);
    appendLog_(ss, user.username, "LOGIN", "-", "Đăng nhập thành công");

    return {
      ok: true,
      token: rawToken,
      user: sanitizeUser_(user),
      formConfig: getFormConfigInternal_()
    };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function checkSession(token) {
  try {
    const { user } = verifySession_(token, false);
    return {
      ok: true,
      user: sanitizeUser_(user),
      formConfig: getFormConfigInternal_()
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function logout(token) {
  if (!token) return { ok: true };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = getSpreadsheet_();
    const sessionSheet = ss.getSheetByName(SHEET_NAMES.SESSIONS);
    const sessions = getSheetObjects_(sessionSheet);
    const tokenHash = hashString_(token);
    const matched = sessions.find(s => String(s.tokenHash) === tokenHash);
    if (matched) {
      sessionSheet.deleteRow(matched._rowIndex);
    }
    return { ok: true };
  } catch (e) {
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function changePassword(token, oldPassword, newPassword) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const { ss, user } = verifySession_(token, false);
    const oldPwd = String(oldPassword || "");
    const newPwd = String(newPassword || "");

    if (newPwd.length < 6) {
      return { ok: false, error: "Mật khẩu mới phải có ít nhất 6 ký tự." };
    }
    if (oldPwd === newPwd) {
      return { ok: false, error: "Mật khẩu mới phải khác mật khẩu hiện tại." };
    }

    const oldHash = hashString_(oldPwd + String(user.salt));
    if (oldHash !== String(user.passwordHash)) {
      return { ok: false, error: "Mật khẩu hiện tại không chính xác." };
    }

    const newSalt = Utilities.getUuid();
    const newHash = hashString_(newPwd + newSalt);
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);

    // Cột: passwordHash (8), salt (9), mustChangePassword (10)
    userSheet.getRange(user._rowIndex, 8, 1, 3).setValues([[newHash, newSalt, false]]);
    appendLog_(ss, user.username, "CHANGE_PASSWORD", "-", "Người dùng tự đổi mật khẩu");

    const updatedUser = sanitizeUser_(user);
    updatedUser.mustChangePassword = false;
    return { ok: true, user: updatedUser };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function getAppData(token) {
  try {
    const { ss, user } = verifySession_(token, false);
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
    const logSheet = ss.getSheetByName(SHEET_NAMES.LOGS);

    const allUsers = getSheetObjects_(userSheet);
    const userMap = {};
    allUsers.forEach(u => {
      userMap[String(u.userId)] = {
        fullName: String(u.fullName),
        department: String(u.department),
        username: String(u.username)
      };
    });

    const allRequests = getSheetObjects_(reqSheet);
    const filteredReqs = user.role === "Admin"
      ? allRequests
      : allRequests.filter(r => String(r.userId) === String(user.userId));

    const requests = filteredReqs.map(r => {
      const owner = userMap[String(r.userId)] || { fullName: "Không rõ", department: "Khác", username: "" };
      let customData = {};
      try {
        customData = r.customData ? JSON.parse(String(r.customData)) : {};
      } catch (e) {
        customData = {};
      }
      return {
        requestId: String(r.requestId),
        userId: String(r.userId),
        fullName: owner.fullName,
        department: owner.department,
        username: owner.username,
        category: String(r.category),
        title: String(r.title),
        details: String(r.details),
        startDate: normalizeDateStr_(r.startDate),
        endDate: normalizeDateStr_(r.endDate),
        reason: String(r.reason),
        status: String(r.status),
        adminNote: String(r.adminNote || ""),
        decidedBy: String(r.decidedBy || ""),
        decidedAt: String(r.decidedAt || ""),
        createdAt: String(r.createdAt || ""),
        updatedAt: String(r.updatedAt || ""),
        isSample: r.isSample === true,
        seedBatchId: String(r.seedBatchId || ""),
        customData: customData
      };
    }).reverse(); // Mới nhất lên đầu

    const result = {
      ok: true,
      user: sanitizeUser_(user),
      formConfig: getFormConfigInternal_(),
      requests: requests
    };

    if (user.role === "Admin") {
      result.users = allUsers.map(sanitizeUser_);
      const logs = getSheetObjects_(logSheet).slice(-100).reverse().map(l => ({
        actor: String(l.actor),
        action: String(l.action),
        requestId: String(l.requestId),
        note: String(l.note),
        timestamp: String(l.timestamp)
      }));
      result.logs = logs;
    }

    return result;
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function submitRequest(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const { ss, user } = verifySession_(token, false);
    const config = getFormConfigInternal_();
    validateRequestPayload_(payload, config);

    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
    const nowIso = new Date().toISOString();
    const reqId = "REQ-" + Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "yyMMdd") + "-" + Math.floor(1000 + Math.random() * 9000);

    const row = [
      reqId,
      user.userId,
      String(payload.category || "").trim(),
      String(payload.title || "").trim(),
      String(payload.details || "").trim(),
      String(payload.startDate || "").trim(),
      String(payload.endDate || "").trim(),
      String(payload.reason || "").trim(),
      "Chờ duyệt",
      "",
      "",
      "",
      nowIso,
      nowIso,
      false,
      "",
      JSON.stringify(payload.customData || {})
    ];

    reqSheet.appendRow(row);
    appendLog_(ss, user.username, "CREATE_REQUEST", reqId, "Gửi báo cáo sự cố mới: " + row[3]);
    return { ok: true, requestId: reqId };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function updateUserRequest(token, requestId, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const { ss, user } = verifySession_(token, false);
    const config = getFormConfigInternal_();
    validateRequestPayload_(payload, config);

    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
    const reqs = getSheetObjects_(reqSheet);
    const target = reqs.find(r => String(r.requestId) === String(requestId));

    if (!target) return { ok: false, error: "Không tìm thấy yêu cầu." };
    if (String(target.userId) !== String(user.userId)) return { ok: false, error: "Bạn không có quyền sửa yêu cầu của người khác." };
    if (String(target.status) !== "Chờ duyệt") return { ok: false, error: "Chỉ có thể chỉnh sửa yêu cầu đang ở trạng thái Chờ duyệt." };

    const nowIso = new Date().toISOString();
    // Cập nhật từ cột 3 (category) đến cột 8 (reason)
    reqSheet.getRange(target._rowIndex, 3, 1, 6).setValues([[
      String(payload.category || "").trim(),
      String(payload.title || "").trim(),
      String(payload.details || "").trim(),
      String(payload.startDate || "").trim(),
      String(payload.endDate || "").trim(),
      String(payload.reason || "").trim()
    ]]);
    // Cập nhật updatedAt (cột 14) và customData (cột 17)
    reqSheet.getRange(target._rowIndex, 14).setValue(nowIso);
    reqSheet.getRange(target._rowIndex, 17).setValue(JSON.stringify(payload.customData || {}));

    appendLog_(ss, user.username, "UPDATE_REQUEST", requestId, "Người gửi cập nhật nội dung yêu cầu");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function withdrawRequest(token, requestId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const { ss, user } = verifySession_(token, false);
    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
    const reqs = getSheetObjects_(reqSheet);
    const target = reqs.find(r => String(r.requestId) === String(requestId));

    if (!target) return { ok: false, error: "Không tìm thấy yêu cầu." };
    if (String(target.userId) !== String(user.userId)) return { ok: false, error: "Bạn không có quyền rút yêu cầu này." };
    if (String(target.status) !== "Chờ duyệt") return { ok: false, error: "Chỉ có thể rút yêu cầu khi đang Chờ duyệt." };

    const nowIso = new Date().toISOString();
    reqSheet.getRange(target._rowIndex, 9).setValue("Đã rút");
    reqSheet.getRange(target._rowIndex, 14).setValue(nowIso);

    appendLog_(ss, user.username, "WITHDRAW_REQUEST", requestId, "Người gửi rút yêu cầu");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function adminProcessRequest(token, requestId, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const { ss, user } = verifySession_(token, true);
    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
    const reqs = getSheetObjects_(reqSheet);
    const target = reqs.find(r => String(r.requestId) === String(requestId));

    if (!target) return { ok: false, error: "Không tìm thấy yêu cầu." };

    const validStatuses = ["Chờ duyệt", "Đã duyệt", "Từ chối", "Đã rút"];
    const newStatus = String(payload.status || target.status);
    if (!validStatuses.includes(newStatus)) {
      return { ok: false, error: "Trạng thái không hợp lệ." };
    }

    const adminNote = String(payload.adminNote || "").trim();
    if (newStatus === "Từ chối" && !adminNote) {
      return { ok: false, error: "Bắt buộc nhập lý do vào Ghi chú Admin khi Từ chối yêu cầu." };
    }

    if (payload.startDate && payload.endDate && String(payload.endDate) < String(payload.startDate)) {
      return { ok: false, error: "Ngày kết thúc không được nhỏ hơn ngày bắt đầu." };
    }

    const nowIso = new Date().toISOString();
    const category = payload.category !== undefined ? String(payload.category).trim() : String(target.category);
    const title = payload.title !== undefined ? String(payload.title).trim() : String(target.title);
    const details = payload.details !== undefined ? String(payload.details).trim() : String(target.details);
    const startDate = payload.startDate !== undefined ? String(payload.startDate).trim() : normalizeDateStr_(target.startDate);
    const endDate = payload.endDate !== undefined ? String(payload.endDate).trim() : normalizeDateStr_(target.endDate);
    const reason = payload.reason !== undefined ? String(payload.reason).trim() : String(target.reason);
    const customDataStr = payload.customData !== undefined ? JSON.stringify(payload.customData) : String(target.customData || "{}");

    // Cột 3 -> 14: category, title, details, startDate, endDate, reason, status, adminNote, decidedBy, decidedAt, createdAt, updatedAt
    reqSheet.getRange(target._rowIndex, 3, 1, 12).setValues([[
      category, title, details, startDate, endDate, reason,
      newStatus, adminNote, user.username, nowIso, target.createdAt, nowIso
    ]]);
    reqSheet.getRange(target._rowIndex, 17).setValue(customDataStr);

    appendLog_(ss, user.username, "ADMIN_PROCESS", requestId, "Trạng thái: " + newStatus + (adminNote ? " | Ghi chú: " + adminNote : ""));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function validateRequestPayload_(payload, config) {
  if (!payload) throw new Error("Dữ liệu gửi lên trống.");
  const f = config.fields;

  if (f.category.visible && f.category.required && !String(payload.category || "").trim()) {
    throw new Error("Vui lòng chọn " + f.category.label + ".");
  }
  if (f.title.visible && f.title.required && !String(payload.title || "").trim()) {
    throw new Error("Vui lòng nhập " + f.title.label + ".");
  }
  if (f.details.visible && f.details.required && !String(payload.details || "").trim()) {
    throw new Error("Vui lòng nhập " + f.details.label + ".");
  }
  if (f.startDate.visible && f.startDate.required && !String(payload.startDate || "").trim()) {
    throw new Error("Vui lòng chọn " + f.startDate.label + ".");
  }
  if (f.endDate.visible && f.endDate.required && !String(payload.endDate || "").trim()) {
    throw new Error("Vui lòng chọn " + f.endDate.label + ".");
  }
  if (payload.startDate && payload.endDate && String(payload.endDate) < String(payload.startDate)) {
    throw new Error("Ngày kết thúc không được trước ngày bắt đầu.");
  }
  if (f.reason.visible && f.reason.required && !String(payload.reason || "").trim()) {
    throw new Error("Vui lòng nhập " + f.reason.label + ".");
  }

  const customData = payload.customData || {};
  (config.customFields || []).forEach(cf => {
    if (cf.visible && cf.required) {
      const val = customData[cf.id];
      if (val === undefined || val === null || String(val).trim() === "") {
        throw new Error("Vui lòng nhập trường bắt buộc: " + cf.label);
      }
    }
  });
}

/* ==================== ADMIN: QUẢN LÝ FORM, USER & DỮ LIỆU MẪU ==================== */

function saveFormConfig(token, newConfig) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const { ss, user } = verifySession_(token, true);
    if (!newConfig || !newConfig.fields) {
      return { ok: false, error: "Cấu hình form không hợp lệ." };
    }
    if (Array.isArray(newConfig.customFields) && newConfig.customFields.length > 4) {
      return { ok: false, error: "Chỉ cho phép tối đa 4 trường tùy chỉnh bổ sung." };
    }

    // Chuẩn hóa ID cho các trường bổ sung để không mất dữ liệu cũ
    const sanitizedCustom = (newConfig.customFields || []).map((cf, idx) => ({
      id: cf.id ? String(cf.id).replace(/[^a-zA-Z0-9_]/g, "") : ("cf_" + Date.now() + "_" + idx),
      label: String(cf.label || ("Trường bổ sung " + (idx + 1))).trim(),
      type: ["text", "number", "date", "select"].includes(cf.type) ? cf.type : "text",
      required: Boolean(cf.required),
      visible: cf.visible !== false,
      options: Array.isArray(cf.options) ? cf.options.map(o => String(o).trim()).filter(Boolean) : []
    }));

    const finalConfig = {
      fields: newConfig.fields,
      customFields: sanitizedCustom
    };

    PropertiesService.getScriptProperties().setProperty(PROP_FORM_CONFIG, JSON.stringify(finalConfig));
    appendLog_(ss, user.username, "UPDATE_FORM_CONFIG", "-", "Cập nhật cấu hình biểu mẫu sự cố");
    return { ok: true, formConfig: finalConfig };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function adminCreateUser(token, userData) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let createdUserObj = null;
  let tempPassword = "";

  try {
    const { ss, user } = verifySession_(token, true);
    const fullName = String(userData.fullName || "").trim();
    const email = String(userData.email || "").trim();
    const username = String(userData.username || "").trim().toLowerCase();
    const department = String(userData.department || "").trim();

    if (!fullName || !email || !username || !department) {
      return { ok: false, error: "Vui lòng nhập đầy đủ Họ tên, Email, Username và Phòng ban." };
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
      return { ok: false, error: "Username chỉ gồm chữ thường, số, dấu chấm, gạch dưới/ngang (3-30 ký tự)." };
    }

    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const users = getSheetObjects_(userSheet);
    if (users.some(u => String(u.username).toLowerCase() === username)) {
      return { ok: false, error: "Username '" + username + "' đã tồn tại trên hệ thống." };
    }

    tempPassword = generateTempPassword_();
    const salt = Utilities.getUuid();
    const hash = hashString_(tempPassword + salt);
    const userId = "USR-" + Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "yyMMdd") + "-" + Math.floor(100 + Math.random() * 900);

    userSheet.appendRow([
      userId, username, fullName, email, department,
      "User", true, hash, salt, true, false
    ]);

    appendLog_(ss, user.username, "CREATE_USER", "-", "Tạo tài khoản User: " + username + " (" + department + ")");
    createdUserObj = { userId, username, fullName, email, department, role: "User", active: true, mustChangePassword: true, isSample: false };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }

  // Lưu User hoàn tất -> Gửi email nếu checkbox bật
  let emailSent = false;
  let emailError = "";
  if (userData.sendEmail) {
    try {
      const appUrl = ScriptApp.getService().getUrl() || "(Chưa xuất bản Web App URL)";
      const subject = "[" + APP_TITLE + "] Thông tin tài khoản truy cập hệ thống";
      const body = "Xin chào " + createdUserObj.fullName + ",\n\n"
        + "Tài khoản của bạn trên hệ thống " + APP_TITLE + " đã được tạo:\n"
        + "- Đường dẫn truy cập: " + appUrl + "\n"
        + "- Tên đăng nhập: " + createdUserObj.username + "\n"
        + "- Mật khẩu tạm thời: " + tempPassword + "\n\n"
        + "Lưu ý: Hệ thống sẽ yêu cầu bạn đổi mật khẩu ngay trong lần đăng nhập đầu tiên.\n"
        + "Trân trọng.";
      MailApp.sendEmail(createdUserObj.email, subject, body);
      emailSent = true;
    } catch (mailEx) {
      emailError = "Tài khoản đã được lưu thành công, nhưng gửi email thất bại: " + mailEx.message;
    }
  }

  return {
    ok: true,
    user: createdUserObj,
    tempPassword: tempPassword,
    emailSent: emailSent,
    emailError: emailError
  };
}

function adminUpdateUser(token, targetUserId, updates) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const { ss, user } = verifySession_(token, true);
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const users = getSheetObjects_(userSheet);
    const target = users.find(u => String(u.userId) === String(targetUserId));

    if (!target) return { ok: false, error: "Không tìm thấy tài khoản." };
    if (target.isSample === true) return { ok: false, error: "Không thể chỉnh sửa hồ sơ dữ liệu mẫu." };
    if (String(target.userId) === String(user.userId) && updates.active === false) {
      return { ok: false, error: "Không thể tự khóa tài khoản Admin đang đăng nhập." };
    }

    const fullName = updates.fullName !== undefined ? String(updates.fullName).trim() : String(target.fullName);
    const email = updates.email !== undefined ? String(updates.email).trim() : String(target.email);
    const department = updates.department !== undefined ? String(updates.department).trim() : String(target.department);
    const active = updates.active !== undefined ? Boolean(updates.active) : (target.active === true);

    // Cột 3 -> 7: fullName, email, department, role, active
    userSheet.getRange(target._rowIndex, 3, 1, 5).setValues([[fullName, email, department, target.role, active]]);

    if (!active) {
      revokeUserSessions_(ss, target.userId);
    }

    appendLog_(ss, user.username, "UPDATE_USER", "-", "Cập nhật tài khoản " + target.username + " (active=" + active + ")");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function adminResetPassword(token, targetUserId, sendEmail) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let tempPassword = "";
  let targetInfo = null;

  try {
    const { ss, user } = verifySession_(token, true);
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const users = getSheetObjects_(userSheet);
    const target = users.find(u => String(u.userId) === String(targetUserId));

    if (!target) return { ok: false, error: "Không tìm thấy tài khoản." };
    if (target.isSample === true) return { ok: false, error: "Hồ sơ dữ liệu mẫu không có mật khẩu đăng nhập." };

    tempPassword = generateTempPassword_();
    const salt = Utilities.getUuid();
    const hash = hashString_(tempPassword + salt);

    userSheet.getRange(target._rowIndex, 8, 1, 3).setValues([[hash, salt, true]]);
    revokeUserSessions_(ss, target.userId);
    appendLog_(ss, user.username, "RESET_PASSWORD", "-", "Đặt lại mật khẩu cho " + target.username);

    targetInfo = { fullName: String(target.fullName), username: String(target.username), email: String(target.email) };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }

  let emailSent = false;
  let emailError = "";
  if (sendEmail && targetInfo) {
    try {
      const appUrl = ScriptApp.getService().getUrl() || "(Chưa xuất bản Web App URL)";
      const subject = "[" + APP_TITLE + "] Mật khẩu của bạn đã được đặt lại";
      const body = "Xin chào " + targetInfo.fullName + ",\n\n"
        + "Quản trị viên đã đặt lại mật khẩu cho tài khoản '" + targetInfo.username + "'.\n"
        + "- Đường dẫn truy cập: " + appUrl + "\n"
        + "- Mật khẩu tạm thời mới: " + tempPassword + "\n\n"
        + "Vui lòng đăng nhập và đổi mật khẩu mới ngay lập tức.";
      MailApp.sendEmail(targetInfo.email, subject, body);
      emailSent = true;
    } catch (mailEx) {
      emailError = "Đã cấp mật khẩu mới, nhưng gửi email thất bại: " + mailEx.message;
    }
  }

  return { ok: true, tempPassword, emailSent, emailError };
}

function clearSampleData(token) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const { ss, user } = verifySession_(token, true);
    const count = clearSampleData_(ss);
    appendLog_(ss, user.username, "CLEAR_SAMPLE_DATA", "-", "Xóa " + count + " bản ghi dữ liệu mẫu");
    return { ok: true, deletedRequests: count };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function clearSampleData_(ss) {
  const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
  const lastRow = reqSheet.getLastRow();
  if (lastRow < 2) return 0;

  const data = reqSheet.getRange(1, 1, lastRow, HEADERS.Requests.length).getValues();
  const headers = data[0];
  const isSampleCol = headers.indexOf("isSample");
  const keptRows = [headers];
  let deletedCount = 0;

  for (let r = 1; r < data.length; r++) {
    if (data[r][isSampleCol] === true || String(data[r][isSampleCol]).toUpperCase() === "TRUE") {
      deletedCount++;
    } else {
      keptRows.push(data[r]);
    }
  }

  if (deletedCount > 0) {
    reqSheet.clearContents();
    reqSheet.getRange(1, 1, keptRows.length, headers.length).setValues(keptRows);
    reqSheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }
  return deletedCount;
}

function generateTempPassword_() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let pwd = "";
  for (let i = 0; i < 8; i++) {
    pwd += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pwd;
}