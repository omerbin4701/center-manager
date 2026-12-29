/* nav.js — شريط التنقل + ترويسة السنتر */
(function () {
  var PAGES = [
    { href: 'index.html', label: 'الرئيسية', id: 'home' },
    { href: 'students.html', label: 'الطلاب', id: 'students' },
    { href: 'groups.html', label: 'المجموعات', id: 'groups' },
    { href: 'scan.html', label: 'الحضور', id: 'scan' },
    { href: 'homework.html', label: 'الواجب', id: 'homework' },
    { href: 'exams.html', label: 'الامتحانات', id: 'exams' },
    { href: 'followup.html', label: 'المتابعة', id: 'followup' },
    { href: 'student-report.html', label: 'تقرير طالب', id: 'sreport' },
    { href: 'money.html', label: 'الفلوس', id: 'money' },
    { href: 'reports.html', label: 'التقارير', id: 'reports' },
    { href: 'settings.html', label: 'الإعدادات', id: 'settings' }
  ];
  function current() {
    var f = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    return f === '' ? 'index.html' : f;
  }
  function buildNav() {
    var cur = current();
    var app = document.querySelector('.app');
    if (!app) return;
    /* شريط واحد بس: نستخدم الموجود بدل ما نضيف جديد كل مرة، ونشيل أي نسخ متكررة */
    var found = document.querySelectorAll('nav.topnav');
    var nav = found[0];
    for (var i = 1; i < found.length; i++) {
      if (found[i].parentNode) found[i].parentNode.removeChild(found[i]);
    }
    if (!nav) {
      nav = document.createElement('nav');
      nav.className = 'topnav';
      app.insertBefore(nav, app.firstChild);
    }
    if (nav.getAttribute('data-cur') === cur) return;
    nav.setAttribute('data-cur', cur);
    nav.innerHTML = PAGES.map(function (p) {
      var on = (p.href === cur) ? ' class="on"' : '';
      return '<a href="' + p.href + '"' + on + '>' + p.label + '</a>';
    }).join('');
  }
  function settings() {
    var c = window.C && C.cacheGet();
    return (c && c.data && c.data.settings) || {};
  }
  function buildHeader() {
    var host = document.querySelector('[data-centerbar]');
    if (!host) return;
    var s = settings();
    host.className = 'centerbar';
    host.innerHTML =
      '<div class="cb-line">' + C.esc(s.center_line1 || '') + '</div>' +
      '<div class="cb-name">' + C.esc(s.center_name || 'سنتر الدروس الخصوصية') + '</div>' +
      '<div class="cb-desc">' + C.esc(s.center_line2 || 'إدارة الطلاب والحضور والاشتراكات') + '</div>' +
      '<span class="cb-gold"></span>';
  }
  function paint() { buildNav(); buildHeader(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint);
  else paint();
  window.Nav = { paint: paint, settings: settings };
})();
