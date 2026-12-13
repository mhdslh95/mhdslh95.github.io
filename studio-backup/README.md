# نسخة احتياطية — قسم الاستوديو (اتشال 10/12/2026 19:33 القاهرة)

اتشال بأمر مو: «امسح الاستوديو».

الملفات:
- studio-page.html  = الصفحة `<section class="h-view" id="hv-studio">` زي ما كانت بالحرف.
- products-page.html = صفحة «المنتجات» `<section class="h-view" id="hv-products">` (مسار الإنتاج جوه الاستوديو، وكل كروتها روابط للاستوديو، ومحدش كان بيوصلها غير من الاستوديو).

اللي اتشال من index.html:
1. زرار `data-view="studio" data-pg="studio"` من `.h-nav` (القايمة الجانبية).
2. الصفحتين hv-studio و hv-products بالكامل.
3. زرار «استوديو المحتوى» من قايمة «المزيد» (`data-view="studio"`).
4. تبويب «الاستوديو» من البار السفلي (`main=[...]` + الفرع `if(k==='studio'){ go('montage') ... }`).
5. `PAGE_LABEL.studio` و`PARENT.ideas='studio'` و`PARENT.products='studio'`.

اللي متغيّرش: تطبيق الاستوديو الخارجي https://tiktok-numbers.surge.sh/studio/ نفسه، ولا أي بيانات أو سكريبتات على الوركر.

للرجوع: حط الصفحتين مكانهم جوه `<div class="h-shell">` مع باقي `<section class="h-view">`، وارجّع الزرار في `.h-nav` وقايمة المزيد والبار السفلي (خد الكود من index.pre-studio-rm.html) وارجّع المفاتيح في PAGE_LABEL/PARENT، وغيّر عرض أزرار البار السفلي من 25% لـ16.666% لو رجّعت 5 أو 6 تبويبات.
