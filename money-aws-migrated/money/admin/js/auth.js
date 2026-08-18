/**
 * AWS Cognito login client. UI/HTML remains unchanged.
 */
const CONFIG = Object.freeze({
  redirectTo: 'index.html',
  selectors: { form:'#login-form', email:'#login-email', password:'#login-password',
    error:'#login-error', submitBtn:'#login-submit-btn' }
});
const els = {};
Object.entries(CONFIG.selectors).forEach(([key, selector]) => { els[key] = document.querySelector(selector); });

function showError(message) { if (els.error) { els.error.textContent = message; els.error.classList.add('is-visible'); } }
function hideError() { if (els.error) els.error.classList.remove('is-visible'); }
function setSubmitting(v) { if (els.submitBtn) { els.submitBtn.disabled=v; els.submitBtn.innerHTML=v ? '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Signing in...' : 'Sign In'; } }

async function login(email, password) {
  const response = await fetch('/api/auth/login', {
    method:'POST', headers:{'Content-Type':'application/json','Accept':'application/json'},
    body:JSON.stringify({email,password})
  });
  const data = await response.json().catch(()=>({}));
  if (!response.ok) { const e=new Error(data.message || 'Unable to sign in. Please try again.'); e.code=data.code; throw e; }
  localStorage.setItem('siddhi_access_token', data.accessToken);
  localStorage.setItem('siddhi_refresh_token', data.refreshToken || '');
  localStorage.setItem('siddhi_admin_email', email);
}

async function handleLoginSubmit(event) {
  event.preventDefault(); hideError();
  const email=els.email.value.trim(), password=els.password.value;
  if(!email||!password){showError('Please enter both your email and password.');return;}
  setSubmitting(true);
  try { await login(email,password); window.location.href=CONFIG.redirectTo; }
  catch(err){ console.error('[Siddhi Traders Admin] Login failed:',err); showError(err.message); setSubmitting(false); }
}
function init(){
  if(!els.form) return;
  if(localStorage.getItem('siddhi_access_token')) window.location.href=CONFIG.redirectTo;
  els.form.addEventListener('submit',handleLoginSubmit);
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
