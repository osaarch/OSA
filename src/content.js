// ═════════════════════════════════════════════════════════════════════════════
//  ALL OF THE SITE'S PERSONAL CONTENT LIVES IN THIS FILE — in English and in Arabic.
//
//  Every text exists twice: under `en` and under `ar`. The AR / EN switch on the site
//  chooses which one is shown (English is the default). Images, links and the 3D scene
//  are shared by both languages.
//  Photographs go in the folders described in README.md; nothing else needs to change.
// ═════════════════════════════════════════════════════════════════════════════

// a WhatsApp chat, with a first message where the address allows one
export const whatsappLink = (w, text = '') => (w.startsWith('http') ? w : `https://wa.me/${w}${text ? `?text=${encodeURIComponent(text)}` : ''}`)

// ── Image discovery ──────────────────────────────────────────────────────────
// Any image dropped in  src/assets/profile/        is picked up for the portrait
// Any image dropped in  src/assets/projects/<slug>/ is picked up for that project
// (files are ordered by name: cover.jpg first if present, then 01.jpg, 02.jpg …)
const profileFiles = import.meta.glob('./assets/profile/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP}', {
  eager: true,
  query: '?url',
  import: 'default',
})
const projectFiles = import.meta.glob('./assets/projects/*/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP}', {
  eager: true,
  query: '?url',
  import: 'default',
})
// The project's logo: src/assets/projects/<slug>/logo.svg  (or .png / .webp)
const logoFiles = import.meta.glob('./assets/projects/*/logo.{svg,png,webp,jpg}', {
  eager: true,
  query: '?url',
  import: 'default',
})

const byName = (a, b) => a.file.localeCompare(b.file, undefined, { numeric: true })

function profileImage() {
  const files = Object.entries(profileFiles)
    .map(([p, url]) => ({ file: p.split('/').pop(), url }))
    .sort(byName)
  const pick = files.find((f) => /^portrait\./i.test(f.file)) || files[0]
  return pick ? pick.url : null
}

// Captions are looked up by file name, then by the number the file starts with
// ('03-anything.jpg' -> captions['03']), so a new render only has to be dropped in.
const captionFor = (captions, file) => captions[file] ?? captions[(file.match(/^\d+/) || [''])[0]] ?? ''

function projectImages(slug, captions = {}, { coverFile: wantedCover, keepCoverInGallery = false } = {}) {
  const all = Object.entries(projectFiles)
    .filter(([p]) => p.includes(`/projects/${slug}/`))
    .map(([p, url]) => ({ file: p.split('/').pop(), url }))
    .filter((f) => !/^logo\./i.test(f.file))
    .sort(byName)
  // cover.jpg is the hero image; otherwise the one named in `coverFile`; otherwise the first file.
  const coverFile =
    all.find((f) => /^cover\./i.test(f.file)) || all.find((f) => f.file === wantedCover) || all[0] || null
  const logo = Object.entries(logoFiles).find(([p]) => p.includes(`/projects/${slug}/`))
  return {
    cover: coverFile ? coverFile.url : null,
    logo: logo ? logo[1] : null,
    gallery: all
      .filter((f) => keepCoverInGallery || f !== coverFile)
      .map((f) => ({ src: f.url, caption: captionFor(captions, f.file) })),
    count: all.length,
  }
}

// ── INTRO  (the sandstorm teaser shown before the journey) ───────────────────
const introText = {
  en: { arabic: 'الملوية', title: 'AL-MALWIYA', line: 'Beyond the dust, a spiral rises.' },
  ar: { arabic: 'الملوية', title: 'AL-MALWIYA', line: 'خلف الغبار، تنهض حلزونة.' },
}

// ── PROFILE  (the OSA page) ──────────────────────────────────────────────────
const profileShared = {
  portrait: profileImage(), // src/assets/profile/portrait-cut.webp
  portraitCaption: '',
  email: 'osama.architects@gmail.com',
  instagram: 'osa.arch',
  whatsapp: '9647749998299', // country code first, digits only
  whatsappShown: '+964 774 999 8299',
  linkedin: 'osaarch',
}

