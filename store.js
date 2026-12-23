/* store.js — الحالة المحلية (أوفلاين-أولًا) والعمليات */
(function () {
  var K_ATT = 'ctr_att_v1';

  function blank() { return { settings: {}, groups: [], students: [] }; }
  function data() {
    var c = window.C && C.cacheGet();
    var d = (c && c.data) || blank();
    if (!d.settings) d.settings = {};
    if (!d.groups) d.groups = [];
    if (!d.students) d.students = [];
    return d;
  }
  function save(d) { C.cacheSet(d); }

  /* ---------- قراءات ---------- */
  function groups(activeOnly) {
    var g = data().groups.slice();
    if (activeOnly) g = g.filter(function (x) { return String(x.active) !== '0'; });
    g.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
    return g;
  }
  function groupById(id) {
    var g = data().groups;
    for (var i = 0; i < g.length; i++) if (String(g[i].id) === String(id)) return g[i];
    return null;
  }
  function students(groupId) {
    var s = data().students.filter(function (x) { return String(x.active) !== '0'; });
    if (groupId) s = s.filter(function (x) { return String(x.group_id) === String(groupId); });
    s.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
    return s;
  }
  function studentById(id) {
    var s = data().students;
    for (var i = 0; i < s.length; i++) if (String(s[i].id) === String(id)) return s[i];
    return null;
  }
  function studentByCode(code) {
    var s = data().students;
    code = String(code || '').trim();
    for (var i = 0; i < s.length; i++) if (String(s[i].code).trim() === code) return s[i];
    return null;
  }
  function settings() { return data().settings || {}; }

  function newId(prefix) {
    return prefix + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase();
  }

  /* ---------- كتابات (محلي فورًا + مزامنة) ---------- */
  function upsertGroup(g, done) {
    var d = data();
    if (!g.id) { g.id = newId('GRP'); g.created_at = new Date().toISOString(); g.active = 1; }
    var found = false;
    for (var i = 0; i < d.groups.length; i++) if (String(d.groups[i].id) === String(g.id)) { d.groups[i] = Object.assign({}, d.groups[i], g); found = true; }
    if (!found) d.groups.push(g);
    save(d);
    C.send('saveGroup', { group: g }).then(done || function () {});
    return g;
  }

  function deleteGroup(id) {
    var d = data();
    d.groups = d.groups.filter(function (g) { return String(g.id) !== String(id); });
    d.students.forEach(function (s) { if (String(s.group_id) === String(id)) s.group_id = ''; });
    save(d);
    return C.send('deleteGroup', { id: id });
  }

  function upsertStudent(s, done) {
    var d = data();
    if (!s.id) {
      s.id = newId('STU');
      s.created_at = new Date().toISOString();
      s.active = 1;
      if (!s.code) s.code = nextCode();
    }
    var found = false;
    for (var i = 0; i < d.students.length; i++) if (String(d.students[i].id) === String(s.id)) { d.students[i] = Object.assign({}, d.students[i], s); found = true; }
    if (!found) d.students.push(s);
    save(d);
    C.send('saveStudent', { student: s }).then(done || function () {});
    return s;
  }

  function deleteStudent(id) {
    var d = data();
    d.students = d.students.filter(function (s) { return String(s.id) !== String(id); });
    save(d);
    return C.send('deleteStudent', { id: id });
  }

  function nextCode() {
    var max = 1000, all = data().students;
    for (var i = 0; i < all.length; i++) {
      var n = parseInt(String(all[i].code), 10);
      if (!isNaN(n) && n > max) max = n;
    }
    return String(max + 1);
  }

  function codeTaken(code, exceptId) {
    var all = data().students;
    for (var i = 0; i < all.length; i++) {
      if (String(all[i].id) === String(exceptId)) continue;
      if (String(all[i].code).trim() === String(code).trim()) return all[i];
    }
    return null;
  }

  function importStudents(rows, done) {
    /* استيراد محلي فوري: الطلاب والمجموعات الجديدة تظهر على طول */
    var d = data(), added = 0, updated = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], name = String(r.name || '').trim();
      if (!name) continue;
      var gname = String(r.group || '').trim(), gid = '';
      if (gname) {
        var g = null;
        for (var j = 0; j < d.groups.length; j++) if (String(d.groups[j].name).trim() === gname) g = d.groups[j];
        if (!g) {
          g = { id: newId('GRP'), name: gname, subject: '', teacher: '', days: '', time: '', duration: 90, room: '', monthly_fee: 0, session_fee: 0, capacity: 30, active: 1, created_at: new Date().toISOString() };
          d.groups.push(g);
        }
        gid = g.id;
      }
      var code = String(r.code || '').trim();
      var ex = null;
      for (var k = 0; k < d.students.length; k++) {
        if (code && String(d.students[k].code).trim() === code) { ex = d.students[k]; break; }
        if (!code && String(d.students[k].name).trim() === name) { ex = d.students[k]; break; }
      }
      if (ex) {
        ex.name = name;
        if (gid) ex.group_id = gid;
        if (r.parent_phone) ex.parent_phone = String(r.parent_phone);
        updated++;
      } else {
        d.students.push({
          id: newId('STU'), code: code || nextCode(), name: name, group_id: gid,
          parent_phone: String(r.parent_phone || ''), student_phone: '', fee_mode: 'monthly',
          monthly_fee: '', session_fee: '', discount: 0, notes: '', active: 1, demo: 0,
          created_at: new Date().toISOString()
        });
        added++;
      }
    }
    save(d);
    /* للسيرفر على دفعات ١٥ عشان طول الرابط */
    var chunk = [];
    for (var c = 0; c < rows.length; c += 15) {
      chunk = rows.slice(c, c + 15);
      C.send('importStudents', { rows: chunk });
    }
    if (done) done({ added: added, updated: updated });
    return { added: added, updated: updated };
  }

  function saveSettings(patch) {
    var d = data();
    d.settings = Object.assign({}, d.settings, patch);
    save(d);
    return C.send('saveSettings', { settings: patch });
  }

  /* ---------- الحضور ---------- */
  function attAll() { try { return JSON.parse(localStorage.getItem(K_ATT) || '{}') || {}; } catch (e) { return {}; } }
  function attKey(date, gid, slot) { return date + '|' + gid + '|' + (slot || ''); }
  function attGet(date, gid, slot) {
    var all = attAll(), k = attKey(date, gid, slot);
    return all[k] || {};
  }
  function attSet(date, gid, slot, map) {
    var all = attAll();
    all[attKey(date, gid, slot)] = map;
    try { localStorage.setItem(K_ATT, JSON.stringify(all)); } catch (e) {}
  }
  function attMerge(date, gid, slot, serverRows) {
    var m = attGet(date, gid, slot), srv = {};
    for (var i = 0; i < serverRows.length; i++) {
      var r = serverRows[i];
      srv[String(r.student_id)] = { status: r.status, note: r.note || '', at: r.recorded_at || '' };
    }
    for (var k in m) if (!srv[k]) srv[k] = m[k]; /* اللي لسه ما اتزامنش يفضل */
    attSet(date, gid, slot, srv);
    return srv;
  }
  function attMark(date, gid, slot, student, status, note) {
    var m = attGet(date, gid, slot);
    var prev = m[String(student.id)];
    m[String(student.id)] = { status: status, note: note || '', at: new Date().toISOString() };
    attSet(date, gid, slot, m);
    C.send('mark', {
      date: date, group_id: gid, slot: slot, student_id: student.id,
      code: student.code, status: status, note: note || ''
    });
    return prev;
  }

  /* ---------- إحصاءات ---------- */
  function todayStats() {
    var today = C.todayISO();
    var d = data();
    var gs = d.groups.filter(function (g) { return String(g.active) !== '0'; });
    var sts = d.students.filter(function (s) { return String(s.active) !== '0'; });
    var present = 0, absent = 0, late = 0, marked = 0;
    gs.forEach(function (g) {
      var m = attGet(today, g.id, g.time || '');
      for (var k in m) {
        marked++;
        if (m[k].status === 'present') present++;
        else if (m[k].status === 'late') late++;
        else if (m[k].status === 'absent') absent++;
      }
    });
    return { students: sts.length, groups: gs.length, present: present, late: late, absent: absent, marked: marked };
  }

  window.S = {
    data: data, save: save, refreshData: function () { return C.refresh().then(function (r) { return r; }); },
    groups: groups, groupById: groupById, students: students, studentById: studentById,
    studentByCode: studentByCode, settings: settings, newId: newId, nextCode: nextCode, codeTaken: codeTaken,
    upsertGroup: upsertGroup, deleteGroup: deleteGroup, upsertStudent: upsertStudent,
    deleteStudent: deleteStudent, importStudents: importStudents, saveSettings: saveSettings,
    attGet: attGet, attSet: attSet, attMerge: attMerge, attMark: attMark, todayStats: todayStats
  };
})();
