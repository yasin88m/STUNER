/* Dedicated multi-school teacher workspace for STUNER. All reads respect Supabase RLS. */
(function(){
"use strict";
const state={client:null,user:null,root:null,members:[],schools:[],classes:[],links:[],students:[],assignments:[],views:[],submissions:[],grades:[],gradeImportRows:[],inboxNotifications:[],submissionsInitialized:false,submissionChangesDetected:false,pollTimer:null,page:"home",joinNote:"",onMembershipsChanged:null,menu:false,schoolId:"",classId:"",busy:false,flashMessage:"",flashType:"",backInstalled:false,homeMenu:false};
const esc=x=>String(x??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[a]));
const icon=n=>'<i data-lucide="'+n+'"></i>';
const schoolName=id=>state.schools.find(x=>x.school_id===id)?.schools?.name||"مدرسه";
const granted=()=>state.classes.filter(c=>state.links.some(l=>l.school_id===c.school_id&&l.class_id===c.id&&l.teacher_id===state.user.id));
const schoolClasses=id=>granted().filter(c=>c.school_id===id);
const schoolStudents=id=>state.students.filter(s=>s.school_id===id&&schoolClasses(id).some(c=>c.id===s.class_id));
const countWork=id=>state.assignments.filter(a=>a.school_id===id).length;
const activeSchool=()=>state.schools.find(s=>s.school_id===state.schoolId)||state.schools[0];
const displaySchool=id=>esc(schoolName(id));
function teacherSnapshot(){return {stunerTeacher:true,page:state.page,schoolId:state.schoolId,classId:state.classId};}
function pushTeacherSnapshot(){try{history.pushState(teacherSnapshot(),"",location.href)}catch{}}
function installTeacherBack(){if(state.backInstalled)return;state.backInstalled=true;try{history.replaceState(teacherSnapshot(),"",location.href)}catch{}window.addEventListener("popstate",event=>{if(!state.root||!state.root.isConnected)return;if(event.state?.stunerTeacher){state.page=event.state.page||"home";state.schoolId=state.schools.some(x=>x.school_id===event.state.schoolId)?event.state.schoolId:state.schools[0]?.school_id||"";state.classId=event.state.classId||"";state.menu=false;state.homeMenu=false;render();if(state.page==="home"&&!state.classId){try{history.pushState(teacherSnapshot(),"",location.href)}catch{}}}else{state.page="home";state.classId="";state.menu=false;state.homeMenu=false;render();try{history.pushState(teacherSnapshot(),"",location.href)}catch{}}});}
const nav=[
 ["home","داشبورد","layout-dashboard"],
 ["create-task","ثبت تکلیف","clipboard-check"],
 ["create-exam","ثبت امتحان","graduation-cap"],
 ["create-project","ثبت پروژه","file-text"],
 ["work","فعالیت‌های ثبت‌شده","notebook-tabs"],
 ["grades","ثبت نمرات","award"],
 ["classes","کلاس‌های من","users-round"],
 ["schools","مدارس من","school"]
];
function schoolOptions(){
 return state.schools.map(s=>'<option value="'+esc(s.school_id)+'" '+(s.school_id===state.schoolId?"selected":"")+'>'+displaySchool(s.school_id)+'</option>').join("");
}
function gradeOptions(id){
 const grades=[...new Set(schoolClasses(id).map(c=>c.grade).filter(Boolean))];
 return grades.map(g=>'<option value="'+esc(g)+'">'+esc(g)+'</option>').join("");
}
function classChoices(id){
 const list=schoolClasses(id);
 return list.length?list.map(c=>'<label class="teacher-class-option"><input type="checkbox" name="class_ids" value="'+esc(c.id)+'"><span><strong>'+esc(c.name)+'</strong><small>پایه '+esc(c.grade)+' · '+state.students.filter(s=>s.class_id===c.id&&s.school_id===id).length+' دانش‌آموز</small></span></label>').join(""):'<p class="teacher-empty">برای این مدرسه کلاسی به شما اختصاص داده نشده است.</p>';
}
function studentChoices(id){
 const list=schoolStudents(id);
 return list.length?list.map(s=>'<label class="teacher-class-option"><input type="checkbox" name="student_ids" value="'+esc(s.user_id)+'"><span><strong>'+esc(s.display_name||"دانش‌آموز")+'</strong><small>'+esc(schoolClasses(id).find(c=>c.id===s.class_id)?.name||"کلاس نامشخص")+' · پایه '+esc(schoolClasses(id).find(c=>c.id===s.class_id)?.grade||"—")+'</small></span></label>').join(""):'<p class="teacher-empty">دانش‌آموزی در کلاس‌های اختصاص‌یافته ثبت نشده است.</p>';
}
function targetChoices(id,audience,grade){
 if(audience==="students")return studentChoices(id);
 if(audience==="classes")return classChoices(id);
 const list=schoolClasses(id).filter(c=>!grade||c.grade===grade);
 return list.length?'<p class="teacher-target-hint">همه دانش‌آموزان کلاس‌های پایه انتخاب‌شده تکلیف را دریافت می‌کنند.</p>'+list.map(c=>'<div class="teacher-class-option teacher-class-readonly"><span><strong>'+esc(c.name)+'</strong><small>پایه '+esc(c.grade)+' · '+state.students.filter(s=>s.class_id===c.id&&s.school_id===id).length+' دانش‌آموز</small></span></div>').join(""):'<p class="teacher-empty">کلاسی برای این پایه در دسترس نیست.</p>';
}
function home(){
 const schools=state.schools.length,classes=granted().length,students=new Set(state.students.filter(s=>granted().some(c=>c.id===s.class_id)).map(s=>s.user_id)).size;
 const quickLaunch='<section class="quick-launch-dock portal-quick-launch" aria-label="دسترسی سریع معلم">'+
  '<button type="button" class="quick-launch-tile is-primary" data-teacher-page="create-task"><span class="quick-launch-icon">'+icon("clipboard-check")+'</span><strong>ثبت تکلیف</strong><small>ارسال تکلیف جدید</small></button>'+
  '<button type="button" class="quick-launch-tile" data-teacher-page="create-exam"><span class="quick-launch-icon">'+icon("graduation-cap")+'</span><strong>ثبت امتحان</strong><small>زمان‌بندی آزمون</small></button>'+
  '<button type="button" class="quick-launch-tile" data-teacher-page="create-project"><span class="quick-launch-icon">'+icon("file-text")+'</span><strong>ثبت پروژه</strong><small>تحویل فایل پروژه</small></button>'+
  '<button type="button" class="quick-launch-tile" data-teacher-page="grades"><span class="quick-launch-icon">'+icon("award")+'</span><strong>ثبت نمرات</strong><small>دستی یا اکسل</small></button>'+
  '<button type="button" class="quick-launch-tile" data-teacher-page="work"><span class="quick-launch-icon">'+icon("notebook-tabs")+'</span><strong>فعالیت‌های من</strong><small>'+state.assignments.length+' مورد ثبت‌شده</small></button>'+
  '<button type="button" class="quick-launch-tile" data-teacher-page="classes"><span class="quick-launch-icon">'+icon("users-round")+'</span><strong>کلاس‌های من</strong><small>'+classes+' کلاس فعال</small></button>'+
 '</section>';
 return '<section class="teacher-welcome"><div><span>'+icon("sparkles")+' فضای معلم</span><h2>مدیریت کلاس‌ها، ساده و منظم</h2><p>تکلیف‌ها، امتحان‌ها و پروژه‌ها را جداگانه و سریع ثبت و پیگیری کنید.</p></div><button data-teacher-page="create-task">'+icon("plus")+' ثبت تکلیف</button></section>'+
 quickLaunch+
 '<div class="teacher-stats"><div>'+icon("school")+'<span>مدارس</span><strong>'+schools+'</strong></div><div>'+icon("users-round")+'<span>کلاس‌های من</span><strong>'+classes+'</strong></div><div>'+icon("graduation-cap")+'<span>دانش‌آموزان</span><strong>'+students+'</strong></div></div>'+
 '<section class="portal-card"><div class="teacher-card-heading"><div><h2>مدارس محل تدریس</h2><p>برای مشاهده همه مدارس، وارد بخش مدارس من شوید.</p></div><button class="portal-secondary" data-teacher-page="schools">مشاهده همه '+icon("arrow-left")+'</button></div>'+
 '<div class="teacher-school-grid">'+state.schools.slice(0,4).map(s=>schoolCard(s)).join("")+'</div></section>'+
 '<section class="portal-card"><div class="teacher-card-heading"><div><h2>آخرین فعالیت‌ها</h2><p>تکالیف، امتحانات و پروژه‌های ثبت‌شده توسط شما</p></div><button class="portal-secondary" data-teacher-page="work">همه فعالیت‌ها</button></div>'+workRows(state.assignments.slice(0,4))+'</section>';
}

function gradePage(){
 const classes=schoolClasses(state.schoolId);
 const initialClass=classes[0]?.id||"";
 const studentCount=state.students.filter(s=>s.class_id===initialClass).length;
 return '<section class="portal-card teacher-grades-card"><div class="teacher-card-heading"><div><h2>'+icon("graduation-cap")+' دفتر ثبت نمرات</h2><p>ابتدا کلاس را انتخاب کن؛ سپس نمره‌ها را دستی یا با فایل اکسل وارد کن.</p></div><span class="portal-kind">'+classes.length+' کلاس</span></div>'+
 '<div class="teacher-grade-intro"><span class="teacher-grade-intro-icon">'+icon("clipboard-check")+'</span><div><strong>دفتر ثبت نمرات</strong><small>نمره‌ها از صفر تا ۲۰ ثبت می‌شوند؛ می‌توانی دستی وارد کنی یا از اکسل بخوانی.</small></div></div>'+
 '<form id="teacherGradesForm" class="portal-form teacher-grades-form"><section class="teacher-grade-section"><h3>'+icon("sliders-horizontal")+' مشخصات آزمون</h3><div class="teacher-fields-grid"><label>مدرسه<select id="teacherGradeSchool">'+schoolOptions()+'</select></label><label>کلاس<select name="class_id" id="teacherGradeClass">'+classes.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' · پایه '+esc(x.grade)+'</option>').join("")+'</select></label></div>'+
 '<div class="teacher-fields-grid"><label>درس<input name="subject" required maxlength="100" placeholder="مثلاً ریاضی"></label><label>عنوان آزمون<input name="title" maxlength="150" placeholder="مثلاً امتحان فصل اول"></label></div>'+
 '<div class="teacher-grade-date-panel"><div class="teacher-grade-date-heading"><span>'+icon("calendar-days")+' تاریخ امتحان</span><small>روز برگزاری آزمون را از تقویم شمسی انتخاب کن.</small></div>'+(window.STUNER_JALALI?.field("graded_on","تاریخ انتخاب‌شده",undefined,{shortcuts:false}) || '<label>تاریخ امتحان<input name="graded_on" type="date" value="'+new Date().toISOString().slice(0,10)+'" required></label>')+'</div>'+
 '</section><section class="teacher-grade-section teacher-grade-import"><div class="teacher-grade-import-copy"><h3>'+icon("file-spreadsheet")+' ورود نمرات با اکسل</h3><p>فایل را انتخاب کن؛ ابتدا اطلاعات آن را بررسی و اصلاح می‌کنی و بعد از تأیید ذخیره می‌شود.</p></div><label class="teacher-grade-file"><span>فایل اکسل کلاس (xlsx یا xls)</span><input id="teacherGradeExcel" type="file" accept=".xlsx,.xls"></label><button type="button" class="portal-secondary" data-teacher-import-grades>'+icon("scan-search")+' بررسی فایل اکسل</button><div id="teacherGradeImportReview" class="teacher-grade-import-review" hidden></div></section>'+
 '<section class="teacher-grade-section"><div class="teacher-grade-list-heading"><div><h3>'+icon("users-round")+' نمرات دانش‌آموزان</h3><p>نمره هر دانش‌آموز را در کادر مقابل نامش وارد کن.</p></div><span class="portal-kind">'+studentCount+' دانش‌آموز</span></div><label class="portal-menu-search teacher-list-search"><i data-lucide="search"></i><input type="search" data-teacher-search=".teacher-grade-row" data-empty-target="#teacherGradesEmpty" placeholder="جست‌وجوی نام دانش‌آموز..." autocomplete="off"></label><div id="teacherGradeRows">'+gradeRows(initialClass)+'<p id="teacherGradesEmpty" class="teacher-empty" hidden>دانش‌آموزی با این نام پیدا نشد.</p></div></section><div class="teacher-form-footer teacher-grade-footer"><p>فقط خانه‌های دارای نمره ذخیره می‌شوند. نمره می‌تواند اعشاری و با گام ۰٫۲۵ باشد.</p><button class="portal-primary" type="submit">'+icon("save")+' ذخیره نمرات</button></div><p id="teacherGradesMessage" class="portal-error" role="status" aria-live="polite"></p></form></section>';
}
function gradeRows(classId){
 const subject=String(state.root.querySelector('[name="subject"]')?.value||"").trim(),title=String(state.root.querySelector('[name="title"]')?.value||"").trim(),date=state.root.querySelector('[name="graded_on"]')?.value||"";
 return state.students.filter(s=>s.class_id===classId).map((s,index)=>{
  const old=state.grades.find(g=>g.student_id===s.user_id&&g.class_id===classId&&g.subject===subject&&g.title===title&&g.graded_on===date);
  return '<label class="teacher-grade-row"><span class="teacher-grade-index">'+(index+1)+'</span><span class="teacher-grade-avatar">'+esc((s.display_name||"؟").trim().charAt(0)||"؟")+'</span><span class="teacher-grade-student"><strong>'+esc(s.display_name||"دانش‌آموز")+'</strong><small>دانش‌آموز</small></span><span class="teacher-grade-input-wrap"><input type="number" name="grade_'+esc(s.user_id)+'" min="0" max="20" step="0.25" inputmode="decimal" placeholder="—" aria-label="نمره '+esc(s.display_name||"دانش‌آموز")+' از ۲۰" value="'+(old?esc(old.score):"")+'"><small>از ۲۰</small></span></label>';
 }).join("")||'<p class="teacher-empty">دانش‌آموزی در این کلاس نیست.</p>';
}
function gradeImportReview(){
 const rows=state.gradeImportRows,students=state.students.filter(s=>s.class_id===state.root.querySelector("#teacherGradeClass")?.value);
 if(!rows.length)return "";
 const options='<option value="">نادیده گرفتن این ردیف</option>'+students.map(s=>'<option value="'+esc(s.user_id)+'">'+esc(s.display_name||"دانش‌آموز")+'</option>').join("");
 return '<div class="teacher-grade-review-head"><div><strong>پیش‌نمایش نمرات اکسل</strong><small>'+rows.length+' ردیف خوانده شد؛ قبل از ذخیره نام دانش‌آموز و نمره را بررسی کن.</small></div><span class="portal-kind">'+rows.filter(r=>r.student_id&&r.score!==null).length+' ردیف آماده</span></div><div class="teacher-grade-review-table"><div class="teacher-grade-review-row teacher-grade-review-labels"><span>ردیف</span><span>نام در فایل / دانش‌آموز</span><span>نمره از ۲۰</span></div>'+rows.map((r,i)=>'<div class="teacher-grade-review-row"><span class="teacher-grade-review-index">'+(i+1)+'</span><div class="teacher-grade-review-student"><small>نام داخل فایل: '+esc(r.source_name||"—")+'</small><select aria-label="انتساب ردیف '+(i+1)+' به دانش‌آموز" data-import-student="'+i+'">'+options.replace('value="'+esc(r.student_id||"")+'"','value="'+esc(r.student_id||"")+'" selected')+'</select></div><label class="teacher-grade-review-score"><input type="number" min="0" max="20" step="0.25" inputmode="decimal" placeholder="—" value="'+(r.score===null?"":esc(r.score))+'" data-import-score="'+i+'"><small>از ۲۰</small></label></div>').join("")+'</div><div class="teacher-grade-review-actions"><small>ردیف‌های بدون دانش‌آموز یا نمره ذخیره نمی‌شوند.</small><button type="button" class="portal-primary" data-teacher-save-import>'+icon("save")+' تأیید و ذخیره نمرات</button></div>';
}
function schoolCard(s){
 const id=s.school_id;
 return '<button class="teacher-school-card" data-teacher-school="'+esc(id)+'"><span class="teacher-school-icon">'+icon("school")+'</span><strong>'+displaySchool(id)+'</strong><small>'+esc(schoolClasses(id).length)+' کلاس · '+esc(schoolStudents(id).length)+' دانش‌آموز</small><span>مشاهده کلاس‌ها '+icon("arrow-left")+'</span></button>';
}
function schoolsPage(){
 return '<section class="portal-card"><div class="teacher-card-heading"><div><h2>مدارس من</h2><p>همه مدارسی که با همین حساب معلم در آن‌ها تدریس می‌کنید.</p></div><span class="portal-kind">'+state.schools.length+' مدرسه</span></div><label class="portal-menu-search teacher-list-search"><i data-lucide="search"></i><input type="search" data-teacher-search=".teacher-school-card" data-empty-target="#teacherSchoolsEmpty" placeholder="جست‌وجوی نام مدرسه..." autocomplete="off"></label><div class="teacher-school-grid">'+state.schools.map(s=>schoolCard(s)).join("")+'<p id="teacherSchoolsEmpty" class="teacher-empty" hidden>مدرسه‌ای با این عبارت پیدا نشد.</p></div></section>'+
 '<section class="portal-card"><div class="teacher-card-heading"><div><h2>'+icon("plus")+' عضویت در مدرسه جدید</h2><p>مدیر مدرسه جدید کد دعوت مخصوص نام کاربری شما را می‌سازد.</p></div></div><form id="teacherJoinSchoolForm" class="portal-form"><label>کد دعوت ۴۸ کاراکتری<input type="text" name="invite" dir="ltr" autocomplete="off" spellcheck="false" minlength="48" maxlength="48" pattern="[0-9a-fA-F]{48}" placeholder="کد ارسال‌شده توسط مدیر مدرسه" required></label><button class="portal-primary" type="submit">'+icon("check")+' تأیید عضویت در مدرسه</button></form><p id="teacherJoinMessage" class="portal-error" role="status" aria-live="polite">'+esc(state.joinNote)+'</p></section>';
}
function classesPage(){
 const list=schoolClasses(state.schoolId);
 if(state.classId){
  const chosen=list.find(c=>c.id===state.classId);
  if(chosen){
   const children=state.students.filter(s=>s.class_id===chosen.id&&s.school_id===chosen.school_id);
   return '<button type="button" class="portal-secondary teacher-back" data-teacher-back>'+icon("arrow-right")+' بازگشت به کلاس‌ها</button><section class="portal-card"><div class="teacher-card-heading"><div><h2>'+esc(chosen.name)+'</h2><p>'+displaySchool(chosen.school_id)+' · پایه '+esc(chosen.grade)+'</p></div><span class="portal-kind">'+children.length+' دانش‌آموز</span></div>'+
   '<h3 class="teacher-subtitle">دانش‌آموزان این کلاس</h3><label class="portal-menu-search teacher-list-search"><i data-lucide="search"></i><input type="search" data-teacher-search=".portal-person" data-empty-target="#teacherClassStudentsEmpty" placeholder="جست‌وجوی نام دانش‌آموز..." autocomplete="off"></label>'+(children.map(s=>'<div class="portal-person"><span class="portal-person-avatar">'+esc(s.display_name?.charAt(0)||"؟")+'</span><div><strong>'+esc(s.display_name)+'</strong><small>دانش‌آموز</small></div></div>').join("")||'<p class="teacher-empty">هنوز دانش‌آموزی در این کلاس ثبت نشده است.</p>')+'<p id="teacherClassStudentsEmpty" class="teacher-empty" hidden>دانش‌آموزی با این نام پیدا نشد.</p></section>';
  }
  state.classId="";
 }
 return '<section class="portal-card"><div class="teacher-card-heading"><div><h2>کلاس‌های من</h2><p>انتخاب کلاس برای مشاهده دانش‌آموزان</p></div></div>'+
 '<label class="teacher-filter-label">مدرسه<select id="teacherClassesSchool">'+schoolOptions()+'</select></label><label class="portal-menu-search teacher-list-search"><i data-lucide="search"></i><input type="search" data-teacher-search=".teacher-class-card" data-empty-target="#teacherClassesEmpty" placeholder="جست‌وجوی نام کلاس یا پایه..." autocomplete="off"></label><div class="teacher-class-grid">'+
 (list.map(c=>'<button class="teacher-class-card" data-teacher-class="'+esc(c.id)+'"><span class="teacher-school-icon">'+icon("book-open")+'</span><strong>'+esc(c.name)+'</strong><small>'+state.students.filter(s=>s.class_id===c.id&&s.school_id===c.school_id).length+' دانش‌آموز · پایه '+esc(c.grade)+'</small><span>دانش‌آموزان کلاس '+icon("arrow-left")+'</span></button>').join("")||'<p class="teacher-empty">کلاسی برای این مدرسه ثبت نشده است.</p>')+'<p id="teacherClassesEmpty" class="teacher-empty" hidden>کلاسی با این عبارت پیدا نشد.</p></div></section>';
}
const CREATE_META={
 task:{title:"ثبت تکلیف جدید",subtitle:"تکلیف جدید برای دانش‌آموزان یک پایه، کلاس یا افراد مشخص ثبت کنید.",icon:"clipboard-check",placeholder:"مثلاً حل تمرین فصل سوم",dateLabel:"مهلت تحویل تکلیف",submitLabel:"ثبت و ارسال تکلیف"},
 exam:{title:"ثبت امتحان جدید",subtitle:"تاریخ، درس و محدوده امتحان را برای دانش‌آموزان ثبت کنید.",icon:"graduation-cap",placeholder:"مثلاً آزمون میان‌ترم فصل دوم",dateLabel:"تاریخ برگزاری امتحان",submitLabel:"ثبت و ارسال امتحان"},
 project:{title:"ثبت پروژه جدید",subtitle:"پروژه کلاسی با امکان بارگذاری فایل توسط دانش‌آموزان ثبت کنید.",icon:"file-text",placeholder:"مثلاً پروژه عملی پودمان دوم",dateLabel:"مهلت تحویل پروژه",submitLabel:"ثبت و ارسال پروژه"}
};
function createPage(fixedKind="task"){
 const kind=CREATE_META[fixedKind]?fixedKind:"task";
 const meta=CREATE_META[kind];
 const switcher='<div class="teacher-create-switcher" role="tablist" aria-label="انتخاب نوع ثبت">'+
  [["create-task","task","تکلیف","clipboard-check"],["create-exam","exam","امتحان","graduation-cap"],["create-project","project","پروژه","file-text"]].map(x=>
   '<button type="button" role="tab" aria-selected="'+(x[1]===kind)+'" class="teacher-create-tab '+(x[1]===kind?"active":"")+'" data-teacher-page="'+x[0]+'">'+icon(x[3])+' '+x[2]+'</button>'
  ).join("")+'</div>';
 return '<section class="portal-card teacher-create-card"><div class="teacher-card-heading"><div><h2>'+icon(meta.icon)+' '+meta.title+'</h2><p>'+meta.subtitle+'</p></div></div>'+switcher+'<form id="teacherMultiAssignmentForm" class="portal-form">'+
 '<input type="hidden" name="kind" value="'+kind+'">'+
 '<label class="teacher-target-mode">مدرسه<select name="school_id" id="teacherAssignmentSchool" required>'+schoolOptions()+'</select></label>'+
 '<label class="teacher-target-mode">ارسال برای<select name="audience" id="teacherAudience"><option value="grade">همه دانش‌آموزان یک پایه</option><option value="classes">یک یا چند کلاس مشخص</option><option value="students">دانش‌آموزان انتخابی</option></select></label>'+
 '<div id="teacherGradeField" class="teacher-target-mode"><label>پایه تحصیلی<select name="target_grade" id="teacherTargetGrade">'+gradeOptions(state.schoolId)+'</select></label></div>'+
 '<fieldset class="teacher-fieldset" id="teacherTargetField" hidden><legend id="teacherTargetLegend">انتخاب مخاطبان</legend><p id="teacherTargetHelp"></p><div id="teacherClassChoices" class="teacher-class-checks"></div></fieldset>'+
 '<div class="teacher-fields-grid"><label>درس<input name="subject" maxlength="100" placeholder="مثلاً ریاضی" required></label><label>عنوان<input name="title" minlength="2" maxlength="150" placeholder="'+meta.placeholder+'" required></label></div>'+
 ''+window.STUNER_JALALI.field("due_date",meta.dateLabel)+'<label>توضیحات برای دانش‌آموزان<textarea name="description" rows="4" maxlength="3000" placeholder="جزئیات درس، محدوده صفحات، نکات و راهنمای انجام"></textarea></label>'+
 '<div class="teacher-form-footer"><p>پس از ثبت، در بخش مربوط به دانش‌آموزان انتخاب‌شده نمایش داده می‌شود.</p><button class="portal-primary" type="submit">'+icon("send")+' '+meta.submitLabel+'</button></div></form><p class="portal-error" id="teacherFormMessage" role="status" aria-live="polite"></p></section>';
}
function viewTime(value){
 try{return new Intl.DateTimeFormat("fa-IR-u-ca-persian",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tehran"}).format(new Date(value))}
 catch{return value||"—"}
}
function assignmentViewReport(a){
 if(a.kind!=="task")return "";
 const targets=a.student_id?state.students.filter(s=>s.user_id===a.student_id&&s.school_id===a.school_id):state.students.filter(s=>s.school_id===a.school_id&&s.class_id===a.class_id);
 const records=state.views.filter(v=>v.assignment_id===a.id);
 const viewed=new Map(records.map(v=>[v.student_id,v]));
 const lines=targets.map(student=>{
  const record=viewed.get(student.user_id);
  return '<div class="teacher-work-row"><div><strong>'+esc(student.display_name||"دانش‌آموز")+'</strong><small>'+(record?'مشاهده در '+esc(viewTime(record.first_viewed_at)):'هنوز مشاهده نکرده')+'</small></div><span class="portal-kind '+(record?'view-status-seen':'view-status-unseen')+'">'+(record?'مشاهده شده':'مشاهده نشده')+'</span></div>';
 }).join("");
 return '<details class="teacher-view-report"><summary>گزارش مشاهده · '+records.length+' از '+targets.length+' نفر</summary><div class="principal-list">'+(lines||'<p class="teacher-empty">دانش‌آموزی برای این تکلیف پیدا نشد.</p>')+'</div></details>';
}
function projectSubmissionRows(a){
 const targets=a.student_id?state.students.filter(s=>s.user_id===a.student_id&&s.school_id===a.school_id):state.students.filter(s=>s.school_id===a.school_id&&s.class_id===a.class_id);
 const submitted=state.submissions.filter(x=>x.assignment_id===a.id);
 return '<section class="teacher-project-submissions"><div class="teacher-project-submission-heading"><strong>'+icon("file-text")+' فایل‌های تحویلی</strong><span>'+submitted.length+' از '+targets.length+' نفر</span></div>'+
 (targets.map(student=>{const file=submitted.find(x=>x.student_id===student.user_id);return '<div class="teacher-project-submission"><div class="teacher-project-student-info"><strong>'+esc(student.display_name||"دانش‌آموز")+'</strong><small>'+(file?esc(file.file_name)+' · '+esc(viewTime(file.submitted_at)):'هنوز فایلی ارسال نکرده')+'</small></div>'+(file?'<div class="teacher-project-file-actions">'+(file.is_updated?'<span class="portal-kind teacher-project-updated">بروزرسانی شده</span>':"")+'<button type="button" class="portal-secondary teacher-project-file-text" data-project-file-text="'+esc(file.id)+'">'+icon("file-text")+' دریافت فایل</button></div>':'<span class="portal-kind view-status-unseen teacher-project-not-submitted">تحویل نشده</span>')+'</div>'}).join("")||'<p class="teacher-empty">دانش‌آموزی برای این پروژه پیدا نشد.</p>')+'</section>';
}
function workRows(rows){
 return rows.length?rows.map(a=>{
  const chosen=state.students.find(s=>s.user_id===a.student_id&&s.school_id===a.school_id);
  const cls=state.classes.find(c=>c.id===a.class_id&&c.school_id===a.school_id);
  const target=a.student_id?(chosen?.display_name||"دانش‌آموز انتخابی"):(cls?.name||"کلاس مشخص‌نشده");
  const kindLabel=a.kind==="task"?"تکلیف":a.kind==="project"?"پروژه":"امتحان";
  const kindIcon=a.kind==="task"?"clipboard-check":a.kind==="project"?"file-text":"graduation-cap";
  const targets=a.student_id?(chosen?[chosen]:[]):state.students.filter(st=>st.school_id===a.school_id&&st.class_id===a.class_id);
  const roster=a.kind==="project"?projectSubmissionRows(a):a.kind==="task"?assignmentViewReport(a):'<section class="teacher-project-submissions"><div class="teacher-project-submission-heading"><strong>'+icon("users")+' دانش‌آموزان کلاس</strong><span>'+targets.length+' نفر</span></div>'+(targets.map(st=>'<div class="teacher-project-submission"><div class="teacher-project-student-info"><strong>'+esc(st.display_name||"دانش‌آموز")+'</strong></div></div>').join("")||'<p class="teacher-empty">دانش‌آموزی برای این کلاس پیدا نشد.</p>')+'</section>';
  return '<details class="teacher-activity-card" data-teacher-work-row><summary class="teacher-activity-summary"><span class="teacher-work-icon">'+icon(kindIcon)+'</span><span class="teacher-work-main"><strong>'+esc(a.title)+'</strong><small>'+kindLabel+' · '+esc(a.subject)+' · '+displaySchool(a.school_id)+'</small><small class="teacher-activity-class">'+icon("school")+' '+esc(target)+'</small></span><span class="teacher-activity-summary-side"><span class="teacher-work-date">'+esc(window.STUNER_JALALI.formatted(a.due_date))+'</span><span class="teacher-activity-chevron">'+icon("chevron-down")+'</span></span></summary><div class="teacher-activity-expanded"><div class="teacher-activity-actions"><button type="button" class="portal-secondary teacher-delete-work" data-teacher-delete-work="'+esc(a.id)+'">حذف فعالیت</button></div>'+roster+'</div></details>';
 }).join(""):'<p class="teacher-empty">هنوز تکلیف، امتحان یا پروژه‌ای ثبت نشده است.</p>';
}
function workPage(){
 const notice=state.flashMessage?'<div class="teacher-work-feedback '+(state.flashType==="success"?"is-success":"is-error")+'" role="status" aria-live="polite">'+icon(state.flashType==="success"?"check-circle":"alert-circle")+'<span>'+esc(state.flashMessage)+'</span></div>':"";
 return '<section class="portal-card"><div class="teacher-card-heading"><div><h2>فعالیت‌های ثبت‌شده</h2><p>فهرست تکالیف، امتحانات و پروژه‌هایی که ارسال کرده‌اید</p></div><div class="teacher-work-actions"><button type="button" data-teacher-refresh class="portal-secondary">به‌روزرسانی گزارش‌ها</button><button data-teacher-page="create-task" class="portal-secondary">'+icon("plus")+' تکلیف</button><button data-teacher-page="create-exam" class="portal-secondary">'+icon("plus")+' امتحان</button><button data-teacher-page="create-project" class="portal-secondary">'+icon("plus")+' پروژه</button></div></div>'+notice+'<label class="portal-menu-search teacher-list-search"><i data-lucide="search"></i><input type="search" data-teacher-search="[data-teacher-work-row]" data-empty-target="#teacherWorkEmpty" placeholder="جست‌وجوی عنوان، درس، کلاس یا مدرسه..." autocomplete="off"></label><div class="teacher-work-list">'+workRows(state.assignments)+'<p id="teacherWorkEmpty" class="teacher-empty" hidden>فعالیتی با این عبارت پیدا نشد.</p></div></section>';
}
function profilePage(){const meta=state.user?.user_metadata||{};const display=meta.display_name||meta.full_name||state.schools[0]?.display_name||"معلم";return '<section class="portal-card"><div class="teacher-card-heading"><div><h2>'+icon("user-round")+' پروفایل معلم</h2><p>اطلاعات حساب و مدارس محل تدریس</p></div></div><div class="principal-summary-grid"><div class="principal-summary-item"><small>نام نمایشی</small><strong>'+esc(display)+'</strong></div><div class="principal-summary-item"><small>ایمیل حساب</small><strong dir="ltr">'+esc(state.user?.email||"—")+'</strong></div><div class="principal-summary-item"><small>نقش</small><strong>معلم</strong></div><div class="principal-summary-item"><small>تعداد مدارس</small><strong>'+state.schools.length+'</strong></div></div><button type="button" class="portal-secondary" data-teacher-page="schools">'+icon("school")+' مشاهده مدارس من</button></section>'}
function render(){
 if(!state.root)return;
 const pages={home:home,profile:profilePage,schools:schoolsPage,classes:classesPage,create:()=>createPage("task"),"create-task":()=>createPage("task"),"create-exam":()=>createPage("exam"),"create-project":()=>createPage("project"),work:workPage,grades:gradePage};
 const title=schoolName(state.schoolId);
 const homeMenu=state.homeMenu?'<div class="principal-home-dropdown" role="menu"><button type="button" data-teacher-home-page="profile">'+icon("user-round")+' پروفایل</button><button type="button" data-teacher-home-page="schools">'+icon("school")+' مدارس من</button><button type="button" data-action="picker">'+icon("repeat")+' تغییر نقش یا مدرسه</button><button type="button" data-action="logout">'+icon("log-out")+' خروج از حساب</button></div>':"";
 state.root.innerHTML='<div class="teacher-shell"><header class="teacher-appbar"><button type="button" class="portal-hamburger" data-teacher-menu="toggle" aria-label="باز کردن منوی معلم" aria-expanded="'+state.menu+'"><i data-lucide="menu"></i></button><div class="teacher-page-title"><small>STUNER · پنل معلم</small><h1>'+esc(title)+'</h1></div><div class="principal-home-menu-wrap"><button type="button" class="principal-home-button" data-teacher-home-menu="toggle" aria-label="باز کردن منوی حساب" aria-expanded="'+state.homeMenu+'">'+icon("house")+'</button>'+homeMenu+'</div></header>'+
 (state.menu?'<div class="portal-director-nav"><button type="button" class="portal-nav-scrim" data-teacher-menu="close" aria-label="بستن منو"></button><nav class="portal-nav-menu" aria-label="منوی معلم"><div class="portal-nav-title"><strong>'+icon("graduation-cap")+' پنل معلم</strong><button data-teacher-menu="close" aria-label="بستن">×</button></div><label class="portal-menu-search"><i data-lucide="search"></i><input type="search" data-portal-menu-search placeholder="جست‌وجو در بخش‌ها..." autocomplete="off" aria-label="جست‌وجو در منوی معلم"></label>'+nav.map(n=>'<button class="'+(n[0]===state.page?"active":"")+'" data-teacher-page="'+n[0]+'">'+icon(n[2])+' '+n[1]+'</button>').join("")+'<button data-action="picker">'+icon("repeat")+' تغییر نقش یا مدرسه</button><button data-action="logout">'+icon("log-out")+' خروج از حساب</button></nav></div>':"")+
 '<main class="teacher-page">'+(state.inboxNotifications.length?'<aside class="teacher-inbox-notices" role="status" aria-live="polite"><strong>'+icon("bell-ring")+' اعلان تحویل پروژه</strong>'+state.inboxNotifications.slice(0,5).map(n=>'<div><span><b>'+esc(n.student)+'</b> '+(n.updated?'نسخه جدید پروژه «':'پروژه «')+esc(n.project)+'» را '+(n.updated?'ارسال کرده است.':'تحویل داده است.')+'</span><small>'+esc(viewTime(n.submittedAt))+'</small></div>').join("")+'</aside>':"")+pages[state.page]()+'</main></div>';
 window.STUNER_ICONS?.refresh?.();
 if(state.page==="create"||state.page==="create-task"||state.page==="create-exam"||state.page==="create-project"){
  const audience=state.root.querySelector("#teacherAudience")?.value||"grade";
  renderTargetControls(audience,state.root.querySelector("#teacherTargetGrade")?.value||"");
 }
}
async function load(){
 const previousSubmissions=new Map(state.submissions.map(x=>[x.assignment_id+"|"+x.student_id,x]));
 const hadSubmissionSnapshot=state.submissionsInitialized;
  state.submissionChangesDetected=false;
 const ids=state.schools.map(s=>s.school_id);
 if(!ids.length)throw Error("هیچ مدرسه‌ای به حساب شما اختصاص نیافته است.");
 const [c,l,s,a,g]=await Promise.all([
  state.client.from("school_classes").select("id,school_id,name,grade").in("school_id",ids),
  state.client.from("class_teachers").select("school_id,class_id,teacher_id").eq("teacher_id",state.user.id).in("school_id",ids),
  state.client.from("school_memberships").select("school_id,user_id,role,display_name,class_id").eq("role","student").in("school_id",ids),
  state.client.from("school_assignments").select("id,school_id,class_id,student_id,teacher_id,kind,title,subject,description,due_date,created_at").eq("teacher_id",state.user.id).in("school_id",ids).order("created_at",{ascending:false}),
  state.client.from("school_student_grades").select("id,school_id,class_id,student_id,teacher_id,subject,title,score,graded_on").eq("teacher_id",state.user.id).in("school_id",ids)
 ]);
 for(const response of [c,l,s,a,g])if(response.error)throw response.error;
 state.classes=c.data||[];state.links=l.data||[];state.students=s.data||[];state.assignments=a.data||[];state.grades=g.data||[];
 const projectIds=state.assignments.filter(x=>x.kind==="project").map(x=>x.id);
 if(projectIds.length){
  const submissions=await state.client.from("project_submissions").select("id,assignment_id,student_id,file_name,file_path,file_size,mime_type,submitted_at,is_updated").in("assignment_id",projectIds);
  if(submissions.error)throw submissions.error;
  state.submissions=submissions.data||[];
 }else state.submissions=[];
 if(hadSubmissionSnapshot){
  for(const file of state.submissions){
   const key=file.assignment_id+"|"+file.student_id;
   const previous=previousSubmissions.get(key);
   if(!previous||previous.file_path!==file.file_path||previous.submitted_at!==file.submitted_at){
    const assignment=state.assignments.find(x=>x.id===file.assignment_id);
    const student=state.students.find(x=>x.user_id===file.student_id);
    const updated=!!previous;
    state.inboxNotifications.unshift({id:key+"|"+file.submitted_at,student:student?.display_name||"دانش‌آموز",project:assignment?.title||"پروژه",submittedAt:file.submitted_at,updated});
    state.submissionChangesDetected=true;
   }
  }
  state.inboxNotifications=state.inboxNotifications.slice(0,20);
 }
 state.submissionsInitialized=true;
 const taskIds=state.assignments.filter(x=>x.kind==="task").map(x=>x.id);
 if(taskIds.length){
  const viewed=await state.client.from("assignment_views").select("assignment_id,student_id,first_viewed_at").in("assignment_id",taskIds);
  if(viewed.error)throw viewed.error;
  state.views=viewed.data||[];
 }else state.views=[];
}
const refresh=async()=>{await load();render()};
async function onClick(e){
 if(window.STUNER_JALALI?.handleClick(e))return;
 const downloadBtn=e.target.closest("[data-project-file-text]");
 if(downloadBtn){
  const file=state.submissions.find(x=>x.id===downloadBtn.dataset.projectFileText);if(!file)return;
  downloadBtn.disabled=true;const tab=window.open("about:blank","_blank");
  try{const signed=await state.client.storage.from("stuner-project-submissions").createSignedUrl(file.file_path,600);if(signed.error)throw signed.error;if(tab){tab.opener=null;tab.location.href=signed.data.signedUrl}else window.location.href=signed.data.signedUrl}
  catch(err){if(tab)tab.close();alert("دریافت فایل انجام نشد: "+(err.message||"خطای نامشخص"))}
  finally{downloadBtn.disabled=false}
  return;
 }
 const saveImport=e.target.closest("[data-teacher-save-import]");
 if(saveImport){
  const form=state.root.querySelector("#teacherGradesForm"),classId=state.root.querySelector("#teacherGradeClass")?.value,subject=String(form?.querySelector('[name="subject"]')?.value||"").trim(),title=String(form?.querySelector('[name="title"]')?.value||"").trim(),graded_on=String(form?.querySelector('[name="graded_on"]')?.value||""),msg=state.root.querySelector("#teacherGradesMessage");
  if(!subject||!graded_on){msg.textContent="ابتدا درس و تاریخ امتحان را کامل کن.";return}
  const students=state.students.filter(s=>s.class_id===classId),seen=new Set(),batch=[];
  for(let i=0;i<state.gradeImportRows.length;i++){
   const studentId=state.root.querySelector('[data-import-student="'+i+'"]')?.value||"",raw=state.root.querySelector('[data-import-score="'+i+'"]')?.value??"";
   if(!studentId||String(raw).trim()==="")continue;
   const score=Number(String(raw).replace(",",".")),student=students.find(s=>s.user_id===studentId);
   if(!student||!Number.isFinite(score)||score<0||score>20){msg.textContent="نام دانش‌آموز و نمره هر ردیف باید معتبر باشد.";return}
   if(seen.has(studentId)){msg.textContent="یک دانش‌آموز در چند ردیف انتخاب شده است؛ هر دانش‌آموز باید فقط یک نمره داشته باشد.";return}
   seen.add(studentId);batch.push({school_id:state.schoolId,class_id:classId,student_id:studentId,teacher_id:state.user.id,subject,title,score,graded_on});
  }
  if(!batch.length){msg.textContent="حداقل یک ردیف معتبر برای ذخیره انتخاب کن.";return}
  saveImport.disabled=true;state.busy=true;
  try{const result=await state.client.from("school_student_grades").upsert(batch,{onConflict:"school_id,class_id,student_id,subject,title,graded_on"});if(result.error)throw result.error;state.gradeImportRows=[];await refresh();const m=state.root.querySelector("#teacherGradesMessage");if(m)m.textContent=batch.length+" نمره پس از بررسی فایل اکسل ذخیره شد."}
  catch(err){msg.textContent=err.message||"ذخیره نمرات اکسل ناموفق بود."}
  finally{state.busy=false;if(saveImport.isConnected)saveImport.disabled=false}
  return;
 }
 const deleteWork=e.target.closest("[data-teacher-delete-work]");
 if(deleteWork){
  const id=deleteWork.dataset.teacherDeleteWork;
  const assignment=state.assignments.find(a=>a.id===id&&a.teacher_id===state.user.id);
  if(!assignment)return;
  const projectFiles=assignment.kind==="project"?state.submissions.filter(x=>x.assignment_id===id).map(x=>x.file_path).filter(Boolean):[];
  const itemName=assignment.kind==="project"?"پروژه":assignment.kind==="exam"?"امتحان":"تکلیف";
  if(!confirm("این "+itemName+" و فایل‌های تحویلی آن برای همه دریافت‌کنندگان حذف شود؟ این کار قابل بازگشت نیست."))return;
  deleteWork.disabled=true;deleteWork.textContent="در حال حذف…";
  try{
   for(let i=0;i<projectFiles.length;i+=1000){
    const removed=await state.client.storage.from("stuner-project-submissions").remove(projectFiles.slice(i,i+1000));
    if(removed.error)throw removed.error;
   }
   const result=await state.client.from("school_assignments").delete().eq("id",id).eq("teacher_id",state.user.id);
   if(result.error)throw result.error;
   state.flashType="success";state.flashMessage=itemName+" و فایل‌های تحویلی آن حذف شدند.";
   await refresh();
  }catch(err){alert("حذف فعالیت کامل نشد: "+(err.message||"خطای نامشخص"));deleteWork.disabled=false;deleteWork.textContent="حذف"}
  return;
 }
 const refreshButton=e.target.closest("[data-teacher-refresh]");
 if(refreshButton){
  refreshButton.disabled=true;refreshButton.textContent="در حال به‌روزرسانی…";
  try{await refresh()}catch(err){refreshButton.disabled=false;refreshButton.textContent="خطا؛ دوباره تلاش کن"}
  return;
 }
 const page=e.target.closest("[data-teacher-page]");
 if(page){pushTeacherSnapshot();state.page=page.dataset.teacherPage;state.menu=false;state.homeMenu=false;state.classId="";render();return}
 const menu=e.target.closest("[data-teacher-menu]");
 if(menu){state.menu=menu.dataset.teacherMenu==="toggle"?!state.menu:false;state.homeMenu=false;render();return}
 const homeToggle=e.target.closest("[data-teacher-home-menu]");if(homeToggle){state.homeMenu=!state.homeMenu;state.menu=false;render();return}
 const homePage=e.target.closest("[data-teacher-home-page]");if(homePage){pushTeacherSnapshot();state.page=homePage.dataset.teacherHomePage;state.homeMenu=false;state.menu=false;render();return}
 const school=e.target.closest("[data-teacher-school]");
 if(school){const id=school.dataset.teacherSchool;if(!state.schools.some(s=>s.school_id===id))return;pushTeacherSnapshot();state.schoolId=id;state.page="classes";state.classId="";state.menu=false;state.homeMenu=false;render();return}
 const c=e.target.closest("[data-teacher-class]");
 if(c){if(!schoolClasses(state.schoolId).some(x=>x.id===c.dataset.teacherClass))return;pushTeacherSnapshot();state.classId=c.dataset.teacherClass;render();return}
 if(e.target.closest("[data-teacher-back]")){pushTeacherSnapshot();state.classId="";render()}
}
function onChange(e){
 if(e.target.matches("#teacherGradeSchool")){const id=e.target.value;if(!state.schools.some(s=>s.school_id===id))return;state.schoolId=id;render();}
  else if(e.target.matches("#teacherGradeClass,#teacherGradesForm [name=subject],#teacherGradesForm [name=title],#teacherGradesForm [name=graded_on]")){const box=state.root.querySelector("#teacherGradeRows");const classId=state.root.querySelector("#teacherGradeClass")?.value;if(box&&classId){box.innerHTML=gradeRows(classId);const count=state.students.filter(s=>s.class_id===classId).length;const badge=state.root.querySelector(".teacher-grade-list-heading .portal-kind");if(badge)badge.textContent=count+" دانش‌آموز";}if(e.target.matches("#teacherGradeClass")){state.gradeImportRows=[];const review=state.root.querySelector("#teacherGradeImportReview");if(review){review.hidden=true;review.innerHTML="";}}}
  else if(e.target.matches("#teacherAssignmentSchool")){
  const id=e.target.value;if(!state.schools.some(s=>s.school_id===id))return;
  state.schoolId=id;
  const audience=state.root.querySelector("#teacherAudience")?.value||"grade";
  const gradeSelect=state.root.querySelector("#teacherTargetGrade");
  gradeSelect.innerHTML=gradeOptions(id);
  renderTargetControls(audience,gradeSelect.value||"");
  const msg=state.root.querySelector("#teacherFormMessage");if(msg)msg.textContent="";
 }else if(e.target.matches("#teacherAudience")){
  renderTargetControls(e.target.value,state.root.querySelector("#teacherTargetGrade")?.value||"");
 }else if(e.target.matches("#teacherTargetGrade")){
  renderTargetControls("grade",e.target.value);
 }else if(e.target.matches("#teacherClassesSchool")){
  if(!state.schools.some(s=>s.school_id===e.target.value))return;state.schoolId=e.target.value;state.classId="";render();
 }
}
function renderTargetControls(audience,grade){
 const field=state.root.querySelector("#teacherTargetField"),gradeField=state.root.querySelector("#teacherGradeField");
 const legend=state.root.querySelector("#teacherTargetLegend"),help=state.root.querySelector("#teacherTargetHelp"),choices=state.root.querySelector("#teacherClassChoices");
 if(!field||!choices)return;
 if(gradeField)gradeField.hidden=audience!=="grade";
 field.hidden=audience==="grade";
 if(audience==="classes"){legend.textContent="کلاس‌های دریافت‌کننده";help.textContent="یک یا چند کلاس از کلاس‌های اختصاص‌یافته به خودت انتخاب کن.";choices.innerHTML=classChoices(state.schoolId);}
 if(audience==="students"){legend.textContent="دانش‌آموزان دریافت‌کننده";help.textContent="یک یا چند دانش‌آموز از کلاس‌هایی که به تو اختصاص داده شده انتخاب کن.";choices.innerHTML=studentChoices(state.schoolId);}
 if(audience==="grade"){choices.innerHTML=targetChoices(state.schoolId,"grade",grade);}
}
async function onSubmit(e){
 const join=e.target.closest("#teacherJoinSchoolForm");
 if(join){
  e.preventDefault();if(state.busy)return;
  const code=String(new FormData(join).get("invite")||"").trim().toLowerCase();
  const msg=state.root.querySelector("#teacherJoinMessage");
  if(!/^[0-9a-f]{48}$/.test(code)){msg.textContent="کد دعوت معتبر نیست.";return}
  state.busy=true;const btn=join.querySelector('button[type="submit"]');btn.disabled=true;
  try{
   const redeemed=await state.client.rpc("redeem_school_invite",{p_token:code});
   if(redeemed.error)throw redeemed.error;
   const linked=await state.client.from("school_memberships").select("school_id,user_id,role,display_name,grade,class_id,schools(name,kind)").eq("user_id",state.user.id).eq("role","teacher");
   if(linked.error)throw linked.error;
   state.schools=linked.data||[];
   state.onMembershipsChanged?.(state.schools);
   state.schoolId=redeemed.data;state.page="schools";state.joinNote="عضویت در مدرسه جدید با موفقیت ثبت شد.";
   await refresh();
  }catch(err){msg.textContent=err.message||"عضویت انجام نشد.";btn.disabled=false}
  finally{state.busy=false}
  return;
 }
 
const gradeForm=e.target.closest("#teacherGradesForm");
 if(gradeForm){
  e.preventDefault();if(state.busy)return;
  const d=new FormData(gradeForm),classId=String(d.get("class_id")||""),subject=String(d.get("subject")||"").trim(),title=String(d.get("title")||"").trim(),graded_on=String(d.get("graded_on")||"");
  if(!schoolClasses(state.schoolId).some(x=>x.id===classId)||!subject||!graded_on){state.root.querySelector("#teacherGradesMessage").textContent="کلاس، درس و تاریخ را کامل کن.";return}
  const rows=[];
  for(const s of state.students.filter(x=>x.class_id===classId)){const raw=d.get("grade_"+s.user_id);if(raw==null||String(raw).trim()==="")continue;const score=Number(raw);if(!Number.isFinite(score)||score<0||score>20){state.root.querySelector("#teacherGradesMessage").textContent="نمره باید بین صفر تا ۲۰ باشد.";return}rows.push({school_id:state.schoolId,class_id:classId,student_id:s.user_id,teacher_id:state.user.id,subject,title,score,graded_on})}
  if(!rows.length){state.root.querySelector("#teacherGradesMessage").textContent="حداقل یک نمره وارد کن.";return}
  state.busy=true;const btn=gradeForm.querySelector('button[type="submit"]');btn.disabled=true;
  try{const r=await state.client.from("school_student_grades").upsert(rows,{onConflict:"school_id,class_id,student_id,subject,title,graded_on"});if(r.error)throw r.error;await refresh();const m=state.root.querySelector("#teacherGradesMessage");if(m)m.textContent=rows.length+" نمره ذخیره شد."}
  catch(err){state.root.querySelector("#teacherGradesMessage").textContent=err.message||"ذخیره انجام نشد."}
  finally{state.busy=false;if(btn?.isConnected)btn.disabled=false}
  return;
 }
const importBtn=e.target.closest("[data-teacher-import-grades]");
 if(importBtn){
  const file=state.root.querySelector("#teacherGradeExcel")?.files?.[0],msg=state.root.querySelector("#teacherGradesMessage"),classId=state.root.querySelector("#teacherGradeClass")?.value;
  if(!file){msg.textContent="ابتدا فایل اکسل را انتخاب کن.";return}
  if(!classId){msg.textContent="ابتدا کلاس را انتخاب کن.";return}
  if(typeof window.readXlsxFile!=="function"){msg.textContent="ابزار اکسل بارگذاری نشده است.";return}
  importBtn.disabled=true;msg.textContent="";
  try{
   const rows=await window.readXlsxFile(file),students=state.students.filter(x=>x.class_id===classId),norm=x=>String(x??"").trim().replace(/\s+/g," ").toLowerCase(),parsed=[];
   for(const row of rows){const name=String(row?.[0]??"").trim().replace(/\s+/g," ");if(!name||norm(name).includes("نام"))continue;const matches=students.filter(x=>norm(x.display_name)===norm(name)),raw=String(row?.[1]??"").trim().replace(",",".");const score=raw===""?null:Number(raw);parsed.push({source_name:name,student_id:matches.length===1?matches[0].user_id:"",score:Number.isFinite(score)&&score>=0&&score<=20?score:null});}
   if(!parsed.length)throw Error("در فایل، ردیف قابل خواندنی پیدا نشد. ستون اول باید نام دانش‌آموز و ستون دوم نمره باشد.");
   state.gradeImportRows=parsed;const review=state.root.querySelector("#teacherGradeImportReview");review.innerHTML=gradeImportReview();review.hidden=false;msg.textContent="فایل خوانده شد. اطلاعات را بررسی و سپس تأیید کن.";
  }catch(err){msg.textContent=err.message||"خواندن فایل اکسل ناموفق بود."}
  finally{if(importBtn.isConnected)importBtn.disabled=false}
  return;
 }
 const form=e.target.closest("#teacherMultiAssignmentForm");if(!form)return;
 e.preventDefault();
 if(state.busy)return;
 const data=new FormData(form),schoolId=String(data.get("school_id")||""),audience=String(data.get("audience")||"grade");
 const classIds=[...new Set(data.getAll("class_ids").map(String))];
 const studentIds=[...new Set(data.getAll("student_ids").map(String))];
 const msg=state.root.querySelector("#teacherFormMessage");
 if(!state.schools.some(s=>s.school_id===schoolId)){msg.textContent="مدرسه معتبر نیست.";return}
 let targets=[];
 if(audience==="grade"){
  const grade=String(data.get("target_grade")||"");
  targets=schoolClasses(schoolId).filter(c=>c.grade===grade).map(c=>({class_id:c.id,student_id:null}));
 }else if(audience==="classes"){
  if(!classIds.length){msg.textContent="حداقل یک کلاس را انتخاب کنید.";return}
  if(classIds.some(id=>!schoolClasses(schoolId).some(c=>c.id===id))){msg.textContent="به یکی از کلاس‌های انتخاب‌شده دسترسی ندارید.";return}
  targets=classIds.map(id=>({class_id:id,student_id:null}));
 }else if(audience==="students"){
  if(!studentIds.length){msg.textContent="حداقل یک دانش‌آموز را انتخاب کنید.";return}
  if(studentIds.some(id=>!schoolStudents(schoolId).some(s=>s.user_id===id))){msg.textContent="به یکی از دانش‌آموزان انتخاب‌شده دسترسی ندارید.";return}
  targets=studentIds.map(id=>({class_id:schoolStudents(schoolId).find(student=>student.user_id===id)?.class_id||null,student_id:id}));
 }else{msg.textContent="نوع مخاطب معتبر نیست.";return}
 if(!targets.length){msg.textContent="برای این مخاطب کلاسی یا دانش‌آموزی پیدا نشد.";return}
 const kind=String(data.get("kind")||"");
 if(!["task","exam","project"].includes(kind)){msg.textContent="نوع فعالیت معتبر نیست.";return}
 const subject=String(data.get("subject")||"").trim(),title=String(data.get("title")||"").trim(),dueDate=String(data.get("due_date")||"");
 if(!subject||!title||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dueDate)){msg.textContent=kind==="project"?"برای ثبت پروژه، درس، عنوان و مهلت تحویل را کامل کنید.":"برای ثبت فعالیت، درس، عنوان و تاریخ را کامل کنید.";return}
 const rows=targets.map(target=>({school_id:schoolId,...target,teacher_id:state.user.id,kind,subject,title,description:String(data.get("description")||"").trim(),due_date:dueDate}));
 if(rows.some(x=>!x.class_id||!x.teacher_id)){msg.textContent="کلاس یا اطلاعات معلم معتبر نیست؛ مخاطبان را دوباره انتخاب کنید.";return}
 msg.textContent="";msg.classList.remove("teacher-form-error","teacher-form-success");
 state.busy=true;const btn=form.querySelector('button[type="submit"]');btn.disabled=true;
 try{
  const result=await state.client.from("school_assignments").insert(rows);
  if(result.error)throw result.error;
  const kind=String(data.get("kind")||"task");
  state.flashType="success";
  state.flashMessage=kind==="project"?"پروژه ثبت شده":"فعالیت با موفقیت ثبت شده";
  state.schoolId=schoolId;state.page="work";
  try{await refresh()}catch(refreshError){state.flashMessage+=(kind==="project"?"؛ پروژه ذخیره شده، اما به‌روزرسانی فهرست با خطا مواجه شد: ":"؛ فعالیت ذخیره شده، اما به‌روزرسانی فهرست با خطا مواجه شد: ")+(refreshError?.message||"خطای نامشخص");render()}
 }catch(err){
  const kind=String(data.get("kind")||"task");
  state.flashType="error";
  state.flashMessage=(kind==="project"?"ثبت پروژه با خطا مواجه شد: ":"ثبت فعالیت با خطا مواجه شد: ")+(err?.message||"خطای نامشخص");
  console.error("STUNER teacher activity insert failed:",err);
  const details=[err?.message,err?.details,err?.hint,err?.code].filter(Boolean).join(" · ");
  if(msg){msg.classList.remove("teacher-form-success");msg.classList.add("teacher-form-error");msg.textContent=state.flashMessage+(details?" ["+details+"]":"");}
  btn.disabled=false;
 }
 finally{state.busy=false}
}
window.STUNER_TEACHER_UI={
 async start({client,user,members,active,root,onMembershipsChanged}){
  state.client=client;state.user=user;state.root=root;state.onMembershipsChanged=onMembershipsChanged;
  state.schools=members.filter(m=>m.role==="teacher");
  state.schoolId=state.schools.some(m=>m.school_id===active.school_id)?active.school_id:state.schools[0]?.school_id||"";
  state.page="home";state.menu=false;state.homeMenu=false;state.classId="";state.backInstalled=false;state.submissions=[];state.submissionsInitialized=false;state.inboxNotifications=[];if(state.pollTimer)clearInterval(state.pollTimer);
  if(!window.__stunerTeacherFocusRefresh){
   window.__stunerTeacherFocusRefresh=true;
   window.addEventListener("focus",()=>{if(state.root&&state.page==="work")refresh().catch(()=>{})});
  }
  if(!root.dataset.teacherEvents){root.dataset.teacherEvents="1";document.addEventListener("click",e=>{if(root.isConnected&&root.contains(e.target))onClick(e)},true);root.addEventListener("input",e=>{const input=e.target.closest("[data-portal-menu-search]");if(input){const q=input.value.trim().toLocaleLowerCase("fa");root.querySelectorAll(".portal-nav-menu>[data-teacher-page]").forEach(item=>{item.hidden=!item.textContent.toLocaleLowerCase("fa").includes(q)});return;}const search=e.target.closest("[data-teacher-search]");if(search){const q=search.value.trim().toLocaleLowerCase("fa"),selector=search.dataset.teacherSearch;let visible=0;root.querySelectorAll(selector).forEach(item=>{const match=item.textContent.toLocaleLowerCase("fa").includes(q);item.hidden=!match;if(match)visible++;});const empty=search.dataset.emptyTarget?root.querySelector(search.dataset.emptyTarget):null;if(empty)empty.hidden=visible!==0;}});root.addEventListener("change",onChange);root.addEventListener("submit",onSubmit)}
  try{installTeacherBack();await load();render();state.pollTimer=setInterval(async()=>{if(document.visibilityState==="hidden"||!state.root)return;try{await load();if(state.submissionChangesDetected&&(state.page==="home"||state.page==="work"))render()}catch(err){console.warn("دریافت اعلان تحویل پروژه ناموفق بود:",err)}},25000)}catch(err){root.innerHTML='<section class="portal-card"><h2>اشکال در دریافت اطلاعات مدارس</h2><p>'+esc(err.message)+'</p><button class="portal-secondary" data-action="picker">بازگشت</button></section>'}
 },
 refresh
};
})();