const profileText = {
  en: {
    name: 'OSAMA',
    title: 'OSA — Architecture / Design / Visualization',
    headline: 'Architecture, rooted in place.',
    // the short introduction beside the portrait
    identity:
      'I am Osama, an Iraqi architect from Samarra. My work explores form, light and material, with an interest in spaces that connect people to their surroundings.',
    biography: [
      'I am an Iraqi architect from Samarra, a city whose architectural heritage has shaped the way I understand space and place. Growing up alongside landmarks such as Al-Malwiya has deepened my appreciation of architecture’s relationship with cultural identity and everyday life.',
      'My work spans architectural design, public spaces, residential façades and architectural visualization. Across these different scales, I explore how geometry, materials and natural light shape the experience of a building—from its presence in the landscape to the spaces people move through and share.',
    ],
    philosophy: {
      statement: '“I want to create an environment where everyone feels welcome.”',
      paragraphs: [
        'I approach design through the relationship between people and place. I am interested in translating local identity into contemporary architecture, allowing the character of a setting to inform its spaces, materials and architectural language.',
        'I pay attention to how people arrive, move, pause and gather. These everyday experiences guide my ambition to create architecture that feels welcoming and connected to its surroundings.',
      ],
    },
    areas: ['Architectural Design', 'Façade Design', '3D Modeling', 'Architectural Visualization'],
    worksIntro:
      'Selected architectural projects exploring form, landscape and public life. Each project presents a different approach to context, spatial experience and material expression.',
    contactIntro: 'For project inquiries and collaborations, get in touch.',
    contactLabels: { email: 'Email', whatsapp: 'WhatsApp', instagram: 'Instagram', linkedin: 'LinkedIn' },
  },
  ar: {
    name: 'أسامة',
    title: 'OSA — عمارة / تصميم / تصوير معماري',
    headline: 'عمارة متجذّرة في المكان.',
    identity:
      'أنا أسامة، مهندس معماري عراقي من سامراء. يستكشف عملي الشكل والضوء والمادة، باهتمام بالفضاءات التي تربط الناس بمحيطهم.',
    biography: [
      'أنا مهندس معماري عراقي من سامراء، المدينة التي شكّل إرثها المعماري طريقة فهمي للفضاء والمكان. وقد عمّق نشأتي إلى جوار معالم مثل الملوية تقديري لعلاقة العمارة بالهوية الثقافية والحياة اليومية.',
      'يشمل عملي التصميم المعماري والفضاءات العامة وواجهات المباني السكنية والتصوير المعماري. وعبر هذه المقاييس المختلفة أستكشف كيف تصوغ الهندسة والمواد والضوء الطبيعي تجربة المبنى، من حضوره في المشهد الطبيعي إلى الفضاءات التي يتحرك فيها الناس ويتشاركونها.',
    ],
    philosophy: {
      statement: '«أريد أن أصنع بيئة يشعر فيها الجميع بأنهم موضع ترحيب.»',
      paragraphs: [
        'أقارب التصميم من خلال العلاقة بين الناس والمكان. يهمّني أن أترجم الهوية المحلية إلى عمارة معاصرة، تاركًا طابع الموقع يُلهم فضاءاته ومواده ولغته المعمارية.',
        'أنتبه إلى كيفية وصول الناس وتنقّلهم وتوقّفهم واجتماعهم. وتقود هذه التجارب اليومية طموحي إلى صنع عمارة تبعث على الترحيب وتتصل بمحيطها.',
      ],
    },
    areas: ['التصميم المعماري', 'تصميم الواجهات', 'النمذجة ثلاثية الأبعاد', 'التصوير المعماري'],
    worksIntro:
      'مشاريع معمارية مختارة تستكشف الشكل والمشهد الطبيعي والحياة العامة. يقدّم كل مشروع مقاربة مختلفة للسياق والتجربة المكانية والتعبير المادي.',
    contactIntro: 'للاستفسار عن المشاريع وفرص التعاون، يسعدني تواصلكم.',
    contactLabels: { email: 'البريد الإلكتروني', whatsapp: 'واتساب', instagram: 'إنستغرام', linkedin: 'لينكدإن' },
  },
}

function buildProfile(lang) {
  const t = profileText[lang]
  const s = profileShared
  return {
    ...s,
    ...t,
    contact: [
      ...(s.whatsapp ? [{ label: t.contactLabels.whatsapp, value: s.whatsappShown, href: whatsappLink(s.whatsapp) }] : []),
      { label: t.contactLabels.instagram, value: `@${s.instagram}`, href: `https://instagram.com/${s.instagram}` },
      { label: t.contactLabels.email, value: s.email, href: `mailto:${s.email}` },
      { label: t.contactLabels.linkedin, value: `in/${s.linkedin}`, href: `https://www.linkedin.com/in/${s.linkedin}` },
    ],
  }
}

