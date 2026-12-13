# مكان دمج المشهد اللايف في اللوحة (جاهز، مش منشور)

## فين
`dash.html` → `#tab-overview` → أول عنصر: `<section id="liveScene" hidden>` وفيه `#liveSceneMount`.

## إزاي المشهد يتوصّل
1. حط كود المشهد جوّه `#liveSceneMount` (canvas أو iframe أو div).
2. شيل `hidden` من `#liveScene`.
3. المشهد ميعملش fetch لوحده — الحالة جاهزة من `window.MouLive`:
   - `window.MouLive.get()` → آخر حالة.
   - `window.MouLive.subscribe(function(state){...})` → بيتنادى أول ما توصل الحالة وكل ما تتغيّر.
   - أو اسمع `window.addEventListener('mou-live', e => ...)`.
4. شكل الحالة:
   `{ ok, ts, desks:[{k,name,state,n,doing}] }`
   `state` ∈ `working | waiting | done | off`
   ترتيب المكاتب ثابت: `script, ideas, publish, channels, library, follow`
   (السكريبت، الأفكار، النشر، القنوات، المكتبة، المتابعة).
5. الـpolling كل ١٠ ثواني وبيقف لما التاب في الخلفية — جوّه `MouLive`، مش في المشهد.

## ملاحظات
- `/api/live` محمي بالجلسة ومسموح لأصل `mou-creator-hub.surge.sh` فقط.
- السطرين `#liveSceneNow` و`#liveSceneSum` بيتحدّثوا تلقائيًا من `MouLive` (مين شغال دلوقتي + العدّ).
- نسخة قبل التعديل: `dash.pre-live.html`.
