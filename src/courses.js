// ─────────────────────────────────────────────────────────────────────────────
//  THE COURSES    three packages, in both languages. Edit the words here; the page builds itself from them.
//  inside = what is taught, make = what the student leaves with. Prices are "soon" until they are fixed.
// ─────────────────────────────────────────────────────────────────────────────
const en = {
  title: 'Courses',
  headline: 'From the model to the image.',
  intro: 'Three packages. Choose one to see what is in it and what you will make.',
  ask: 'Request this package',
  close: 'Close',
  inside: 'Inside',
  make: 'What you will make',
  price: 'Price: soon',
  contact: 'Write to me directly. I will send you the price and the dates first.',
  ways: { email: 'Email', instagram: 'Instagram', linkedin: 'LinkedIn' },
  subject: 'Course',
  hello: (p) => `Hello Osama,\n\nI would like the ${p} package.\n`,
  packs: [
    {
      slug: 'rhino',
      title: 'Rhino + AI',
      line: 'Free form, from the first line to the image.',
      tags: ['Image', 'Model'],
      aria: 'The same view of Al Rafidain Stadium as Rhino linework, as a clay model and as an AI render',
      inside: ['Modelling in Rhino from zero', 'Grasshopper with scripts written by AI', 'An AI assistant connected to your Rhino file', 'AI rendering that keeps your geometry'],
      make: ['A complete 3D model of your project', 'Line, clay and final image from one camera', 'A presentation board'],
    },
    {
      slug: 'revit',
      title: 'Revit + AI',
      line: 'A complete building, its drawings and its image.',
      tags: ['Image', 'Drawing'],
      aria: 'The same view of The Promethean Port as a line drawing, a clay model and a final image',
      inside: ['A building in Revit, from levels to details', 'Plans, sections, elevations and schedules', 'Repeated work done by AI scripts', 'From a Revit view to an AI image'],
      make: ['A full set of sheets', 'Schedules that follow the model', 'Final images of the same building'],
    },
    {
      slug: 'd5',
      title: 'D5 + AI',
      line: 'Visualization: light, materials and atmosphere.',
      tags: ['Night', 'Model'],
      aria: 'The Promethean Port from one camera: clay, daylight and night',
      inside: ['Your Rhino or Revit model into D5', 'Light: day, dusk and night', 'Materials, planting and people', 'Finishing the image with AI'],
      make: ['A set of final images', 'The same view in more than one light', 'A short film of the project'],
    },
  ],
}

const ar = {
  title: 'الكورسات',
  headline: 'من الموديل إلى الصورة.',
  intro: 'ثلاث باقات. اختر واحدة لترى ما بداخلها وما ستنتجه.',
  ask: 'اطلب هذه الباقة',
  close: 'إغلاق',
  inside: 'داخل الباقة',
  make: 'ما ستنتجه',
  price: 'السعر: قريباً',
  contact: 'راسلني مباشرة، وأرسل لك السعر والمواعيد أولاً.',
  ways: { email: 'الإيميل', instagram: 'إنستغرام', linkedin: 'لينكدإن' },
  subject: 'كورس',
  hello: (p) => `مرحباً أسامة،\n\nأريد باقة ${p}.\n`,
  packs: [
    {
      slug: 'rhino',
      title: 'Rhino + AI',
      line: 'الشكل الحر، من أول خط إلى الصورة.',
      tags: ['صورة', 'موديل'],
      aria: 'المشهد نفسه لملعب الرافدين: خطوط من Rhino، ثم موديل أبيض، ثم ريندر بالذكاء الاصطناعي',
      inside: ['النمذجة في Rhino من الصفر', 'Grasshopper بسكربتات يكتبها الذكاء الاصطناعي', 'مساعد ذكاء اصطناعي مرتبط بملف Rhino', 'ريندر AI يحافظ على شكل التصميم'],
      make: ['موديل ثلاثي الأبعاد كامل لمشروعك', 'خطوط وموديل أبيض وصورة نهائية من كاميرا واحدة', 'لوحة عرض'],
    },
    {
      slug: 'revit',
      title: 'Revit + AI',
      line: 'مبنى كامل، برسوماته وصورته.',
      tags: ['صورة', 'رسم'],
      aria: 'المشهد نفسه لالميناء البروميثي: رسم خطي، ثم موديل أبيض، ثم صورة نهائية',
      inside: ['مبنى في Revit، من المناسيب إلى التفاصيل', 'مخططات ومقاطع وواجهات وجداول', 'العمل المتكرر بسكربتات AI', 'من مشهد Revit إلى صورة AI'],
      make: ['مجموعة لوحات كاملة', 'جداول تتبع الموديل', 'صور نهائية للمبنى نفسه'],
    },
    {
      slug: 'd5',
      title: 'D5 + AI',
      line: 'الإظهار المعماري: ضوء ومواد وأجواء.',
      tags: ['ليل', 'موديل'],
      aria: 'الميناء البروميثي من كاميرا واحدة: موديل أبيض، ثم نهار، ثم ليل',
      inside: ['نقل موديل Rhino أو Revit إلى D5', 'الضوء: نهار وغروب وليل', 'المواد والزراعة والناس', 'إنهاء الصورة بالذكاء الاصطناعي'],
      make: ['مجموعة صور نهائية', 'المشهد نفسه بأكثر من ضوء', 'فيلم قصير للمشروع'],
    },
  ],
}

export const coursesText = { en, ar }