// ── PROJECTS  (the WORKS page and one detail page per project) ───────────────
// `slug` must match the folder name in src/assets/projects/<slug>/
// `scene: 'stadium'` gives a project its own scroll-driven 3D journey.
// ORDER: the newest project goes FIRST. Add every new project at the top of this list (Osama, 28.12.2026).
const projectData = [
  {
    // ── House of Shade ────────────────────────────────────────
    // Images: src/assets/projects/house-of-shade/  (01-… is the cover; captions by number)
    // `rhythm` sets the order of the picture blocks: the upright renders and drawings stand in pairs.
    slug: 'house-of-shade',
    coverFile: '01-street-facade.jpg',
    rhythm: ['offsetL', 'offsetR', 'pair', 'pair', 'offsetL', 'pair', 'pair', 'full'],
    en: {
      title: 'House of Shade',
      year: '2026',
      location: 'Samarra, Iraq',
      type: 'Private House',
      format: 'Concept Design',
      area: '220 m² plot · 2 floors',
      summary: 'A brick house in Samarra, arranged around a shaded court behind a perforated brick screen.',
      concept: {
        title: 'Light enters, the view stops',
        text: [
          'The house stands on an 11 × 20 m plot between its neighbours and faces east, so the façade takes the morning sun until noon. A perforated brick screen covers the upper floor: it breaks the sun and hides the rooms, while light passes between the bricks.',
          'Behind the street wall, one straight path leads from the gate to the court. The court divides guests from family and brings light and air to the rooms around it. The brick pattern returns overhead as a canopy, and its shade falls on the ground.',
        ],
      },
      stages: {
        title: 'Building the brick screen',
        items: [
          { title: 'Leave 12 cm', text: 'The bricks of the first course stand 12 cm apart.' },
          { title: 'Shift 18 cm', text: 'The second course moves along, so each brick closes a gap and rests 6 cm on the two below.' },
          { title: 'Lay the steel', text: 'A steel bar runs inside the mortar joint and ties the course to the frame.' },
          { title: 'Repeat', text: 'The courses repeat until they fill the brick frame.' },
        ],
      },
      captions: {
        '01': { title: 'Street Façade', text: 'Brick hides the view, light passes between the bricks.' },
        '02': { title: 'The Street, by Day', text: 'The screen above, the brick arch below.' },
        '03': { title: 'Site and Sun', text: 'The façade takes the morning sun until noon.' },
        '04': { title: 'Ground Floor', text: 'Every path crosses the court.' },
        '05': { title: 'Upper Floor', text: 'Three bedrooms, two balconies, one terrace.' },
        '06': { title: 'The Entrance', text: 'One straight path leads from the gate to the court.' },
        '07': { title: 'The Court', text: 'The brick pattern returns as shade under the canopy.' },
        '08': { title: 'Living Room', text: 'The whole room opens onto the court.' },
        '09': { title: 'Brick Screen', text: 'Every brick rests 6 cm on the two below.' },
        '10': { title: 'Behind the Screen', text: 'A private balcony inside the façade.' },
        '11': { title: 'The Arch', text: 'Four brick layers step in to the door.' },
        '12': { title: 'Planted Terrace', text: 'An open-air garden above the garage.' },
        '13': { title: 'Evening', text: 'Warm light marks the arch and the door.' },
      },
    },
    ar: {
      title: 'بيت الظل',
      year: '2026',
      location: 'سامراء، العراق',
      type: 'بيت سكني',
      format: 'تصميم أولي',
      area: 'قطعة 220 م² · طابقان',
      summary: 'بيت من الطابوق في سامراء، يلتف حول فناء مظلل خلف مشربية من الطابوق.',
      concept: {
        title: 'الضوء يدخل، والنظر يتوقف',
        text: [
          'يقع البيت على قطعة 11 × 20 م بين جيرانه، وواجهته إلى الشرق، فتستقبل شمس الصباح حتى الظهر. تغطي الطابق الأول مشربية من الطابوق: تكسر الشمس وتحجب الغرف، ويمر الضوء بين الطابوق.',
          'خلف جدار الشارع يقود ممر مستقيم من الباب إلى الفناء. يفصل الفناء بين الضيوف والعائلة، ويوصل الضوء والهواء إلى الغرف من حوله. ويعود نقش الطابوق سقفًا فوق الرواق، فيقع ظله على الأرض.',
        ],
      },
      stages: {
        title: 'بناء المشربية',
        items: [
          { title: 'فتحة 12 سم', text: 'تُترك 12 سم بين كل طابوقتين في الصف الأول.' },
          { title: 'إزاحة 18 سم', text: 'يُزاح الصف الثاني، فتغطي كل طابوقة فتحة وتستند 6 سم على كل من الطابوقتين تحتها.' },
          { title: 'سيخ التسليح', text: 'يمر سيخ حديد داخل المونة ويربط الصف بالإطار.' },
          { title: 'التكرار', text: 'تتكرر الصفوف حتى تملأ إطار الطابوق.' },
        ],
      },
      captions: {
        '01': { title: 'واجهة الشارع', text: 'الطابوق يحجب النظر، والضوء يمر بينه.' },
        '02': { title: 'الشارع نهارًا', text: 'المشربية في الأعلى، وقوس الطابوق في الأسفل.' },
        '03': { title: 'الموقع والشمس', text: 'تستقبل الواجهة شمس الصباح حتى الظهر.' },
        '04': { title: 'الطابق الأرضي', text: 'الفناء يوزع الحركة بين الضيوف والعائلة.' },
        '05': { title: 'الطابق الأول', text: 'ثلاث غرف نوم وبلكونتان وتراس مزروع.' },
        '06': { title: 'المدخل', text: 'ممر مستقيم من الباب إلى الفناء.' },
        '07': { title: 'الفناء', text: 'يعود نقش الطابوق ظلًا تحت سقف الرواق.' },
        '08': { title: 'الصالة', text: 'تنفتح الصالة كلها على الفناء.' },
        '09': { title: 'المشربية', text: 'كل طابوقة تستند 6 سم على كل من الطابوقتين تحتها.' },
        '10': { title: 'خلف المشربية', text: 'بلكونة خاصة داخل الواجهة.' },
        '11': { title: 'القوس', text: 'أربع طبقات طابوق تتدرج حتى الباب.' },
        '12': { title: 'التراس المزروع', text: 'حديقة مفتوحة فوق الكراج.' },
        '13': { title: 'المساء', text: 'ضوء دافئ يحدد القوس والباب.' },
      },
    },
  },
  {
    // ── Al Rafidain Stadium ────────────────────────────────────
    // The journey's model is public/assets/stadium/stadium.glb (made from the Rhino file).
    // The logo is src/assets/projects/al-rafidain-stadium/logo.svg.
    slug: 'al-rafidain-stadium',
    scene: 'stadium',
    // the cover (WORKS page) and the images of the project, by the number they start with
    // in src/assets/projects/al-rafidain-stadium/   (01-… to 05-…)
    coverFile: '04-river-and-architecture.jpg',
    rhythm: ['full', 'offsetR', 'offsetR', 'full', 'offsetR'], // panoramas: always one to a row
    focus: ['40%', '64%', '54%', '50%', '11%'], // on a phone they are trimmed to 16:9 around this point
    form: 'stadium', // the form-generation drawing: src/assets/form/stadium.json
    en: {
      title: 'Al Rafidain Stadium',
      year: '2025',
      location: 'Tikrit, Iraq',
      type: 'Sports Architecture and Landscape',
      format: 'Design Study',
      summary:
        "A stadium and landscape design study shaped by the river's trace and the image of fractured ground rising into architecture.",
      description: [
        "Al-Rafidain Stadium explores the relationship between river, terrain and architecture. Taking Mesopotamia's riverside settlements as its conceptual starting point, the proposal translates a symbolic river trace into a network of fractures across the ground. These fragments lift and tilt, revealing the stadium and its surrounding architectural volumes.",
        'The masterplan brings together a main stadium, a secondary stadium and supporting buildings within a composition of angular forms. Faceted edges and tilted roof planes carry the idea of uplifted terrain into the architectural profile, while water and planted spaces connect the buildings to their surrounding landscape.',
        "The resulting composition presents architecture as an emergence from the ground. The stadium's identity develops through the relationship between the fractured surface, the raised fragments and the spaces revealed between them.",
      ],
      concept: {
        title: 'From River to Architecture',
        text: [
          'The concept begins with the river as a line of connection across the landscape. Its symbolic trace extends into the site, transforming the ground into a series of irregular fragments.',
          "As these fragments rise, they become architectural volumes. Their varying heights and inclinations establish the stadium's silhouette and organise the surrounding spaces. The final composition expresses the river, terrain and built form as parts of one continuous landscape.",
        ],
      },
      formGeneration: [
        { title: 'River Edge', text: 'The river and the earthen landscape establish the conceptual starting point.' },
        { title: 'River Trace', text: 'A symbolic trace extends into the site and initiates the transformation of the ground.' },
        { title: 'Ground Fracture', text: 'The surface separates into irregular fragments around the emerging stadium.' },
        { title: 'Fragment Uplift', text: 'Fragments lift and tilt, translating the fractured ground into architectural volumes.' },
        { title: 'Stadium Emergence', text: 'The stadium is revealed between the raised fragments.' },
        { title: 'Landscape Continuity', text: 'The stadium and surrounding volumes form an extension of the terrain.' },
      ],
      material: {
        title: 'Material Expression',
        text: "Faceted roof planes, dark glazing and planted ground define the project's visual expression. Glazing in a very dark brown tone, approaching black, creates recessed surfaces beneath the angular roof forms.",
      },
      captions: {
        '01': { title: 'The Approach', text: 'A ramp carries people over the planted ground to the entrance between the fragments.' },
        '02': { title: 'The Ground Lifts', text: 'By the road, the same tilted planes rise out of the grass at a smaller scale.' },
        '03': { title: 'Emerging from the Ground', text: "Tilted planes translate the concept of uplifted terrain into the stadium's architectural profile." },
        '04': { title: 'River and Architecture', text: 'Water and planted ground connect the stadium with its surrounding landscape.' },
        '05': { title: 'Pitches by the River', text: 'Open pitches lie between the main stadium and the smaller volumes, beside the water.' },
      },
    },
    ar: {
      title: 'ملعب الرافدين',
      year: '2025',
      location: 'تكريت، العراق',
      type: 'العمارة الرياضية والمشهد الطبيعي',
      format: 'دراسة تصميمية',
      summary: 'دراسة تصميمية لملعب ومشهد طبيعي، شكّلها أثر النهر وصورة الأرض المتشقّقة وهي ترتفع لتصير عمارة.',
      description: [
        'يستكشف ملعب الرافدين العلاقة بين النهر والأرض والعمارة. وانطلاقًا من مستوطنات ضفاف الأنهار في بلاد الرافدين كنقطة بداية مفاهيمية، يترجم المقترح أثر النهر الرمزي إلى شبكة من الشقوق عبر الأرض. تنهض هذه الشظايا وتميل، لتكشف عن الملعب والكتل المعمارية المحيطة به.',
        'يجمع المخطط العام بين ملعب رئيسي وملعب ثانوي ومبانٍ مساندة ضمن تكوين من الأشكال الزاويّة. وتنقل الحواف المضلّعة وأسطح السقف المائلة فكرة الأرض المرتفعة إلى الشكل المعماري، بينما يربط الماء والمساحات المزروعة المباني بمحيطها الطبيعي.',
        'ويقدّم التكوين الناتج العمارة بوصفها انبثاقًا من الأرض. وتتشكّل هوية الملعب من العلاقة بين السطح المتشقّق والشظايا المرتفعة والفراغات التي تنكشف بينها.',
      ],
      concept: {
        title: 'من النهر إلى العمارة',
        text: [
          'يبدأ المفهوم من النهر بوصفه خطّ اتصال يعبر المشهد الطبيعي. ويمتد أثره الرمزي إلى الموقع، محوّلًا الأرض إلى سلسلة من الشظايا غير المنتظمة.',
          'ومع ارتفاع هذه الشظايا تصبح كتلًا معمارية. وتُرسي ارتفاعاتها وميولها المتفاوتة صورة الملعب وتنظّم الفضاءات المحيطة به. ويعبّر التكوين النهائي عن النهر والأرض والشكل المبني بوصفها أجزاءً من مشهد واحد متصل.',
        ],
      },
      formGeneration: [
        { title: 'ضفة النهر', text: 'يشكّل النهر والأرض الطينية نقطة الانطلاق المفاهيمية.' },
        { title: 'أثر النهر', text: 'يمتد أثر رمزي إلى الموقع ويبدأ تحويل الأرض.' },
        { title: 'تشقّق الأرض', text: 'ينفصل السطح إلى شظايا غير منتظمة حول الملعب الناشئ.' },
        { title: 'ارتفاع الشظايا', text: 'ترتفع الشظايا وتميل، فتترجم الأرض المتشقّقة إلى كتل معمارية.' },
        { title: 'انبثاق الملعب', text: 'ينكشف الملعب بين الشظايا المرتفعة.' },
        { title: 'استمرارية المشهد', text: 'يشكّل الملعب والكتل المحيطة به امتدادًا للأرض.' },
      ],
      material: {
        title: 'التعبير المادي',
        text: 'تحدّد أسطحُ السقف المضلّعة والزجاج الداكن والأرض المزروعة التعبير البصري للمشروع. ويخلق الزجاج بلونه البنّي الداكن جدًّا، المقارب للأسود، أسطحًا غائرة تحت الأشكال الزاويّة للسقف.',
      },
      captions: {
        '01': { title: 'الوصول', text: 'ممر مائل يحمل الناس فوق الأرض المزروعة إلى المدخل بين الشظايا.' },
        '02': { title: 'الأرض ترتفع', text: 'قرب الطريق، ترتفع المستويات المائلة نفسها من العشب بمقياس أصغر.' },
        '03': { title: 'ينبثق من الأرض', text: 'تترجم المستويات المائلة فكرة الأرض المرتفعة إلى الشكل المعماري للملعب.' },
        '04': { title: 'النهر والعمارة', text: 'يربط الماء والأرض المزروعة الملعب بمحيطه الطبيعي.' },
        '05': { title: 'ملاعب عند النهر', text: 'ملاعب مفتوحة بين الملعب الرئيسي والكتل الأصغر، بجانب الماء.' },
      },
    },
  },
  {
    // ── The Promethean Port ───────────────────────────────────
    // Images + logo: src/assets/projects/promethean-port/  (10-… is the cover; captions by number)
    // The long paragraphs (overview, concept, shared ground, envelope) go into `description`,
    // `concept.text`, `stages` items and `sections` below — each section appears as soon as it has text.
    slug: 'promethean-port',
    coverFile: '10-public-life-after-dark.jpg',
    en: {
      title: 'The Promethean Port',
      year: '2026',
      subtitle: 'Tesla Headquarters — Port Said',
      tagline: 'Where Abundance Takes Root',
      location: 'Port Said, Egypt',
      type: 'Headquarters, Production, Learning and Public Space',
      format: 'Design Proposal',
      credit: 'Collaborative Project — SAE Group 23',
      summary:
        'A proposed Tesla headquarters connecting technological work, practical learning and everyday public life through shared spaces rooted in Port Said.',
      stages: {
        title: 'Three Stages',
        items: [{ title: 'Transit' }, { title: 'Severance' }, { title: 'Landing' }],
      },
      programme: ['Headquarters', 'Vehicle Production', 'Robotics Production', 'Exhibitions', 'Learning Centre', 'Public Ground'],
      captions: {
        '02': 'Shared Ground',
        '04': 'Folded Shading',
        '05': 'Water and Gathering',
        '06': 'Learning and Making',
        '07': 'Everyday Exchange',
        '10': 'Public Life After Dark',
      },
    },
    ar: {
      title: 'الميناء البروميثي',
      year: '2026',
      subtitle: 'مقترح مقر تسلا في بورسعيد',
      tagline: 'حيث تتجذّر الوفرة',
      location: 'بورسعيد، مصر',
      type: 'مقر رئيسي، إنتاج، تعلّم وفضاء عام',
      format: 'مقترح تصميمي',
      credit: 'مشروع تعاوني — SAE Group 23',
      summary:
        'مقر مقترح لتسلا يربط العمل التقني والتعلّم العملي والحياة العامة اليومية عبر فضاءات مشتركة متجذّرة في بورسعيد.',
      stages: {
        title: 'ثلاث مراحل',
        items: [{ title: 'العبور' }, { title: 'الانفصال' }, { title: 'الهبوط' }],
      },
      programme: ['المقر الرئيسي', 'إنتاج المركبات', 'إنتاج الروبوتات', 'المعارض', 'مركز التعلّم', 'الأرضية العامة'],
      captions: {
        '02': 'الأرضية المشتركة',
        '04': 'التظليل المطوي',
        '05': 'الماء والتجمّع',
        '06': 'التعلّم والصناعة',
        '07': 'التبادل اليومي',
        '10': 'الحياة العامة بعد الغروب',
      },
    },
  },
  {
    // ── Four Gates Cultural Complex ───────────────────────────
    // Images: src/assets/projects/four-gates/  (03-… is the cover; captions by number).
    // The programme diagram is drawn in code (src/ui/GateDiagrams.jsx); its labels are in `programmeDiagram` below.
    slug: 'four-gates',
    coverFile: '03-framing-the-landmark.jpg',
    form: 'gates',
    coverInGallery: true, // the cover is also one of the five architectural views (it carries a caption)
    en: {
      title: 'Four Gates Cultural Complex',
      year: '2025',
      location: 'Iraq',
      type: 'Islamic Cultural Complex / Mixed Use',
      summary:
        "The four gates of the shrine of Imam Ali al-Hadi become four open plazas, each opening a clear route into a distinct part of an Islamic cultural complex.",
      concept: {
        title: 'Four gates. Four plazas.',
        text: [
          "The concept begins with the four gates of the shrine of Imam Ali al-Hadi, at the head of the site. Each gate is taken and set down in the complex as an open square, creating four points of arrival and a clear route into a distinct part of the complex.",
          'The plazas connect hotel and medical support, entertainment and dining, education, and cultural activities. Arcaded routes and landscaped courts bring these branches into a connected public realm.',
        ],
      },
      formGeneration: [
        { title: 'The site', text: 'The shrine of Imam Ali al-Hadi stands at the head of the site. The complex unfolds from it along a water axis.' },
        { title: 'Its four gates', text: 'The shrine has four gates, one on each side.' },
        { title: 'Four gates, four squares', text: 'Each gate is taken from the shrine and set down in the complex as a square.' },
        { title: 'Four plazas, four uses', text: 'Each square opens a part of the complex: education, culture, hotel and medical support, entertainment and dining.' },
        { title: 'One connected route', text: 'The axis and the arcaded routes tie the four plazas back to the shrine.' },
      ],
      programmeDiagram: {
        title: 'Four gates programme diagram',
        desc: 'The shrine of Imam Ali al-Hadi stands at the head of the site. A central axis leads from it to four open plazas, one for each of its gates: education and culture on the upper level, hotel and medical support and entertainment and dining below. The diagram is conceptual and not to scale.',
        caption: 'Conceptual programme / Not to scale',
        labels: {
          hotel: ['HOTEL +', 'MEDICAL'],
          entertainment: ['ENTERTAINMENT'],
          shrine: ['SHRINE OF', 'IMAM AL-HADI'],
          culture: ['CULTURE'],
          education: ['EDUCATION'],
        },
      },
      programme: [
        { title: 'Hotel + Medical Support', text: 'Visitor accommodation and associated medical services.' },
        { title: 'Entertainment + Dining', text: 'Leisure spaces and restaurant activity.' },
        { title: 'Education', text: 'Spaces for learning and educational activity.' },
        { title: 'Culture', text: 'Spaces for cultural activities.' },
      ],
      captions: {
        '01': { title: 'Open Ground', text: 'Freestanding gate forms mark landscaped courts, giving the open spaces a clear rhythm of arrival and gathering.' },
        '02': { title: 'The Shared Courtyard', text: 'A pavilion of pointed arches anchors the courtyard, framed by arcades, palm planting and shaded edges.' },
        '03': { title: 'Framing the Landmark', text: 'Repeated pointed arches frame the route towards the faceted landmark, connecting architectural rhythm with movement through the complex.' },
        '04': { title: 'Shaded Connections', text: 'Palm planting and repeated arches create a shaded sequence between building edges and shared outdoor spaces.' },
        '05': { title: 'Water and Pause', text: 'A linear water channel, planted pergolas and seating introduce places to rest along the pedestrian route.' },
      },
    },
    ar: {
      title: 'مجمع البوابات الأربع الثقافي',
      year: '2025',
      location: 'العراق',
      type: 'مجمع ثقافي إسلامي / متعدد الاستعمالات',
      summary: 'تتحوّل بوابات مرقد الإمام علي الهادي الأربع إلى أربع ساحات مفتوحة، تفتح كل منها طريقًا واضحًا إلى جزء مختلف من المجمّع الثقافي الإسلامي.',
      concept: {
        title: 'أربع بوابات. أربع ساحات.',
        text: [
          'يبدأ المفهوم من البوابات الأربع لمرقد الإمام علي الهادي، في رأس الموقع. تُؤخذ كل بوابة وتُوضع في المجمّع ساحةً مفتوحة، فتصنع أربع نقاط وصول وطريقًا واضحًا إلى جزء متميّز من المجمّع.',
          'تربط الساحات بين الفندق والدعم الطبي، والترفيه والمطاعم، والتعليم، والأنشطة الثقافية. وتجمع الممرات المقوّسة والباحات المشجّرة هذه الفروع في فضاء عام متصل.',
        ],
      },
      formGeneration: [
        { title: 'الموقع', text: 'يقف مرقد الإمام علي الهادي في رأس الموقع، ومنه ينفتح المجمّع على محور مائي.' },
        { title: 'بواباته الأربع', text: 'للمرقد أربع بوابات، على كل جانب بوابة.' },
        { title: 'أربع بوابات، أربع مربعات', text: 'تُؤخذ كل بوابة من المرقد وتُوضع في المجمّع مربعًا.' },
        { title: 'أربع ساحات، أربعة استعمالات', text: 'يفتح كل مربع جزءًا من المجمّع: التعليم، الثقافة، الفندق والدعم الطبي، الترفيه والمطاعم.' },
        { title: 'مسار واحد متصل', text: 'يربط المحور والممرات المقوّسة الساحات الأربع بالمرقد.' },
      ],
      programmeDiagram: {
        title: 'مخطط برنامج البوابات الأربع',
        desc: 'مرقد الإمام علي الهادي في رأس الموقع. يقود منه محور مركزي إلى أربع ساحات مفتوحة، ساحة لكل بوابة من بواباته: التعليم والثقافة في الأعلى، والفندق والدعم الطبي والترفيه والمطاعم في الأسفل. المخطط تصوّري وغير مرسوم بمقياس.',
        caption: 'برنامج تصوّري / غير مرسوم بمقياس',
        labels: {
          hotel: ['الفندق', 'والدعم الطبي'],
          entertainment: ['الترفيه', 'والمطاعم'],
          shrine: ['مرقد', 'الإمام الهادي'],
          culture: ['الثقافة'],
          education: ['التعليم'],
        },
      },
      programme: [
        { title: 'الفندق + الدعم الطبي', text: 'إقامة الزوّار والخدمات الطبية المرتبطة بها.' },
        { title: 'الترفيه + المطاعم', text: 'فضاءات الترفيه والنشاط المطعمي.' },
        { title: 'التعليم', text: 'فضاءات التعلّم والنشاط التعليمي.' },
        { title: 'الثقافة', text: 'فضاءات للأنشطة الثقافية.' },
      ],
      captions: {
        '01': { title: 'أرض مفتوحة', text: 'تحدّد أشكال بوابات قائمة بذاتها باحات مشجّرة، فتمنح الفضاءات المفتوحة إيقاعًا واضحًا للوصول والتجمّع.' },
        '02': { title: 'الباحة المشتركة', text: 'يرسو في الباحة جناح من العقود المدبّبة، تحيط به الأروقة وأشجار النخيل والأطراف المظلّلة.' },
        '03': { title: 'تأطير المَعلم', text: 'تؤطّر العقود المدبّبة المتكرّرة الطريق نحو المَعلم المضلّع، رابطةً الإيقاع المعماري بحركة التنقّل في المجمّع.' },
        '04': { title: 'وصلات مظلّلة', text: 'يصنع غرس النخيل والعقود المتكرّرة تتابعًا مظلّلًا بين حواف المباني والفضاءات الخارجية المشتركة.' },
        '05': { title: 'الماء والتوقّف', text: 'تقدّم قناة مائية خطية وبرغولات مزروعة ومقاعد أماكنَ للاستراحة على طول مسار المشاة.' },
      },
    },
  },
]


