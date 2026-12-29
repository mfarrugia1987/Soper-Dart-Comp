import { auth, onAuthStateChanged, signOut, loginGoogle, loginEmail, registerEmail, getMembership } from './firebase.js';
const gate = document.getElementById('auth-gate');
const app = document.getElementById('app');
let loaded = false;
function message(text) { const p=gate.querySelector('#auth-message'); if(p) p.textContent=text; }
function showLogin() {
  app.hidden=true; gate.hidden=false;
  gate.innerHTML=`<section class="card auth-card"><h1>Soper Dart Comp</h1><p>Sign in to your family championship.</p>
    <button class="btn btn-primary btn-block" id="google-login">Continue with Google</button>
    <form id="email-login" class="stack-sm"><label>Email <input class="input" name="email" type="email" required autocomplete="email"></label>
    <label>Password <input class="input" name="password" type="password" minlength="6" required autocomplete="current-password"></label>
    <button class="btn btn-secondary" type="submit" name="action" value="login">Sign in</button>
    <button class="btn btn-ghost" type="submit" name="action" value="register">Create account</button></form>
    <p class="text-sm" id="auth-message" role="status"></p></section>`;
  gate.querySelector('#google-login').addEventListener('click',async()=>{try{await loginGoogle();}catch(e){message(e.message);}});
  gate.querySelector('#email-login').addEventListener('submit',async e=>{
    e.preventDefault(); const form=e.currentTarget; const email=form.elements.email.value.trim(); const password=form.elements.password.value;
    try { if(e.submitter?.value==='register') await registerEmail(email,password); else await loginEmail(email,password); }
    catch(err){message(err.message);}
  });
}
function showPending(user, detail='') {
  app.hidden=true;gate.hidden=false;
  gate.innerHTML=`<section class="card auth-card"><h1>Approval needed</h1><p>Your account is signed in but has not yet been approved for the family competition.</p><p class="text-sm">Give Mark this account ID so he can approve you in Firebase:</p><code id="uid-display"></code><p class="text-sm" id="auth-message"></p><button class="btn btn-secondary" id="sign-out">Sign out</button></section>`;
  gate.querySelector('#uid-display').textContent=user.uid;
  message(detail);
  gate.querySelector('#sign-out').onclick=()=>signOut(auth);
}
onAuthStateChanged(auth,async user=>{
  if(!user){showLogin();return;}
  try {
    const membership=await getMembership(user.uid);
    if(!membership){showPending(user);return;}
    gate.hidden=true;app.hidden=false;
    window.soperMember={uid:user.uid,role:membership.role==='admin'?'admin':'member'};
    if(!loaded){loaded=true;await import('./app.js');}
  }catch(e){showPending(user,'Could not verify membership: '+e.message);}
});
