/* شرائح أرقام المحتوى: مشاهدات · لايكات · تعليقات.
   أي رقم مش راجع من المصدر بيظهر «—» — مفيش صفر مكان رقم ناقص، ومفيش رقم مكتوب بالإيد. */
(function (root) {
  'use strict';
  var NA = '—';
  var I = {
    views: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.3 12S5.7 5.9 12 5.9 21.7 12 21.7 12 18.3 18.1 12 18.1 2.3 12 2.3 12z"/><circle cx="12" cy="12" r="2.7"/></svg>',
    likes: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20.7 8.7a4.9 4.9 0 0 0-8.7-3.2 4.9 4.9 0 0 0-8.7 3.2c0 4 6.4 8 8.7 9.8 2.3-1.8 8.7-5.8 8.7-9.8z"/></svg>',
    comments: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 11.6a8.4 8.4 0 0 1-9 8.4 9.5 9.5 0 0 1-3.7-.9L3 21l1.9-4.9A8.2 8.2 0 0 1 3.6 11.6a8.4 8.4 0 0 1 8.4-8.4h.5A8.4 8.4 0 0 1 21 11.2z"/></svg>'
  };
  var LABEL = { views: 'مشاهدات', likes: 'لايكات', comments: 'تعليقات' };

  function num(v) {
    if (v === null || v === undefined || v === '') return NA;
    var n = Number(v);
    return isFinite(n) ? n.toLocaleString('en-US') : NA;
  }

  function chip(k, v) {
    var text = num(v);
    var dash = (text === NA) ? ' dash' : '';
    return '<span class="sstat"><span class="sstat-i">' + I[k] + '</span>' +
      '<span class="sstat-l">' + LABEL[k] + '</span>' +
      '<b class="' + dash.trim() + '"><bdi dir="ltr">' + text + '</bdi></b></span>';
  }

  function html(s) {
    s = s || {};
    return '<div class="sstats">' + chip('views', s.views) + chip('likes', s.likes) + chip('comments', s.comments) + '</div>';
  }

  root.StatChips = { html: html, num: num };
})(window);