// ── PRODUCTS  (the second WORKS category: design objects — furniture, lamps, a podium …) ─────────
// Add a piece by adding one entry here and dropping its renders into src/assets/projects/<slug>/
// (01-…, 02-…; the cover is the file named in `coverFile`). A piece with a `model` gets a small
// 3D viewer sized to the object (public/assets/products/<slug>.glb). `form` picks the
// form-generation drawing, if the piece has one. The WORKS chooser shows the category once it has a piece.
const productData = [
  {
    slug: 'graduation-podium',
    coverFile: '01-front.jpg',
    model: 'assets/products/graduation-podium.glb',
    form: 'podium',
    en: {
      title: 'Graduation Podium',
      year: '2024',
      location: 'University of Samarra · College of Engineering',
      type: 'Product Design · Graduation Podium',
      format: 'Design Object · 3D Model',
      summary:
        "A graduation podium for the University of Samarra's College of Engineering. It takes the idea of stepping from Al-Malwiya and its profile from a pointed arch.",
      description: [
        'The podium takes one idea from Al-Malwiya: stepping, the way the form climbs in tiers. Its profile comes from a pointed arch.',
        'The arch is cut in half along its axis, and each half is given the stepping. Mirrored, the stepped halves open outward as two wings, and a stepped arch stands between them on a low base.',
      ],
      concept: {
        title: 'From the Malwiya to the podium',
        text: [
          'Al-Malwiya climbs in a spiral of tiers. Only its stepping is taken, not its shape.',
          'The arch is divided in half, each half steps down like the tiers, and together they become the wings and the centre of the podium.',
        ],
      },
      formGeneration: [
        { title: 'Al-Malwiya', text: 'The spiral minaret of Samarra: it climbs in tiers.' },
        { title: 'Its stepping', text: 'Only the stepping is taken: seen from the front, its profile steps down tier by tier.' },
        { title: 'The arch', text: 'The profile comes from a pointed gateway arch.' },
        { title: 'Half of the arch', text: 'The arch is cut in half along its axis.' },
        { title: 'Stepping', text: 'Each half takes the steps of the Malwiya.' },
        { title: 'The wings', text: 'Mirrored, the stepped halves open outward.' },
        { title: 'The podium', text: 'A low base joins the wings and the central arch.' },
      ],
      captions: { '01': 'Front', '02': 'Three-quarter', '03': 'From above' },
    },
    ar: {
      title: 'منصة التخرج',
      year: '2024',
      location: 'جامعة سامراء · كلية الهندسة',
      type: 'تصميم منتج · منصة تخرّج',
      format: 'قطعة تصميمية · نموذج ثلاثي الأبعاد',
      summary: 'منصة تخرّج لكلية الهندسة في جامعة سامراء. تأخذ فكرة التدرّج من الملوية، وصورتها من قوس مدبّب.',
      description: [
        'تأخذ المنصة من الملوية فكرة واحدة: التدرّج، أي صعود الشكل على طبقات. أما صورتها فمن قوس مدبّب.',
        'يُقسم القوس إلى نصفين على محوره، ويُعطى كل نصف التدرّج. وبالانعكاس ينفتح النصفان المتدرّجان إلى الخارج كجناحين، ويقف بينهما قوس متدرّج فوق قاعدة منخفضة.',
      ],
      concept: {
        title: 'من الملوية إلى المنصة',
        text: [
          'تصعد الملوية بحلزون من الطبقات. المأخوذ منها التدرّج فقط، لا شكلها.',
          'يُقسم القوس إلى نصفين، وينزل كل نصف على درجات مثل الطبقات، ومعًا يصيران جناحي المنصة ووسطها.',
        ],
      },
      formGeneration: [
        { title: 'الملوية', text: 'مئذنة سامراء الحلزونية: تصعد على طبقات.' },
        { title: 'تدرّجها', text: 'يؤخذ التدرّج وحده: من الواجهة يهبط قطاعها درجةً بعد درجة.' },
        { title: 'القوس', text: 'الصورة من قوس بوابة مدبّب.' },
        { title: 'نصف القوس', text: 'يُقسم القوس إلى نصفين على محوره.' },
        { title: 'التدرّج', text: 'يأخذ كل نصف درجات الملوية.' },
        { title: 'الجناحان', text: 'بالانعكاس ينفتح النصفان المتدرّجان إلى الخارج.' },
        { title: 'المنصة', text: 'قاعدة منخفضة تجمع الجناحين والقوس الأوسط.' },
      ],
      captions: { '01': 'من الأمام', '02': 'منظور جانبي', '03': 'من الأعلى' },
    },
  },
]

