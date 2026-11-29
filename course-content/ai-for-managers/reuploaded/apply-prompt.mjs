import {resolveTopicPrompt} from './prompt-topics.mjs';

// Reuse the current eight-part rules without selecting a topic or copying prose.
const values={
 appName:'Ứng dụng theo mục đích sử dụng bên dưới',
 categoryLabel:'Loại yêu cầu',titleLabel:'Tên yêu cầu',detailsLabel:'Nội dung chi tiết',
 categoryExamples:'các nhóm nghiệp vụ phù hợp với mục đích sử dụng',
 exampleRequest:'Tự chọn ví dụ nghiệp vụ phù hợp với mục đích sử dụng bên dưới',
};
export function buildIdeaPrompt(data,purpose){
 const idea=purpose.trim();
 if(!idea)return '';
 const common=data.sections.map((section,index)=>`${index+1}. ${section.label.toLocaleUpperCase('vi')}\n${resolveTopicPrompt(section.prompt,values,values).replaceAll('cả 8 chủ đề','mọi nghiệp vụ')}`).join('\n\n');
 return `${common}\n\nMỤC ĐÍCH SỬ DỤNG\n${idea}\n\nChuyển đổi ứng dụng theo mục đích trên trước khi tạo code. Điều chỉnh tên app, nghiệp vụ, nhãn và trường nhập, dữ liệu mẫu và dashboard cho phù hợp; giữ các nguyên tắc, chức năng chung và đầu ra hai file đã nêu. Không tự áp đặt một chủ đề có sẵn.`;
}
