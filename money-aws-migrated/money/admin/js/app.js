/**
 * AWS-backed admin SPA bootstrap. Visual shell and routes are unchanged.
 */
import { auth } from '../../js/aws-config.js';
import { Router } from './router.js';
import { ROUTES, NAV_ITEMS } from './constants.js';
import { renderSidebar, setActiveNavLink } from './components/sidebar.js';
import { renderTopbar } from './components/topbar.js';
import dashboardView from './features/dashboard/dashboard.js';
import productsView from './features/products/products.js';
import categoriesView from './features/categories/categories.js';
import brandsView from './features/brands/brands.js';
import settingsView from './features/settings/settings.js';

const els=Object.freeze({sidebarMount:document.getElementById('admin-sidebar-mount'),topbarMount:document.getElementById('admin-topbar-mount'),appView:document.getElementById('app-view'),loadingOverlay:document.getElementById('admin-loading-overlay'),sidebar:document.getElementById('admin-sidebar'),sidebarBackdrop:document.getElementById('admin-sidebar-backdrop')});
const routes=Object.freeze({[ROUTES.dashboard]:dashboardView,[ROUTES.products]:productsView,[ROUTES.categories]:categoriesView,[ROUTES.brands]:brandsView,[ROUTES.settings]:settingsView,notFound:{render(container){container.innerHTML='<div class="glass-card p-4 text-center"><h2 class="h5">Page not found</h2><a href="#/dashboard" class="btn admin-btn-primary mt-2">Back to Dashboard</a></div>';}}});

function bindLogout(){document.querySelectorAll('[data-logout]').forEach(el=>el.addEventListener('click',async e=>{e.preventDefault();localStorage.removeItem('siddhi_access_token');localStorage.removeItem('siddhi_refresh_token');localStorage.removeItem('siddhi_admin_email');window.location.href='login.html';}));}
function bindMobileSidebarToggle(){const t=document.getElementById('sidebar-toggle-btn');if(!t||!els.sidebar||!els.sidebarBackdrop)return;const close=()=>{els.sidebar.classList.remove('is-open');els.sidebarBackdrop.classList.remove('is-visible');};t.addEventListener('click',()=>{els.sidebar.classList.toggle('is-open');els.sidebarBackdrop.classList.toggle('is-visible');});els.sidebarBackdrop.addEventListener('click',close);window.addEventListener('hashchange',close);}
function initShell(user){els.sidebarMount.innerHTML=renderSidebar(NAV_ITEMS);els.topbarMount.innerHTML=renderTopbar(user);bindLogout();bindMobileSidebarToggle();const router=new Router(routes,els.appView,{onNavigate:r=>setActiveNavLink(r)});router.start();els.loadingOverlay.classList.add('is-hidden');}
if(auth.currentUser) initShell(auth.currentUser); else window.location.href='login.html';