// ── WORKS categories: the chooser page and the headings of the lists ──────────
// `kind: 'project'` categories open the cinematic project pages; `kind: 'piece'` categories open the
// product pages (a 3D object, if the piece has a model). A category is shown only while it has an
// entry: give a project (projectData) or a piece (productData) a `category: '<slug>'` and it appears.
const categoryDefs = [
  { slug: 'architecture', kind: 'project' },
  { slug: 'landscape', kind: 'project' },
  { slug: 'products', kind: 'piece' },
]
const categoryText = {
  en: {
    architecture: { title: 'Architecture', text: 'Buildings, landscapes and public space.', one: 'project', many: 'projects' },
    landscape: { title: 'Landscape', text: 'Open ground, water and planting.', one: 'project', many: 'projects' },
    products: { title: 'Product', text: 'Design objects: furniture, lamps and pieces made to be handled.', one: 'piece', many: 'pieces' },
  },
  ar: {
    architecture: { title: 'العمارة', text: 'مبانٍ ومشاهد طبيعية وفضاءات عامة.', one: 'مشروع واحد', two: 'مشروعان', many: 'مشاريع' },
    landscape: { title: 'المشهد الطبيعي', text: 'أرض مفتوحة وماء ونباتات.', one: 'مشروع واحد', two: 'مشروعان', many: 'مشاريع' },
    products: { title: 'المنتج', text: 'قطع تصميمية: أثاث وإضاءة وأعمال تُلمس وتُستعمل.', one: 'قطعة واحدة', two: 'قطعتان', many: 'قطع' },
  },
}

