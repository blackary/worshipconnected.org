const identity = window.netlifyIdentity;
const login = document.getElementById('login');
function account(user) {
  login.textContent=user?'Sign out · '+user.email:'Sign in with Netlify Identity';
  document.querySelectorAll('[data-auth]').forEach(b=>b.disabled=!user);
}
if(identity) {
  identity.on('init',account);
  identity.on('login',user=>{identity.close();account(user);window.dispatchEvent(new Event('signed-in'));});
  identity.on('logout',()=>location.reload());
  login.onclick=()=>identity.currentUser()?identity.logout():identity.open('login');
  account(identity.currentUser());
} else {
  login.textContent='Identity unavailable. Reload to retry.';
  login.disabled=true;
}
