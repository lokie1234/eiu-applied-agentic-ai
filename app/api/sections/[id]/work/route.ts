import { NextResponse } from "next/server";
import { currentUserAccess } from "@/lib/auth/currentUser";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { readSectionTermination } from "@/lib/sectionTermination";
import { consumeRateLimit } from "@/lib/security/rateLimit";
import { notifyRealtime } from "@/lib/realtime/publish";
import { readShowcaseBytes, ShowcaseInputError } from "@/lib/showcaseImage";

type Context = { params: Promise<{ id: string }> };
const MANAGER_SECTION='98694749-2879-46e2-82bd-03fd27f23c5e';
type WorkRow = { id: string | number; created_at: string; details: { sessionId?: string; name?: string; url: string; appUsername: string; appPassword: string } };
async function resolve(request: Request, context: Context) {
  const [{ id }, access] = await Promise.all([context.params, currentUserAccess(request.signal)]);
  const section = access?.sections.find(section => section.id === id);
  const course = access?.courses.find(course => course.id === section?.courseId);
  if (id !== MANAGER_SECTION || !access?.isActive || !section || !course || (!access.isAdmin && (section.hidden || course.hidden))) return null;
  return { access, section, course };
}
export async function GET(request: Request, context: Context) {
  try {
    const scope = await resolve(request, context);
    if (!scope) return NextResponse.json({ message: "Chỉ giảng viên của section được xem bài làm." }, { status: 403 });
    const termination = await readSectionTermination(scope.course.id, scope.section.id, request.signal);
    const items = new Map<string, { id: string; name: string; url: string; appUsername: string; appPassword: string; submittedAt: string }>();
    let after = termination?.id;
    // Keyset pagination keeps the first card ID and slot stable even after more
    // than 1000 revisions. Durable submissions remain intact for reporting.
    while (true) {
      request.signal.throwIfAborted();
      let query = getSupabaseAdmin(request.signal).from("access_audit_logs").select("id, created_at, details").eq("action", "SHOWCASE_SUBMITTED").eq("course_id", scope.course.id)
        .contains("details", { courseId: scope.course.id, sectionId: scope.section.id, submissionStorage: "audit", workSpace: "manager-gas" });
      if (!scope.access.isAdmin && !scope.section.canFacilitate) {
        const sessionId=scope.access.learnerIdentity?.sessionId || scope.access.authUserId;
        if(!sessionId)return NextResponse.json({message:'Learning session required'},{status:403});
        query=query.contains('details',{sessionId});
      }
      if (after !== undefined) query = query.gt("id", after);
      const { data, error } = await query.order("id", { ascending: true }).limit(1000);
      if (error) throw error;
      for (const row of data as WorkRow[]) {
        const key = row.details.sessionId ? `session:${row.details.sessionId}` : `record:${row.id}`;
        items.set(key, { id: items.get(key)?.id || String(row.id), name: row.details.name || "Học viên", url: row.details.url, appUsername: row.details.appUsername, appPassword: row.details.appPassword, submittedAt: row.created_at });
      }
      if (data.length < 1000) break;
      after = data[data.length - 1].id;
    }
    return NextResponse.json({ success: true, canDelete: scope.access.isAdmin, items: [...items.values()] }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Section work GET:", error);
    return NextResponse.json({ message: "Không tải được bài làm. Vui lòng thử lại." }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const origin = request.headers.get("origin");
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
    const scope = await resolve(request, context);
    if (!scope?.access.isAdmin) return NextResponse.json({ message: "Chỉ admin có quyền xóa bài làm." }, { status: 403 });
    const body = JSON.parse((await readShowcaseBytes(request, 512)).toString("utf8"));
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ message: "Yêu cầu xóa không hợp lệ." }, { status: 400 });
    const id = typeof body.id === "string" ? body.id : "";
    const all = body.all === true && body.id === undefined;
    if (!all && (!/^[1-9]\d{0,19}$/.test(id) || body.all !== undefined)) return NextResponse.json({ message: "Ý tưởng không hợp lệ." }, { status: 400 });
    const limit = await consumeRateLimit(`manager-work-delete:${scope.access.authUserId || "admin"}`, { group: "manager-work-delete", limit: 30, networkLimit: 1000 }, request.headers, request.signal);
    if (!limit.allowed) return NextResponse.json({ message: "Vui lòng thử lại sau." }, { status: 429, headers: { "Retry-After": String(limit.retry_after) } });
    const termination = await readSectionTermination(scope.course.id, scope.section.id, request.signal);
    const db = getSupabaseAdmin(request.signal);
    const details = { courseId: scope.course.id, sectionId: scope.section.id, submissionStorage: "audit", workSpace: "manager-gas" };
    let sessionId: string | undefined;
    if (!all) {
      let anchor = db.from("access_audit_logs").select("id,details").eq("id", id).eq("action", "SHOWCASE_SUBMITTED").eq("course_id", scope.course.id).contains("details", details);
      if (termination) anchor = anchor.gt("id", termination.id);
      const { data, error } = await anchor.maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ message: "Ý tưởng không còn trong section này." }, { status: 404 });
      sessionId = typeof data.details.sessionId === "string" && data.details.sessionId ? data.details.sessionId : undefined;
    }
    let latest = db.from("access_audit_logs").select("id").eq("action", "SHOWCASE_SUBMITTED").eq("course_id", scope.course.id).contains("details", details);
    if (termination) latest = latest.gt("id", termination.id);
    if (!all) latest = sessionId ? latest.contains("details", { sessionId }) : latest.eq("id", id);
    const snapshot = await latest.order("id", { ascending: false }).limit(1).maybeSingle();
    if (snapshot.error) throw snapshot.error;
    if (!snapshot.data) return all ? NextResponse.json({ success: true, deletedCount: 0 }) : NextResponse.json({ message: "Ý tưởng không còn trong section này." }, { status: 404 });
    const currentTermination = await readSectionTermination(scope.course.id, scope.section.id, request.signal);
    if (String(currentTermination?.id ?? "") !== String(termination?.id ?? "")) return NextResponse.json({ message: "Lượt học đã thay đổi. Vui lòng cập nhật rồi thử lại." }, { status: 409 });
    request.signal.throwIfAborted();
    let deletion = getSupabaseAdmin().from("access_audit_logs").delete({ count: "exact" })
      .eq("action", "SHOWCASE_SUBMITTED").eq("course_id", scope.course.id).contains("details", details).lte("id", snapshot.data.id);
    if (termination) deletion = deletion.gt("id", termination.id);
    if (!all) deletion = sessionId ? deletion.contains("details", { sessionId }) : deletion.eq("id", id);
    const { data, count, error } = await deletion.select("id");
    if (error) throw error;
    const deletedCount = count ?? data.length;
    if (!all && !deletedCount) return NextResponse.json({ message: "Ý tưởng không còn trong section này." }, { status: 404 });
    if (deletedCount) notifyRealtime();
    return NextResponse.json({ success: true, ...(all ? {} : { deletedId: id }), deletedCount });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ message: "Yêu cầu xóa không hợp lệ." }, { status: 400 });
    if (error instanceof ShowcaseInputError) return NextResponse.json({ message: error.message }, { status: error.status });
    console.error("Section work DELETE:", error);
    return NextResponse.json({ message: "Chưa xóa được bài làm. Vui lòng thử lại." }, { status: 500 });
  }
}
export async function POST(request: Request, context: Context) {
  try {
    const origin = request.headers.get("origin");
    if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ message: "Invalid request origin." }, { status: 403 });
    const scope = await resolve(request, context);
    if (!scope || scope.access.isAdmin || scope.section.canFacilitate) return NextResponse.json({ message: "Vui lòng đăng nhập bằng phiên học viên của section này." }, { status: 403 });
    const { access, section, course } = scope;
    const identity = access.learnerIdentity || { sessionId: access.authUserId, name: access.displayName, email: access.email, information: {} };
    if (!identity.sessionId || !identity.name?.trim()) return NextResponse.json({ message: "Vui lòng hoàn tất thông tin học viên trước khi gửi." }, { status: 403 });
    const body = JSON.parse((await readShowcaseBytes(request, 4096)).toString("utf8"));
    if(!body || typeof body!=='object' || Array.isArray(body))return NextResponse.json({message:'Invalid submission'},{status:400});
    const url=typeof body.url==='string'?body.url.trim():'';
    const appUsername=typeof body.appUsername==='string'?body.appUsername.trim():'';
    const appPassword=typeof body.appPassword==='string'?body.appPassword:'';
    let valid=false;try{const parsed=new URL(url);valid=parsed.protocol==='https:'&&parsed.hostname==='script.google.com'&&!parsed.port&&!parsed.username&&!parsed.password&&/^\/macros\/(?:u\/\d+\/)?s\/[^/]+\/exec$/.test(parsed.pathname);}catch{/* invalid URL */}
    if(!valid||url.length>500||!appUsername||appUsername.length>100||!appPassword.trim()||appPassword.length>200)return NextResponse.json({message:'Enter GAS /exec URL, app username and password.'},{status:400});
    const limit = await consumeRateLimit(`manager-work:${identity.sessionId}`, { group: "showcase", limit: 10, networkLimit: 1000 }, request.headers, request.signal);
    if (!limit.allowed) return NextResponse.json({ message: "Bạn gửi quá nhanh. Vui lòng thử lại sau." }, { status: 429, headers: { "Retry-After": String(limit.retry_after) } });
    request.signal.throwIfAborted();
    const { error } = await getSupabaseAdmin(request.signal).from("access_audit_logs").insert({
      action: "SHOWCASE_SUBMITTED", actor_email: identity.email, course_id: course.id,
      details: { ...identity, courseId: course.id, courseTitle: course.title, folderGroupId: course.folderGroupId, folderGroupName: course.folderGroupName, sectionId: section.id, sectionTitle: section.title, section: section.sectionKey, url, appUsername, appPassword, submissionStorage: "audit", workSpace: "manager-gas" },
    });
    if (error) throw error;
    notifyRealtime();
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ message: "Nội dung gửi không hợp lệ." }, { status: 400 });
    if (error instanceof ShowcaseInputError) return NextResponse.json({ message: error.message }, { status: error.status });
    console.error("Section work POST:", error);
    return NextResponse.json({ message: "Chưa gửi được bài làm. Vui lòng thử lại." }, { status: 500 });
  }
}
