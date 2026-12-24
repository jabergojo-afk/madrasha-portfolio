/* Student Result Management System
 * Configure SUPABASE_URL and SUPABASE_ANON_KEY below. Never put a service_role key here.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const SUPABASE_URL = "PASTE_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "PASTE_SUPABASE_ANON_PUBLIC_KEY";
const configured = /^https:\/\/[^/]+\.supabase\.co$/.test(SUPABASE_URL) &&
  !SUPABASE_ANON_KEY.includes("PASTE") && SUPABASE_ANON_KEY.length > 30;
const db = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
}) : null;

const esc = value => String(value ?? "").replace(/[&<>"']/g, c =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const dialog = document.createElement("dialog");
dialog.id = "sr-dialog";
dialog.setAttribute("aria-labelledby", "sr-title");
dialog.innerHTML = '<div class="sr-head"><h2 id="sr-title">শিক্ষার্থী ফলাফল</h2><button class="sr-close" type="button" aria-label="বন্ধ করুন">×</button></div><div class="sr-body" id="sr-content"></div>';
document.body.append(dialog);
const content = dialog.querySelector("#sr-content");
const close = () => dialog.close();
dialog.querySelector(".sr-close").addEventListener("click", close);
dialog.addEventListener("click", e => { if (e.target === dialog) close(); });

const actions = document.createElement("div");
actions.id = "sr-actions";
actions.innerHTML = '<button type="button" class="sr-action secondary" id="sr-results">শিক্ষার্থী রেজাল্ট</button><button type="button" class="sr-action" id="sr-login">Admin Login</button>';
document.body.append(actions);

const open = (title, html) => {
  dialog.querySelector("#sr-title").textContent = title;
  content.innerHTML = html;
  if (!dialog.open) dialog.showModal();
};
const status = (message, error = false) => {
  const node = content.querySelector("[data-status]");
  if (node) { node.textContent = message || ""; node.classList.toggle("sr-error", error); }
};
const btn = (id, label, extra = "") => '<button type="button" class="sr-btn '+extra+'" data-action="'+id+'">'+label+'</button>';
const field = (id, label, type = "text", value = "", attrs = "") =>
  '<div class="sr-field"><label for="'+id+'">'+label+'</label><input id="'+id+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></div>';
const messageBlock = '<p class="sr-message" data-status role="status" aria-live="polite"></p>';
const ensureConfigured = () => {
  if (!db) throw new Error("Supabase এখনো কনফিগার করা হয়নি। assets/student-results.js ফাইলে Project URL ও anon public key বসান এবং Supabase SQL চালান।");
};
const check = result => { if (result.error) throw result.error; return result.data; };
const setBusy = (button, busy) => { if (button) button.disabled = busy; };
const getUserAndAdmin = async () => {
  ensureConfigured();
  const { data: { user }, error } = await db.auth.getUser();
  if (error) throw error;
  if (!user) return { user: null, admin: null };
  const admin = check(await db.from("admins").select("user_id,email,username,role").eq("user_id", user.id).maybeSingle());
  return { user, admin };
};

async function showResults() {
  open("শিক্ষার্থী রেজাল্ট", '<p>রোল নম্বর দিয়ে প্রকাশিত পরীক্ষার ফলাফল খুঁজুন।</p>'+
    '<form id="sr-search-form">'+field("sr-roll","রোল নম্বর","text","","required maxlength=40 autocomplete=off")+
    '<button class="sr-btn gold" type="submit">রেজাল্ট খুঁজুন</button></form>'+messageBlock+'<div id="sr-output"></div>');
  content.querySelector("#sr-search-form").addEventListener("submit", async e => {
    e.preventDefault();
    const roll = content.querySelector("#sr-roll").value.trim();
    const out = content.querySelector("#sr-output");
    if (!roll) { status("রোল নম্বর লিখুন।", true); return; }
    try {
      ensureConfigured();
      status("ফলাফল খোঁজা হচ্ছে…");
      const rows = check(await db.rpc("get_published_results", { p_roll: roll }));
      if (!rows?.length) { status("এই রোল নম্বরে কোনো প্রকাশিত ফলাফল পাওয়া যায়নি।"); out.innerHTML = '<div class="sr-empty">কোনো ফলাফল পাওয়া যায়নি</div>'; return; }
      status("");
      out.innerHTML = rows.map(r => {
        const marks = r.marks && typeof r.marks === "object" ? Object.entries(r.marks) : [];
        return '<article class="sr-card"><h3>'+esc(r.student)+'</h3>'+
          '<p class="sr-meta">রোল: '+esc(r.roll)+' · শ্রেণি: '+esc(r.class)+' · পরীক্ষা: '+esc(r.exam)+'</p>'+
          '<div class="sr-table-wrap"><table class="sr-table"><thead><tr><th>বিষয়</th><th>প্রাপ্ত নম্বর</th></tr></thead><tbody>'+
          marks.map(([subject, mark])=>'<tr><td>'+esc(subject)+'</td><td>'+esc(mark)+'</td></tr>').join("")+
          '</tbody><tfoot><tr><th>মোট</th><th>'+esc(r.total)+'</th></tr></tfoot></table></div>'+
          '<p>গ্রেড: <b>'+esc(r.grade)+'</b> · GPA: <b>'+esc(r.gpa)+'</b></p>'+
          '<span class="sr-status '+(r.passed ? "" : "fail")+'">'+(r.passed ? "উত্তীর্ণ" : "অনুত্তীর্ণ")+'</span></article>';
      }).join("");
    } catch (error) { status(error.message || "ফলাফল আনা যায়নি।", true); }
  });
}

async function showAuth() {
  open("Admin Login", '<p>অনুমোদিত প্রশাসকরা Gmail ও পাসওয়ার্ড দিয়ে লগইন করুন।</p>'+
    '<form id="sr-login-form">'+field("sr-email","Gmail ঠিকানা","email","","required autocomplete=username")+
    field("sr-password","পাসওয়ার্ড","password","","required autocomplete=current-password placeholder=\"Enter Admin Password\"")+
    '<div class="sr-inline"><button class="sr-btn gold" type="submit">লগইন</button><button class="sr-btn ghost" type="button" id="sr-register">প্রথমবার? অ্যাকাউন্ট তৈরি</button></div></form>'+
    messageBlock+'<p class="sr-meta">অ্যাকাউন্ট তৈরি করলে ইমেইল যাচাই করতে হবে। Main Admin অনুমোদন না দেওয়া পর্যন্ত নতুন অ্যাকাউন্টের কোনো প্রশাসনিক ক্ষমতা থাকবে না।</p>');
  content.querySelector("#sr-login-form").addEventListener("submit", async e => {
    e.preventDefault(); const submit = e.submitter;
    setBusy(submit,true);
    try {
      ensureConfigured();
      const email = content.querySelector("#sr-email").value.trim().toLowerCase();
      const password = content.querySelector("#sr-password").value;
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const { admin } = await getUserAndAdmin();
      if (!admin) { await db.auth.signOut(); throw new Error("এই অ্যাকাউন্টটি এখনো Admin হিসেবে অনুমোদিত নয়। Main Admin-এর সঙ্গে যোগাযোগ করুন।"); }
      await showDashboard();
    } catch (error) { status(error.message || "লগইন ব্যর্থ হয়েছে।", true); }
    finally { setBusy(submit,false); }
  });
  content.querySelector("#sr-register").addEventListener("click", showRegister);
}
function showRegister() {
  open("Admin account registration", '<p>অ্যাকাউন্ট তৈরি করা যাবে, তবে Main Admin অনুমোদন না দেওয়া পর্যন্ত Admin Dashboard ব্যবহার করা যাবে না।</p>'+
    '<form id="sr-register-form">'+field("sr-new-name","আপনার নাম","text","","required maxlength=60")+
    field("sr-new-email","Gmail ঠিকানা","email","","required autocomplete=email")+
    field("sr-new-password","পাসওয়ার্ড (কমপক্ষে ১০ অক্ষর)","password","","required minlength=10 autocomplete=new-password")+
    '<button class="sr-btn gold" type="submit">অ্যাকাউন্ট তৈরি করুন</button></form>'+messageBlock+
    '<button type="button" class="sr-btn ghost" id="sr-back-login">লগইনে ফিরে যান</button>');
  content.querySelector("#sr-back-login").addEventListener("click", showAuth);
  content.querySelector("#sr-register-form").addEventListener("submit", async e => {
    e.preventDefault(); const submit=e.submitter; setBusy(submit,true);
    try {
      ensureConfigured();
      const email=content.querySelector("#sr-new-email").value.trim().toLowerCase();
      const password=content.querySelector("#sr-new-password").value;
      const username=content.querySelector("#sr-new-name").value.trim();
      if (!email.endsWith("@gmail.com")) throw new Error("শুধু Gmail ঠিকানা ব্যবহার করুন।");
      if (password.length < 10) throw new Error("পাসওয়ার্ড কমপক্ষে ১০ অক্ষরের হতে হবে।");
      const { error }=await db.auth.signUp({email,password,options:{data:{display_name:username}}});
      if (error) throw error;
      status("নিবন্ধন অনুরোধ পাঠানো হয়েছে। Gmail-এর verification link নিশ্চিত করুন। এরপর Main Admin-কে আপনার Gmail ঠিকানা দিয়ে Admin হিসেবে যুক্ত করতে বলুন।");
    } catch(error) { status(error.message || "নিবন্ধন ব্যর্থ হয়েছে।",true); }
    finally { setBusy(submit,false); }
  });
}

async function showDashboard() {
  let context;
  try { context=await getUserAndAdmin(); }
  catch(error) { open("Admin Dashboard",messageBlock); status(error.message,true); return; }
  if (!context.admin) { await db.auth.signOut(); showAuth(); status("এই অ্যাকাউন্টটি Admin হিসেবে অনুমোদিত নয়।",true); return; }
  const a=context.admin;
  let admins=[];
  if (a.role === "main") {
    try { admins=check(await db.from("admins").select("user_id,email,username,role").order("created_at")); }
    catch(error) { admins=[]; }
  }
  open("Admin Dashboard", '<div class="sr-inline"><span class="sr-status">'+(a.role==="main"?"Main Admin":"Regular Admin")+'</span><span class="sr-meta">'+esc(a.username)+' · '+esc(a.email)+'</span></div>'+
    '<div class="sr-inline" style="margin:14px 0">'+btn("add-result","নতুন ফলাফল যোগ করুন","gold")+btn("refresh-results","ফলাফল তালিকা দেখুন","")+
    btn("logout","লগআউট","ghost")+'</div>'+messageBlock+'<div id="sr-admin-results"></div>'+
    (a.role==="main" ? '<section class="sr-card"><h3>Admin Management</h3><p class="sr-meta">সর্বোচ্চ ১ Main Admin এবং ৫ Regular Admin। নতুন Admin যুক্ত করার আগে তাকে Supabase Auth-এ অ্যাকাউন্ট তৈরি ও ইমেইল যাচাই করতে হবে।</p><div id="sr-admin-list"></div>'+
      '<form id="sr-add-admin" style="margin-top:12px">'+field("sr-admin-email","যাচাইকৃত Admin-এর Gmail","email","","required")+
      field("sr-admin-name","Admin username")+'<button class="sr-btn gold" type="submit">Regular Admin যুক্ত করুন</button></form></section>' :
      '<p class="sr-meta">আপনি চাইলে Admin টিম থেকে নিজে বের হয়ে যেতে পারেন।</p>'+btn("leave-team","Admin টিম ছাড়ুন","danger")));
  await loadResultList();
  if (a.role === "main") {
    const list=content.querySelector("#sr-admin-list");
    list.innerHTML=admins.map(x=>'<div class="sr-admin-row"><span>'+esc(x.username)+' · '+esc(x.email)+' <small>('+esc(x.role)+')</small></span>'+
      (x.role==="regular" ? '<button class="sr-btn danger" data-remove-admin="'+esc(x.user_id)+'">Remove</button>' : '')+'</div>').join("") || '<div class="sr-empty">কোনো Admin নেই</div>';
    content.querySelector("#sr-add-admin").addEventListener("submit",async e=>{
      e.preventDefault();const submit=e.submitter;setBusy(submit,true);
      try {
        const email=content.querySelector("#sr-admin-email").value.trim().toLowerCase();
        const username=content.querySelector("#sr-admin-name").value.trim();
        if(!email.endsWith("@gmail.com")||!username) throw new Error("সঠিক Gmail ও username দিন।");
        check(await db.rpc("admin_add_regular",{p_email:email,p_username:username}));
        await showDashboard(); status("Regular Admin যুক্ত হয়েছে।");
      } catch(error) { status(error.message || "Admin যুক্ত করা যায়নি।",true); }
      finally { setBusy(submit,false); }
    });
    list.addEventListener("click",async e=>{
      const b=e.target.closest("[data-remove-admin]");if(!b)return;
      if(!confirm("এই Regular Admin-কে সরাতে চান?"))return;
      try { check(await db.rpc("admin_remove_regular",{p_user_id:b.dataset.removeAdmin})); await showDashboard(); status("Admin সরানো হয়েছে."); }
      catch(error){status(error.message,true);}
    });
  }
  content.querySelector('[data-action="add-result"]').addEventListener("click",()=>showResultForm());
  content.querySelector('[data-action="refresh-results"]').addEventListener("click",loadResultList);
  content.querySelector('[data-action="logout"]').addEventListener("click",async()=>{await db.auth.signOut();showAuth();status("লগআউট সম্পন্ন হয়েছে।");});
  const leave=content.querySelector('[data-action="leave-team"]');
  if(leave) leave.addEventListener("click",async()=>{if(!confirm("আপনি কি Admin টিম ছাড়তে চান?"))return;try{check(await db.rpc("admin_leave_team"));await db.auth.signOut();showAuth();status("আপনি Admin টিম ছেড়েছেন।");}catch(error){status(error.message,true);}});
}

async function loadResultList() {
  const target=content.querySelector("#sr-admin-results");if(!target)return;
  target.innerHTML='<p class="sr-meta">ফলাফল লোড হচ্ছে…</p>';
  try {
    const rows=check(await db.from("results").select("*").order("created_at",{ascending:false}).limit(100));
    target.innerHTML='<h3>প্রকাশিত ও সংরক্ষিত ফলাফল</h3>'+(rows.length?rows.map(r=>'<div class="sr-admin-row"><span><b>'+esc(r.student)+'</b><br><small>'+esc(r.roll)+' · '+esc(r.class)+' · '+esc(r.exam)+'</small></span>'+
      '<span class="sr-inline"><button class="sr-btn ghost" data-edit-result="'+r.id+'">Edit</button><button class="sr-btn danger" data-delete-result="'+r.id+'">Delete</button></span></div>').join(""):'<div class="sr-empty">এখনো কোনো ফলাফল যোগ করা হয়নি।</div>');
    target.onclick=async e=>{
      const edit=e.target.closest("[data-edit-result]"),del=e.target.closest("[data-delete-result]");
      if(edit){const row=rows.find(x=>String(x.id)===edit.dataset.editResult);if(row)showResultForm(row);}
      if(del){if(!confirm("এই ফলাফলটি স্থায়ীভাবে মুছে ফেলবেন?"))return;try{check(await db.from("results").delete().eq("id",del.dataset.deleteResult));await loadResultList();status("ফলাফল মুছে ফেলা হয়েছে।");}catch(error){status(error.message,true);}}
    };
  } catch(error) { target.innerHTML='<div class="sr-empty">'+esc(error.message||"ফলাফল লোড করা যায়নি")+'</div>'; }
}
function showResultForm(row=null) {
  const marksText=row?.marks?Object.entries(row.marks).map(([k,v])=>k+": "+v).join("\n"):"";
  open(row?"ফলাফল সম্পাদনা":"নতুন ফলাফল যোগ", '<form id="sr-result-form">'+
    '<div class="sr-grid">'+field("sr-student","শিক্ষার্থীর নাম","text",row?.student||"","required maxlength=100")+
    field("sr-roll-field","রোল নম্বর","text",row?.roll||"","required maxlength=40")+
    field("sr-class","শ্রেণি / জামাত","text",row?.class||"","required maxlength=80")+
    field("sr-exam","পরীক্ষার নাম","text",row?.exam||"","required maxlength=100")+
    field("sr-grade","গ্রেড","text",row?.grade||"","required maxlength=10")+
    field("sr-gpa","GPA (০–৫)","number",row?.gpa??"","required min=0 max=5 step=0.01")+'</div>'+
    '<div class="sr-field"><label for="sr-marks">বিষয়ভিত্তিক নম্বর (প্রতি লাইনে বিষয়: নম্বর)</label><textarea id="sr-marks" required placeholder="আরবি: ৮৫&#10;বাংলা: ৯০">'+esc(marksText)+'</textarea></div>'+
    '<div class="sr-inline"><label><input id="sr-passed" type="checkbox" '+(row?.passed?"checked":"")+' style="width:auto"> উত্তীর্ণ</label>'+
    '<label><input id="sr-published" type="checkbox" '+(row ? (row.published?"checked":"") : "checked")+' style="width:auto"> প্রকাশ করুন</label></div>'+
    '<p class="sr-meta">মোট নম্বর বিষয়ভিত্তিক নম্বর থেকে ডেটাবেসে স্বয়ংক্রিয়ভাবে গণনা হবে।</p>'+
    '<button class="sr-btn gold" type="submit">সংরক্ষণ করুন</button><button class="sr-btn ghost" type="button" id="sr-cancel-form">ফিরে যান</button></form>'+messageBlock);
  content.querySelector("#sr-cancel-form").addEventListener("click",showDashboard);
  content.querySelector("#sr-result-form").addEventListener("submit",async e=>{
    e.preventDefault();const submit=e.submitter;setBusy(submit,true);
    try {
      const val=id=>content.querySelector("#"+id).value.trim();
      const marks={};
      for(const line of content.querySelector("#sr-marks").value.split("\n").filter(x=>x.trim())){
        const idx=line.lastIndexOf(":");if(idx<1)throw new Error("নম্বরের লাইনটি বিষয়: নম্বর ফরম্যাটে লিখুন।");
        const subject=line.slice(0,idx).trim(),raw=line.slice(idx+1).trim().replace(/[০-৯]/g,d=>"০১২৩৪৫৬৭৮৯".indexOf(d));
        const score=Number(raw);if(!subject||!Number.isFinite(score)||score<0||score>100)throw new Error("প্রতিটি বিষয়ের নম্বর ০ থেকে ১০০-এর মধ্যে হতে হবে।");
        if(Object.hasOwn(marks,subject))throw new Error("একই বিষয় একাধিকবার লেখা হয়েছে: "+subject);
        marks[subject]=score;
      }
      if(!Object.keys(marks).length)throw new Error("কমপক্ষে একটি বিষয়ের নম্বর লিখুন।");
      const gpa=Number(val("sr-gpa"));if(!Number.isFinite(gpa)||gpa<0||gpa>5)throw new Error("GPA ০ থেকে ৫-এর মধ্যে দিন।");
      const payload={student:val("sr-student"),roll:val("sr-roll-field"),class:val("sr-class"),exam:val("sr-exam"),marks,grade:val("sr-grade"),gpa,passed:content.querySelector("#sr-passed").checked,published:content.querySelector("#sr-published").checked};
      if(Object.values(payload).some(x=>x===""||x===null))throw new Error("সব আবশ্যক তথ্য পূরণ করুন।");
      if(row) check(await db.from("results").update(payload).eq("id",row.id));
      else check(await db.from("results").insert(payload));
      await showDashboard();status("ফলাফল সফলভাবে সংরক্ষণ হয়েছে।");
    } catch(error){status(error.message||"সংরক্ষণ করা যায়নি।",true);}
    finally{setBusy(submit,false);}
  });
}

actions.querySelector("#sr-results").addEventListener("click",showResults);
actions.querySelector("#sr-login").addEventListener("click",async()=>{
  try { const {admin}=await getUserAndAdmin(); if(admin) await showDashboard(); else showAuth(); }
  catch { showAuth(); }
});
/* Route direct #result visits into the Supabase-backed search as well. */
if (location.hash === "#result") {
  history.replaceState(null, "", location.pathname + location.search);
  showResults();
}
/* Use the existing site's Results navigation link without replacing the original page sections. */
document.querySelectorAll('a[href="#result"]').forEach(link=>{
  link.addEventListener("click",e=>{e.preventDefault();history.replaceState(null,"",location.pathname+location.search);showResults();});
});
