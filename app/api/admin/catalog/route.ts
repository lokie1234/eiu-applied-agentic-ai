import { revalidatePath } from 'next/cache';
import { requireAdminAccess } from '@/lib/auth/currentUser';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import { parseCourseMetadata, serializeCourseMetadata, updateFolderGroup } from '@/lib/auth/courseAccessStorage';

export async function PATCH(request:Request){
  const headers={'Cache-Control':'private, no-store'};
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(12000)]);
  try{
    const origin=request.headers.get('origin');
    if((origin&&origin!==new URL(request.url).origin)||request.headers.get('sec-fetch-site')==='cross-site')return Response.json({message:'Invalid request origin.'},{status:403,headers});
    const access=await requireAdminAccess(signal);
    if(!access?.isActive||!access.isAdmin)return Response.json({message:'Administrator access required.'},{status:403,headers});
    const reader=request.body?.getReader();if(!reader)return Response.json({message:'Missing changes.'},{status:400,headers});
    const parts:Uint8Array[]=[];let size=0;
    try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.length;if(size>24000){await reader.cancel();return Response.json({message:'Changes are too large.'},{status:413,headers});}parts.push(next.value);}}finally{reader.releaseLock();}
    let body;try{body=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{return Response.json({message:'Invalid changes.'},{status:400,headers});}
    if(!body||!['folder','course','section'].includes(body.kind)||typeof body.id!=='string'||!body.id||body.id.length>200||typeof body.title!=='string'||!body.title.trim()||body.title.trim().length>120||typeof body.description!=='string'||body.description.length>4000)return Response.json({message:'Enter a name up to 120 characters and a description up to 4,000 characters.'},{status:400,headers});
    const title=body.title.trim(),description=body.description.trim();
    if(body.kind==='folder'){
      await updateFolderGroup(body.id,title,description,signal);
    }else{
      const db=getSupabaseAdmin(signal);
      const section=body.kind==='section'?await db.from('course_sections').select('course_id').eq('id',body.id).neq('status','archived').maybeSingle():null;
      if(section?.error)throw section.error;
      const courseId=section?.data?.course_id||(body.kind==='course'?body.id:null);
      if(!courseId)return Response.json({message:'Item not found.'},{status:404,headers});
      const read=await db.from('courses').select('id,description,updated_at').eq('id',courseId).neq('status','archived').maybeSingle();
      if(read.error)throw read.error;
      if(!read.data)return Response.json({message:'Item not found.'},{status:404,headers});
      const metadata=parseCourseMetadata(read.data.description);
      if(body.kind==='section')metadata.sectionDetails={...metadata.sectionDetails,[body.id]:{title,description}};
      else metadata.summary=description;
      let query=db.from('courses').update({...(body.kind==='course'?{title}:{}),description:serializeCourseMetadata(metadata),updated_at:new Date().toISOString()}).eq('id',courseId);
      // Metadata may embed images/templates. Never put it in a URL predicate.
      query=read.data.updated_at===null?query.is('updated_at',null):query.eq('updated_at',read.data.updated_at);
      const write=await query.select('id').maybeSingle();if(write.error)throw write.error;
      if(!write.data)return Response.json({message:'This item changed elsewhere. Refresh and try again.'},{status:409,headers});
    }
    revalidatePath('/learn');revalidatePath('/admin/access');
    return Response.json({success:true,item:{kind:body.kind,id:body.id,title,description}},{headers});
  }catch(error){
    const code=(error as {code?:string})?.code;
    if(signal.aborted)return Response.json({message:'Saving timed out. Please check the current name before retrying.'},{status:504,headers});
    if(code==='CATALOG_CONFLICT')return Response.json({message:'This item changed elsewhere. Refresh and try again.'},{status:409,headers});
    if(code==='CATALOG_NOT_FOUND')return Response.json({message:'Folder not found.'},{status:404,headers});
    return Response.json({message:'Unable to save changes. Please try again.'},{status:500,headers});
  }
}