function buildProjects(lang) {
  return projectData.map((p, i) => {
    const text = p[lang]
    const is3d = Boolean(p.scene)
    const imgs = projectImages(p.slug, text.captions, { coverFile: p.coverFile, keepCoverInGallery: is3d || Boolean(p.coverInGallery) })
    return {
      slug: p.slug,
      category: p.category || 'architecture',
      scene: p.scene,
      form: p.form,
      rhythm: p.rhythm,
      focus: p.focus,
      placeholder: p.placeholder,
      ...text,
      index: i,
      number: String(i + 1).padStart(2, '0'),
      cover: imgs.cover,
      logo: imgs.logo,
      gallery: imgs.gallery,
      hasImages: imgs.count > 0,
    }
  })
}


function buildProducts(lang) {
  return productData.map((p, i) => {
    const text = p[lang]
    const imgs = projectImages(p.slug, text.captions, { coverFile: p.coverFile, keepCoverInGallery: true })
    return {
      slug: p.slug,
      category: p.category || 'products',
      form: p.form,
      ...text,
      index: i,
      cover: imgs.cover,
      model: p.model ? (__SINGLE__ ? 'single' : import.meta.env.BASE_URL + p.model) : null,
      gallery: imgs.gallery,
      hasImages: imgs.count > 0,
    }
  })
}

