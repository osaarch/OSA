// ─────────────────────────────────────────────────────────────────────────────
//  THE COURSES    two packages, in both languages. Edit the words here; the page builds itself from them.
//  There is no price or date on the page on purpose: add them only once they are fixed.
// ─────────────────────────────────────────────────────────────────────────────
const en = {
  title: 'Courses',
  headline: 'From the model to the image.',
  intro: 'Two packages. You model it properly, then AI takes it to the final image.',
  stages: ['AI render', 'Clay view', 'Rhino model'],
  stageAria: 'The same view of Al Rafidain Stadium as Rhino linework, as a clay model and as an AI render',
  revitAria: 'An exploded drawing of a small building: levels, columns, walls and openings',
  cta: 'Ask about this package',
  subject: 'Course',
  note: 'Dates and price by message.',
  packs: [
    {
      slug: 'rhino',
      title: 'Rhino + AI',
      line: 'Form, then image.',
      items: ['Modelling in Rhino from zero', 'Grasshopper with scripts written by AI', 'An AI assistant connected to your Rhino file', 'AI rendering that keeps your geometry', 'One finished project with its board'],
    },
    {
      slug: 'revit',
      title: 'Revit + AI',
      line: 'Drawings, then image.',
      items: ['A complete building in Revit', 'Plans, sections, elevations and schedules', 'Repeated work automated with AI scripts', 'From a Revit view to an AI render', 'One finished set of sheets'],
    },
  ],
}

const ar = {
  title: 'الكورسات',
  headline: 'من الموديل إلى الصورة.',
  intro: 'باقتان. تبني الموديل بشكل صحيح، ثم يوصله الذكاء الاصطناعي إلى الصورة النهائية.',
  stages: ['ريندر AI', 'موديل أبيض', 'موديل Rhino'],
  stageAria: 'المشهد نفسه لملعب الرافدين: خطوط من Rhino، ثم موديل أبيض، ثم ريندر بالذكاء الاصطناعي',
  revitAria: 'رسم مفكّك لمبنى صغير: طوابق وأعمدة وجدران وفتحات',
  cta: 'اسأل عن هذه الباقة',
  subject: 'كورس',
  note: 'المواعيد والسعر عبر الرسائل.',
  packs: [
    {
      slug: 'rhino',
      title: 'Rhino + AI',
      line: 'الشكل، ثم الصورة.',
      items: ['النمذجة في Rhino من الصفر', 'Grasshopper بسكربتات يكتبها الذكاء الاصطناعي', 'مساعد ذكاء اصطناعي مرتبط بملف Rhino', 'ريندر AI يحافظ على شكل التصميم', 'مشروع واحد مكتمل مع لوحته'],
    },
    {
      slug: 'revit',
      title: 'Revit + AI',
      line: 'الرسومات، ثم الصورة.',
      items: ['مبنى كامل في Revit', 'مخططات ومقاطع وواجهات وجداول', 'أتمتة العمل المتكرر بسكربتات AI', 'من مشهد Revit إلى ريندر AI', 'مجموعة لوحات مكتملة'],
    },
  ],
}

export const coursesText = { en, ar }