function buildCategories(lang, projects, products) {
  const t = categoryText[lang]
  const count = (n, c) =>
    lang === 'ar'
      ? n === 1
        ? c.one
        : n === 2
          ? c.two
          : `${n} ${c.many}`
      : `${n} ${n === 1 ? c.one : c.many}`
  return categoryDefs
    .map((d) => {
      const own = d.kind === 'project' ? projects : products
      const items = own
        .filter((i) => i.category === d.slug)
        .map((i) => ({ slug: i.slug, title: i.title, path: d.kind === 'project' ? `/works/${i.slug}` : `/works/piece/${i.slug}`, cover: i.cover }))
      return { ...d, items, text: t[d.slug].text, title: t[d.slug].title, path: `/works/${d.slug}`, count: items.length, countLabel: count(items.length, t[d.slug]), cover: items[0]?.cover || null }
    })
    .filter((c) => c.count > 0)
}

const CONTENT = {}
for (const lang of ['en', 'ar']) {
  const projects = buildProjects(lang)
  const products = buildProducts(lang)
  CONTENT[lang] = {
    lang,
    intro: introText[lang],
    profile: buildProfile(lang),
    projects,
    products,
    categories: buildCategories(lang, projects, products),
    findProject: (slug) => projects.find((p) => p.slug === slug),
    findProduct: (slug) => products.find((p) => p.slug === slug),
  }
}

// The content for a language ('en' is the fallback).
export const getContent = (lang) => CONTENT[lang] || CONTENT.en

// Language-independent lookups (the scene a project uses, …) — English record.
export const projects = CONTENT.en.projects
export const findProject = CONTENT.en.findProject
export const findProduct = CONTENT.en.findProduct
