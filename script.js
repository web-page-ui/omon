/* ═══════════════════════════════════════════════════════
   ManageHub — Script v3
   ═══════════════════════════════════════════════════════ */

// ── XSS-safe escaping ─────────────────────────────────────────────────────────
function esc(str) {
    return String(str ?? '')
        .replace(/&/g,'&amp;').replace(/</g,'&lt;')
        .replace(/>/g,'&gt;').replace(/"/g,'&quot;')
        .replace(/'/g,'&#39;');
}

// ── Toast ─────────────────────────────────────────────────────────────────────
let _toastTimer = null;
function showToast(msg, type = 'info') {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = `toast ${type} show`;
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

// ── Password toggle ───────────────────────────────────────────────────────────
function togglePw(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const hidden = inp.type === 'password';
    inp.type = hidden ? 'text' : 'password';
    btn.textContent = hidden ? '🙈' : '👁';
}

// ── Theme ─────────────────────────────────────────────────────────────────────
let themeTransitionTimer = null;

function setThemeTransitionState(enable) {
    const body = document.body;
    if (!body) return;
    const DURATION = 260; // slightly above CSS --theme-dur for safety
    if (enable) {
        body.classList.add('theme-switching');
        clearTimeout(themeTransitionTimer);
        themeTransitionTimer = setTimeout(() => body.classList.remove('theme-switching'), DURATION);
        return;
    }
    clearTimeout(themeTransitionTimer);
    body.classList.remove('theme-switching');
}

function applyTheme(theme, options = {}) {
    const el = (id) => document.getElementById(id);
    const doApply = () => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('mh_theme', theme);
        const dark = theme === 'dark';
        const icon  = dark ? '☀️' : '🌙';
        const label = dark ? 'Light Mode' : 'Dark Mode';
        if (el('themeIcon'))     el('themeIcon').textContent     = icon;
        if (el('themeLabel'))    el('themeLabel').textContent    = label;
        if (el('topbarThemeBtn')) el('topbarThemeBtn').textContent = icon;
    };

    if (options.animate !== false) {
        // Ensure the transition class is present before changing the theme attribute
        setThemeTransitionState(true);
        requestAnimationFrame(() => requestAnimationFrame(doApply));
    } else {
        doApply();
    }

    // Update chart colors in-place to avoid heavy chart teardown on mode toggle.
    refreshChartsForTheme();

    // If charts do not exist yet but dashboard is active, create them after theme change.
    const dashboardActive = document.getElementById('dashboard')?.classList.contains('active');
    if (dashboardActive && (!inventoryChart || !ordersChart)) {
        try { renderDashboardCharts(); } catch(e) {}
    }
}
function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(cur === 'light' ? 'dark' : 'light', { animate: true });
}
function initTheme() {
    const saved = localStorage.getItem('mh_theme');
    if (saved) { applyTheme(saved, { animate: false }); return; }
    applyTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', { animate: false });
}

// ── Storage ───────────────────────────────────────────────────────────────────
const SK = { users:'mh_users', pending:'mh_pending', inventory:'mh_inv', orders:'mh_orders', activity:'mh_activity', suppliers:'mh_suppliers' };
function saveToStorage() {
    try {
        localStorage.setItem(SK.users,     JSON.stringify(users));
        localStorage.setItem(SK.pending,   JSON.stringify(pendingRequests));
        localStorage.setItem(SK.inventory, JSON.stringify(inventory));
        localStorage.setItem(SK.orders,    JSON.stringify(orders));
        localStorage.setItem(SK.activity,  JSON.stringify(activityLog));
        localStorage.setItem(SK.suppliers, JSON.stringify(suppliers));
    } catch(e) {}
}
function loadFromStorage() {
    try {
        const u=localStorage.getItem(SK.users);     if(u) users           =JSON.parse(u);
        const p=localStorage.getItem(SK.pending);   if(p) pendingRequests =JSON.parse(p);
        const i=localStorage.getItem(SK.inventory); if(i) inventory       =JSON.parse(i);
        const o=localStorage.getItem(SK.orders);    if(o) orders          =JSON.parse(o);
        const a=localStorage.getItem(SK.activity);  if(a) activityLog     =JSON.parse(a);
        const s=localStorage.getItem(SK.suppliers); if(s) suppliers       =JSON.parse(s);
    } catch(e) {}
}

// ── Hashing ───────────────────────────────────────────────────────────────────
async function hashPassword(plain) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(plain));
    return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function checkPassword(plain, hashed) { return (await hashPassword(plain)) === hashed; }

// ── Default data ──────────────────────────────────────────────────────────────
// SHA-256 of "admin123"
let users = [{ id:1, name:"Admin User", username:"admin", email:"admin@managehub.com",
    password:"240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9",
    role:"Admin", status:"Active", requestedOn:null }];

let pendingRequests = [];
let currentUser = null;

let inventory = [
    { id:1, name:"Wireless Mouse",      category:"Electronics", price:25.00,  qty:50  },
    { id:2, name:"Mechanical Keyboard", category:"Electronics", price:120.00, qty:15  },
    { id:3, name:"USB-C Cable",         category:"Accessories", price:10.00,  qty:100 },
    { id:4, name:"Monitor Stand",       category:"Furniture",   price:45.00,  qty:20  },
    { id:5, name:"Webcam HD",           category:"Electronics", price:75.00,  qty:8   },
];

let orders = [
    { id:1001, customer:"John Doe",    productId:1, product:"Wireless Mouse",      qty:2, total:50.00,  status:"Pending",    address:"123 Main St, New York, NY",       createdAt:"2025-01-10T10:00:00" },
    { id:1002, customer:"Jane Smith",  productId:2, product:"Mechanical Keyboard", qty:1, total:120.00, status:"Shipped",    address:"456 Oak Ave, Los Angeles, CA",    createdAt:"2025-01-12T11:30:00" },
    { id:1003, customer:"Bob Johnson", productId:3, product:"USB-C Cable",         qty:3, total:30.00,  status:"Processing", address:"789 Pine Rd, Chicago, IL",        createdAt:"2025-01-14T09:15:00" },
    { id:1004, customer:"Alice Brown", productId:5, product:"Webcam HD",           qty:1, total:75.00,  status:"Delivered",  address:"321 Elm St, Houston, TX",         createdAt:"2025-01-15T14:00:00" },
];

let activityLog = [];
let lowStockThreshold = 10;

let suppliers = [
    { id:1, name:"TechParts Inc.",    contact:"Sarah Lee",    email:"sarah@techparts.com",   leadTime:5,  products:"Wireless Mouse, Webcam HD",           notes:"Preferred vendor" },
    { id:2, name:"KeyboardWorld",     contact:"Mike Torres",  email:"mike@kbworld.com",      leadTime:10, products:"Mechanical Keyboard",                notes:"Bulk discount >50 units" },
    { id:3, name:"CableSupply Co.",   contact:"Amy Chen",     email:"amy@cablesupply.com",   leadTime:3,  products:"USB-C Cable",                        notes:"Fast shipping" },
    { id:4, name:"OfficeFurnishings", contact:"David Park",   email:"david@officefurn.com",  leadTime:14, products:"Monitor Stand",                     notes:"Lead time varies by season" },
];

// Dashboard date filter state
let dashFilterFrom = null;
let dashFilterTo   = null;

// ══════════════════════════════════════════════════════════
// AUTH
// ══════════════════════════════════════════════════════════
function showAuth(type) {
    document.getElementById('login-box').style.display    = type==='register' ? 'none'  : 'block';
    document.getElementById('register-box').style.display = type==='register' ? 'block' : 'none';
    ['login-error','register-error','register-success'].forEach(id => {
        const el = document.getElementById(id); if(el) el.style.display='none';
    });
}
function showMsg(id, txt) { const el=document.getElementById(id); if(el){el.textContent=txt;el.style.display='block';} }
function hideMsg(id)       { const el=document.getElementById(id); if(el) el.style.display='none'; }

async function handleLogin(event) {
    event.preventDefault();
    const username = document.getElementById('login-username').value.toLowerCase().trim();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('loginSubmitBtn');
    btn.disabled=true; btn.textContent='Signing in…';
    hideMsg('login-error');

    const user = users.find(u=>u.username===username);
    const ok   = user ? await checkPassword(password, user.password) : false;
    btn.disabled=false; btn.textContent='Sign In';

    if (!ok || !user) { showMsg('login-error','Invalid username or password'); return; }
    if (user.status==='Pending')  { showMsg('login-error','Account pending admin approval.'); return; }
    if (user.status==='Inactive') { showMsg('login-error','Account deactivated. Contact admin.'); return; }

    currentUser = user;
    const nameEl = document.getElementById('user-name');
    if (nameEl) nameEl.textContent = user.name;
    const roleEl = document.getElementById('user-role');
    if (roleEl) roleEl.textContent = user.role;
    const avatarEl = document.getElementById('user-avatar');
    if (avatarEl) avatarEl.textContent = user.name.charAt(0).toUpperCase();

    applyPermissions();
    document.getElementById('login-overlay').style.display='none';
    hideAddProductModal();
    document.getElementById('main-app').style.display='block';
    addActivity('Auth',`${user.role} (${user.name}) logged in`);
    init();
    showSection('dashboard');
}

async function handleRegister(event) {
    event.preventDefault();
    const name=document.getElementById('reg-name').value.trim();
    const username=document.getElementById('reg-username').value.toLowerCase().trim();
    const email=document.getElementById('reg-email').value.trim();
    const password=document.getElementById('reg-password').value;
    const btn=document.getElementById('registerSubmitBtn');
    hideMsg('register-error'); hideMsg('register-success');

    if (!name||!username||!password) { showMsg('register-error','Fill in all required fields.'); return; }
    if (password.length<6) { showMsg('register-error','Password must be at least 6 characters.'); return; }
    if (users.find(u=>u.username===username)) { showMsg('register-error','Username already exists.'); return; }
    if (email && users.find(u=>u.email===email)) { showMsg('register-error','Email already registered.'); return; }
    if (email && pendingRequests.find(p=>p.email===email)) { showMsg('register-error','A request with this email is already pending.'); return; }

    btn.disabled=true; btn.textContent='Submitting…';
    const hashed=await hashPassword(password);
    btn.disabled=false; btn.textContent='Submit Request';

    pendingRequests.push({id:Date.now(),name,username,email,password:hashed,requestedOn:new Date().toLocaleDateString()});
    saveToStorage();
    showMsg('register-success','Request submitted! An admin will review it.');
    document.getElementById('register-form').reset();
    addActivity('Auth',`Registration request from ${name}`);
}

function handleLogout() {
    if (currentUser) addActivity('Auth',`${currentUser.role} (${currentUser.name}) logged out`);
    currentUser=null;
    document.getElementById('login-form').reset();
    hideMsg('login-error');
    document.getElementById('login-overlay').style.display='flex';
    document.getElementById('main-app').style.display='none';
    const ov=document.getElementById('sidebarOverlay');
    if(ov) ov.classList.remove('show');
}

// ══════════════════════════════════════════════════════════
// PERMISSIONS
// ══════════════════════════════════════════════════════════
function applyPermissions() {
    const role=currentUser.role;
    const isStaff=role==='Staff', isAdmin=role==='Admin', isManager=role==='Manager';
    setVis('admin-nav-section', isAdmin);
    setVis('add-product-btn',   !isStaff);
    setVis('create-order-card', !isStaff);
    setVis('add-supplier-btn',  !isStaff);
    // Staff cannot see Activity Log nav; Manager can (but filtered to staff-only entries in renderActivityLog)
    setVis('nav-activity-btn',  !isStaff);
}
function setVis(id,show) { const el=document.getElementById(id); if(el) el.style.display=show?'':'none'; }

// ══════════════════════════════════════════════════════════
// WARNINGS — badges on nav + topbar pills + section alerts
// ══════════════════════════════════════════════════════════
function updateWarnings() {
    const lowStockItems = inventory.filter(i=>(i.qty||0)<=lowStockThreshold);
    const pendingOrders = orders.filter(o=>o.status==='Pending');
    const processingShipping = orders.filter(o=>o.status==='Processing');

    // Nav badges
    updateNavBadge('navBadgeInventory', lowStockItems.length);
    updateNavBadge('navBadgeOrders',    pendingOrders.length);
    updateNavBadge('navBadgeShipping',  processingShipping.length);

    // Topbar warning pills
    const topbarWarn = document.getElementById('topbarWarnings');
    if (topbarWarn) {
        let pills = '';
        if (lowStockItems.length)
            pills += `<span class="warn-pill warning" onclick="showSection('inventory')" title="Click to view">⚠ ${lowStockItems.length} low stock</span>`;
        if (pendingOrders.length)
            pills += `<span class="warn-pill" onclick="showSection('orders')" title="Click to view">🔴 ${pendingOrders.length} pending order${pendingOrders.length>1?'s':''}</span>`;
        topbarWarn.innerHTML = pills;
    }

    // Section-level alert banners
    renderSectionAlert('inventoryAlerts', lowStockItems.length
        ? { title:'⚠ Low Stock Alert', items: lowStockItems.map(i=>`${i.name} (${i.qty} left)`), warn:true }
        : null);
    renderSectionAlert('ordersAlerts', pendingOrders.length
        ? { title:`🔴 ${pendingOrders.length} order${pendingOrders.length>1?'s':''} awaiting processing`, items:[], warn:false }
        : null);
    renderSectionAlert('shippingAlerts', processingShipping.length
        ? { title:`📦 ${processingShipping.length} shipment${processingShipping.length>1?'s':''} ready to ship`, items:[], warn:false }
        : null);
    renderSectionAlert('dashboardAlerts',
        (lowStockItems.length || pendingOrders.length)
        ? { title:'System Alerts', items:[
                ...lowStockItems.map(i=>`⚠ ${i.name}: only ${i.qty} left`),
                ...(pendingOrders.length?[`🔴 ${pendingOrders.length} order${pendingOrders.length>1?'s':''} pending`]:[])
            ], warn:true
          }
        : null);
}

function updateNavBadge(id, count) {
    const el=document.getElementById(id);
    if (!el) return;
    if (count>0) { el.textContent=count; el.style.display=''; }
    else         { el.style.display='none'; }
}

function renderSectionAlert(id, data) {
    const el=document.getElementById(id);
    if (!el) return;
    if (!data) { el.style.display='none'; return; }
    el.style.display='';
    el.innerHTML = `<strong>${esc(data.title)}</strong>
        ${data.items.length ? `<div class="alert-items">${data.items.map(i=>`<span class="alert-item${data.warn?' warn':''}">${esc(i)}</span>`).join('')}</div>` : ''}`;
}

// ══════════════════════════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════════════════════════
const SECTION_NAMES = {
    dashboard:'Dashboard', 'staff-dashboard':'My Tasks',
    inventory:'Inventory', orders:'Orders',
    shipping:'Shipping', activity:'Activity Log',
    users:'User Management', suppliers:'Suppliers'
};

function showSection(id) {
    if (id==='users' && (!currentUser || currentUser.role!=='Admin')) {
        showToast('Access denied — Admins only.','error'); return;
    }
    if (id==='activity' && currentUser?.role==='Staff') {
        showToast('Access denied — Staff cannot view Activity Log.','error'); return;
    }
    // Redirect staff to their own dashboard
    if (id==='dashboard' && currentUser?.role==='Staff') id='staff-dashboard';

    document.querySelectorAll('.section').forEach(s=>s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));

    const sec=document.getElementById(id);
    if (sec) sec.classList.add('active');
    // For staff-dashboard, highlight the dashboard nav btn
    const btnId = id==='staff-dashboard' ? 'dashboard' : id;
    const btn=document.querySelector(`.nav-btn[data-section="${btnId}"]`);
    if (btn) btn.classList.add('active');
    const bc=document.getElementById('topbarBreadcrumb');
    if (bc) bc.textContent=SECTION_NAMES[id]||id;

    // Close mobile sidebar
    if (window.innerWidth<=1024) {
        document.getElementById('sidebar')?.classList.remove('showing');
        document.getElementById('sidebarOverlay')?.classList.remove('show');
    }

    // Render
    if (id==='dashboard')        { updateDashboard(); }
    if (id==='staff-dashboard')  { updateStaffDashboard(); }
    if (id==='inventory')        { renderInventory(); }
    if (id==='orders')           { renderOrders(); updateProductDropdown(); }
    if (id==='shipping')         { renderShipping(); }
    if (id==='activity')         { renderActivityLog(); }
    if (id==='users')            { renderUserManagement(); }
    if (id==='suppliers')        { renderSuppliers(); }
    updateWarnings();
}

// ══════════════════════════════════════════════════════════
// DASHBOARD
// ══════════════════════════════════════════════════════════
function applyDashboardFilter() {
    dashFilterFrom = document.getElementById('filterDateFrom')?.value || null;
    dashFilterTo   = document.getElementById('filterDateTo')?.value   || null;
    updateDashboard();
}
function clearDashboardFilter() {
    dashFilterFrom=null; dashFilterTo=null;
    const f=document.getElementById('filterDateFrom'); if(f) f.value='';
    const t=document.getElementById('filterDateTo');   if(t) t.value='';
    updateDashboard();
}

function getFilteredOrders() {
    if (!dashFilterFrom && !dashFilterTo) return orders;
    return orders.filter(o => {
        const d = o.createdAt ? new Date(o.createdAt) : null;
        if (!d) return true;
        const dateStr = d.toISOString().slice(0,10);
        if (dashFilterFrom && dateStr < dashFilterFrom) return false;
        if (dashFilterTo   && dateStr > dashFilterTo)   return false;
        return true;
    });
}

function updateDashboard() {
    const filtered = getFilteredOrders();
    const low = inventory.filter(i=>(i.qty||0)<=lowStockThreshold);

    const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
    set('statProducts', inventory.length);
    set('statOrders',   filtered.length);
    set('statPending',  filtered.filter(o=>o.status==='Pending').length);
    set('statShipping', filtered.filter(o=>o.status==='Shipped').length);
    set('statLowStock', low.length);

    // Date label
    const lbl=document.getElementById('analyticsDateLabel');
    if (lbl) {
        if (dashFilterFrom||dashFilterTo)
            lbl.textContent=`Filtered: ${dashFilterFrom||'start'} → ${dashFilterTo||'today'}`;
        else lbl.textContent='';
    }

    try { renderDashboardCharts(); } catch(e){}
    updateWarnings();
}

function addActivity(type,description) {
    const by=currentUser?currentUser.name:'System';
    activityLog.unshift({type,description,time:new Date().toLocaleTimeString(),
        date:new Date().toISOString().slice(0,10), by});
    if(activityLog.length>200) activityLog.length=200;
    saveToStorage();
}

// ══════════════════════════════════════════════════════════
// ANALYTICS CHARTS
// ══════════════════════════════════════════════════════════
let inventoryChart=null, ordersChart=null;

function destroyCharts() {
    if(inventoryChart){ inventoryChart.destroy(); inventoryChart=null; }
    if(ordersChart)   { ordersChart.destroy();    ordersChart=null;    }
}

function getChartColors() {
    const isDark = document.documentElement.getAttribute('data-theme')==='dark';
    return {
        text:  isDark ? '#94a3b8' : '#475569',
        grid:  isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)',
        bg:    isDark ? '#1a1d27' : '#ffffff',
    };
}

function refreshChartsForTheme() {
    const { text, grid } = getChartColors();

    if (inventoryChart) {
        if (inventoryChart.options?.scales?.x?.ticks) inventoryChart.options.scales.x.ticks.color = text;
        if (inventoryChart.options?.scales?.y?.ticks) inventoryChart.options.scales.y.ticks.color = text;
        if (inventoryChart.options?.scales?.y?.grid) inventoryChart.options.scales.y.grid.color = grid;
        inventoryChart.update('none');
    }

    if (ordersChart) {
        if (ordersChart.options?.plugins?.legend?.labels) ordersChart.options.plugins.legend.labels.color = text;
        ordersChart.update('none');
    }
}

function renderDashboardCharts() {
    const { text, grid } = getChartColors();
    const filtered = getFilteredOrders();

    const baseFont = { family: "'Inter','Segoe UI',system-ui,sans-serif", size: 12 };
    const tickOpts = { color: text, font: baseFont };
    const gridOpts = { color: grid };

    /* ── 1. Stock by Category (bar) ── */
    const catMap = {};
    inventory.forEach(i=>{ const k=i.category||'Other'; catMap[k]=(catMap[k]||0)+(i.qty||0); });
    const invLabels = Object.keys(catMap);
    const invData   = invLabels.map(l=>catMap[l]);
    const invColors = ['#6366f1','#0ea5e9','#10b981','#f59e0b','#8b5cf6','#ef4444'];

    const invCtx=document.getElementById('inventoryChart');
    if(invCtx){
        const invBgColors = invLabels.map((_,i)=>invColors[i%invColors.length]+'cc');
        const invBorderColors = invLabels.map((_,i)=>invColors[i%invColors.length]);
        if (!inventoryChart) {
            inventoryChart=new Chart(invCtx.getContext('2d'),{
                type:'bar',
                data:{ labels:invLabels, datasets:[{
                    label:'Stock Qty', data:invData,
                    backgroundColor:invBgColors,
                    borderColor:invBorderColors,
                    borderWidth:1, borderRadius:6, borderSkipped:false
                }]},
                options:{
                    responsive:true, maintainAspectRatio:false,
                    plugins:{ legend:{ display:false },
                        tooltip:{ callbacks:{ label:(ctx)=>`${ctx.dataset.label}: ${ctx.parsed.y} units` }}},
                    scales:{
                        x:{ ticks:tickOpts, grid:{ display:false } },
                        y:{ ticks:tickOpts, grid:gridOpts, beginAtZero:true }
                    }
                }
            });
        } else {
            inventoryChart.data.labels = invLabels;
            inventoryChart.data.datasets[0].data = invData;
            inventoryChart.data.datasets[0].backgroundColor = invBgColors;
            inventoryChart.data.datasets[0].borderColor = invBorderColors;
            inventoryChart.options.scales.x.ticks.color = text;
            inventoryChart.options.scales.y.ticks.color = text;
            inventoryChart.options.scales.y.grid.color = grid;
            inventoryChart.update();
        }
    }

    /* ── 2. Orders by Status (doughnut) ── */
    const statuses=['Pending','Processing','Shipped','Delivered','Cancelled'];
    const statusColors=['#f59e0b','#0ea5e9','#8b5cf6','#10b981','#ef4444'];
    const statusCounts=statuses.map(s=>filtered.filter(o=>o.status===s).length);

    const ordCtx=document.getElementById('ordersChart');
    if(ordCtx){
        const ordBgColors = statusColors.map(c=>c+'bb');
        if (!ordersChart) {
            ordersChart=new Chart(ordCtx.getContext('2d'),{
                type:'doughnut',
                data:{ labels:statuses, datasets:[{
                    data:statusCounts,
                    backgroundColor:ordBgColors,
                    borderColor:statusColors,
                    borderWidth:2, hoverOffset:8
                }]},
                options:{
                    responsive:true, maintainAspectRatio:false, cutout:'62%',
                    plugins:{ legend:{ position:'right', labels:{ color:text, font:baseFont, padding:14, boxWidth:12 }}},
                    layout:{ padding:8 }
                }
            });
        } else {
            ordersChart.data.labels = statuses;
            ordersChart.data.datasets[0].data = statusCounts;
            ordersChart.data.datasets[0].backgroundColor = ordBgColors;
            ordersChart.data.datasets[0].borderColor = statusColors;
            ordersChart.options.plugins.legend.labels.color = text;
            ordersChart.update();
        }
    }

}

// ══════════════════════════════════════════════════════════
// INVENTORY
// ══════════════════════════════════════════════════════════
// FIX #7: editingProductId must be null when nothing is being edited
let editingProductId = null;

function showAddProductModal() {
    // Always opens in "Add" mode; edit mode is entered via editProduct()
    editingProductId=null;
    ['prodName','prodCategory','prodPrice','prodQty'].forEach(id=>{ document.getElementById(id).value=''; });
    document.getElementById('modalTitle').textContent    ='Add New Product';
    document.getElementById('addProductBtn').textContent ='Add Product';
    document.getElementById('cancelEditBtn').style.display='none';
    document.getElementById('addProductModal').style.display='flex';
    setTimeout(()=>document.getElementById('prodName').focus(),80);
}

function hideAddProductModal() {
    document.getElementById('addProductModal').style.display='none';
    // Reset edit state regardless of how the modal was closed (close button, Escape, backdrop click)
    editingProductId=null;
    ['prodName','prodCategory','prodPrice','prodQty'].forEach(id=>{ document.getElementById(id).value=''; });
    document.getElementById('addProductBtn').textContent='Add Product';
    document.getElementById('modalTitle').textContent='Add New Product';
    document.getElementById('cancelEditBtn').style.display='none';
}

// FIX #7: modalBackdropClick also just closes, does not cancel edit.
// This means if user clicks outside while editing, it closes but keeps edit state
// so they can re-open and continue editing (better UX than silently resetting).
function modalBackdropClick(e) {
    if (e.target===e.currentTarget) hideAddProductModal();
}

function addProduct() {
    if (currentUser?.role==='Staff') { showToast('Permission denied.','error'); return; }
    const name    =document.getElementById('prodName').value.trim();
    const category=document.getElementById('prodCategory').value.trim();
    const price   =parseFloat(document.getElementById('prodPrice').value);
    const qty     =parseInt(document.getElementById('prodQty').value);

    if (!name||isNaN(price)||price<0||isNaN(qty)||qty<0) {
        showToast('Please fill in Name, Price, and Quantity correctly.','warning'); return;
    }

    if (editingProductId!==null) {
        const prod=inventory.find(p=>p.id===editingProductId);
        if (prod) {
            Object.assign(prod,{name,category,price,qty});
            addActivity('Inventory',`Edited product: ${name}`);
            showToast(`"${name}" updated.`,'success');
        }
        // FIX #7: properly reset edit state after saving
        editingProductId=null;
        document.getElementById('cancelEditBtn').style.display='none';
        document.getElementById('addProductBtn').textContent='Add Product';
    } else {
        const newId=inventory.length>0?Math.max(...inventory.map(i=>i.id))+1:1;
        inventory.push({id:newId,name,category,price,qty});
        addActivity('Inventory',`Added product: ${name}`);
        showToast(`"${name}" added to inventory.`,'success');
    }
    renderInventory(); updateDashboard(); updateProductDropdown(); updateWarnings(); saveToStorage();
    hideAddProductModal();
}

function editProduct(id) {
    if (currentUser?.role==='Staff') { showToast('Permission denied.','error'); return; }
    const prod=inventory.find(p=>p.id===id);
    if (!prod) return;
    editingProductId=id;
    document.getElementById('prodName').value     =prod.name;
    document.getElementById('prodCategory').value =prod.category||'';
    document.getElementById('prodPrice').value    =prod.price;
    document.getElementById('prodQty').value      =prod.qty;
    document.getElementById('modalTitle').textContent    ='Edit Product';
    document.getElementById('addProductBtn').textContent ='Save Changes';
    document.getElementById('cancelEditBtn').style.display='inline-flex';
    document.getElementById('addProductModal').style.display='flex';
    setTimeout(()=>document.getElementById('prodName').focus(),80);
}

function cancelEdit() {
    hideAddProductModal();
}

function deleteProduct(id) {
    if (currentUser?.role==='Staff') { showToast('Permission denied.','error'); return; }
    const prod=inventory.find(p=>p.id===id);
    if (!prod) return;
    showDeleteModal('product', id, prod.name);
}

function updateLowStockThreshold(val) {
    const n=parseInt(val);
    if (!isNaN(n)&&n>=0&&n<=9999) { lowStockThreshold=n; renderInventory(); updateWarnings(); updateDashboard(); }
}

function renderInventory() {
    const tbody=document.getElementById('inventoryTableBody');
    if (!tbody) return;
    const isStaff=currentUser?.role==='Staff';
    const search =document.getElementById('inventorySearch')?.value.trim().toLowerCase()||'';
    const sort   =document.getElementById('inventorySort')?.value||'id-asc';

    let list=inventory.slice();
    if (search) list=list.filter(i=>
        i.name?.toLowerCase().includes(search)||
        i.category?.toLowerCase().includes(search)||
        String(i.id).includes(search));

    switch(sort){
        case 'id-asc':      list.sort((a,b)=>a.id-b.id); break;
        case 'id-desc':     list.sort((a,b)=>b.id-a.id); break;
        case 'name-asc':    list.sort((a,b)=>a.name.localeCompare(b.name)); break;
        case 'name-desc':   list.sort((a,b)=>b.name.localeCompare(a.name)); break;
        case 'category-asc':list.sort((a,b)=>(a.category||'').localeCompare(b.category||'')); break;
        case 'qty-asc':     list.sort((a,b)=>(a.qty||0)-(b.qty||0)); break;
        case 'qty-desc':    list.sort((a,b)=>(b.qty||0)-(a.qty||0)); break;
    }

    if (list.length===0) { tbody.innerHTML=`<tr><td colspan="${isStaff?6:7}" class="empty-cell">No products found.</td></tr>`; return; }

    // Show/hide bulk toolbar and select-all header for staff
    const invBulk = document.getElementById('invBulkActions');
    const invSelAll = document.getElementById('invSelectAll');
    const invSelAllTh = invSelAll?.closest('th');
    if (invBulk) invBulk.style.display = isStaff ? 'none' : (invBulk.style.display === 'flex' ? 'flex' : 'none');
    if (invSelAllTh) invSelAllTh.style.display = isStaff ? 'none' : '';

    tbody.innerHTML=list.map(item=>{
        const isLow=(item.qty||0)<=lowStockThreshold;
        const qtyHtml=isLow?`<span class="qty-badge">${item.qty}</span>`:`${item.qty}`;
        return `<tr class="${isLow?'low-stock':''}">
            ${isStaff ? '' : `<td class="col-check col-check-col"><input type="checkbox" class="inv-check" value="${item.id}" onchange="updateInvBulkBar()"></td>`}
            <td class="col-id" style="color:var(--text-2);font-size:0.8rem;">#${esc(item.id)}</td>
            <td class="col-product"><strong>${esc(item.name)}</strong></td>
            <td class="col-category">${esc(item.category||'—')}</td>
            <td class="col-price">$${Number(item.price).toFixed(2)}</td>
            <td class="col-stock">${qtyHtml}</td>
            <td class="col-actions">${!isStaff?`<button class="btn-sm edit" onclick="editProduct(${item.id})">Edit</button>
                <button class="btn-sm delete" onclick="deleteProduct(${item.id})">Delete</button>`
                :`<span style="color:var(--text-3);font-size:0.8rem;">View only</span>`}</td>
        </tr>`;
    }).join('');

    // Reset select-all
    const sa=document.getElementById('invSelectAll'); if(sa) sa.checked=false;
    updateInvBulkBar();
}

/* ── Inventory bulk selection ── */
function toggleSelectAllInventory(master) {
    document.querySelectorAll('.inv-check').forEach(cb=>{ cb.checked=master.checked; });
    updateInvBulkBar();
}
function updateInvBulkBar() {
    const checks=[...document.querySelectorAll('.inv-check:checked')];
    const bar=document.getElementById('invBulkActions');
    const cnt=document.getElementById('invBulkCount');
    if (!bar||!cnt) return;
    if (checks.length>0) { bar.style.display='flex'; cnt.textContent=`${checks.length} selected`; }
    else bar.style.display='none';
}
function bulkDeleteProducts() {
    if (currentUser?.role==='Staff') { showToast('Permission denied.','error'); return; }
    const ids=[...document.querySelectorAll('.inv-check:checked')].map(cb=>parseInt(cb.value));
    if (!ids.length) return;
    if (!confirm(`Delete ${ids.length} product${ids.length>1?'s':''}? This cannot be undone.`)) return;
    ids.forEach(id=>{ const p=inventory.find(i=>i.id===id); if(p) addActivity('Inventory',`Deleted: ${p.name}`); });
    inventory=inventory.filter(i=>!ids.includes(i.id));
    showToast(`${ids.length} product${ids.length>1?'s':''} deleted.`,'info');
    renderInventory(); updateDashboard(); updateProductDropdown(); updateWarnings(); saveToStorage();
}

function exportInventoryCSV() {
    const h=['ID','Name','Category','Price','Quantity'];
    const r=inventory.map(i=>[i.id,i.name,i.category||'',Number(i.price).toFixed(2),i.qty]);
    downloadCSV([h,...r],`inventory-${today()}.csv`);
    showToast('Inventory exported.','success');
}

// ══════════════════════════════════════════════════════════
// ORDERS
// ══════════════════════════════════════════════════════════
function updateProductDropdown() {
    const sel=document.getElementById('orderProduct');
    if (!sel) return;
    sel.innerHTML='<option value="">Select a product</option>'+
        inventory.map(i=>`<option value="${i.id}">${esc(i.name)} — $${i.price.toFixed(2)} (${i.qty} in stock)</option>`).join('');
}

function createOrder() {
    if (currentUser?.role==='Staff') { showToast('Permission denied.','error'); return; }
    const customer =document.getElementById('orderCustomer').value.trim();
    const address  =document.getElementById('orderAddress').value.trim();
    const productId=parseInt(document.getElementById('orderProduct').value);
    const qty      =parseInt(document.getElementById('orderQty').value);

    if (!customer||!address||!productId||!qty||qty<1) { showToast('Please fill in all order fields.','warning'); return; }
    const product=inventory.find(p=>p.id===productId);
    if (!product||product.qty<qty) { showToast('Insufficient stock!','error'); return; }

    const newId=orders.length>0?Math.max(...orders.map(o=>o.id))+1:1001;
    orders.push({
        id:newId, customer, productId, product:product.name, qty, total:product.price*qty,
        status:'Pending', address,
        createdBy:currentUser.name, createdAt:new Date().toISOString()
    });
    product.qty-=qty;
    addActivity('Order',`Order #${newId} created for ${customer}`);
    showToast(`Order #${newId} created!`,'success');
    renderOrders(); renderInventory(); updateDashboard(); renderShipping(); updateProductDropdown(); updateWarnings(); saveToStorage();
    ['orderCustomer','orderAddress'].forEach(id=>{document.getElementById(id).value='';});
    document.getElementById('orderProduct').value='';
    document.getElementById('orderQty').value='1';
}

function renderOrders() {
    const tbody=document.getElementById('ordersTableBody');
    if (!tbody) return;
    const isStaff=currentUser?.role==='Staff';
    const search=document.getElementById('orderSearch')?.value.trim().toLowerCase()||'';
    const statusFilt=document.getElementById('orderStatusFilter')?.value||'';

    let list=orders.slice();
    if (search)     list=list.filter(o=>String(o.id).includes(search)||o.customer.toLowerCase().includes(search)||o.product.toLowerCase().includes(search));
    if (statusFilt) list=list.filter(o=>o.status===statusFilt);

    if (list.length===0){ tbody.innerHTML=`<tr><td colspan="${isStaff?7:8}" class="empty-cell">No orders found.</td></tr>`; return; }

    // Also update header to hide Update column for staff
    const thead = tbody.closest('table')?.querySelector('thead tr');
    if (thead) {
        const updateTh = thead.querySelector('th.col-update');
        if (updateTh) updateTh.style.display = isStaff ? 'none' : '';
    }

    tbody.innerHTML=list.map(order=>{
        const bc=getStatusBadgeClass(order.status);
        return `<tr>
            <td class="col-order-id" style="color:var(--text-2);font-size:0.8rem;">#${esc(order.id)}</td>
            <td class="col-customer"><strong>${esc(order.customer)}</strong></td>
            <td class="col-product">${esc(order.product)}</td>
            <td class="col-qty">${esc(order.qty)}</td>
            <td class="col-total">$${Number(order.total).toFixed(2)}</td>
            <td class="col-status"><span class="badge ${bc}">${esc(order.status)}</span></td>
            ${isStaff ? '' : `<td class="col-update">
                <select class="status-select" onchange="updateOrderStatus(${order.id},this.value)">
                    ${['Pending','Processing','Shipped','Delivered','Cancelled'].map(s=>
                        `<option value="${s}" ${order.status===s?'selected':''}>${s}</option>`).join('')}
                </select>
            </td>`}
            <td class="col-invoice"><button class="btn-sm edit" onclick="printInvoice(${order.id})">🖨</button></td>
        </tr>`;
    }).join('');
}

function getStatusBadgeClass(status) {
    return {Pending:'bg-pending',Processing:'bg-processing',Shipped:'bg-shipped',Delivered:'bg-delivered',Cancelled:'bg-cancelled'}[status]||'';
}

function updateOrderStatus(id, newStatus) {
    if (currentUser?.role==='Staff') { showToast('Permission denied.','error'); renderOrders(); return; }
    const order=orders.find(o=>o.id===id);
    if (!order) return;
    const old=order.status;

    if (newStatus==='Cancelled'&&old!=='Cancelled') {
        const prod=inventory.find(p=>p.id===order.productId);
        if (prod) { prod.qty+=order.qty; addActivity('Inventory',`Restocked ${order.qty}x ${prod.name} (Order #${id} cancelled)`); }
    }
    if (old==='Cancelled'&&newStatus!=='Cancelled') {
        const prod=inventory.find(p=>p.id===order.productId);
        if (prod) {
            if (prod.qty<order.qty) { showToast(`Not enough stock to reactivate. Only ${prod.qty} left.`,'error'); renderOrders(); return; }
            prod.qty-=order.qty;
            addActivity('Inventory',`Re-allocated ${order.qty}x ${prod.name} (Order #${id} reactivated)`);
        }
    }
    order.status=newStatus;
    order.lastChangedBy=currentUser.name;
    order.lastChangedAt=new Date().toLocaleString();
    addActivity('Order',`Order #${id}: ${old} → ${newStatus}`);
    showToast(`Order #${id} → ${newStatus}.`,'info');
    renderOrders(); renderInventory(); updateDashboard(); renderShipping(); updateWarnings(); saveToStorage();
}

/* ── Order bulk selection ── */
function toggleSelectAllOrders(master) {
    document.querySelectorAll('.ord-check').forEach(cb=>{ cb.checked=master.checked; });
    updateOrdBulkBar();
}
function updateOrdBulkBar() {
    const checks=[...document.querySelectorAll('.ord-check:checked')];
    const bar=document.getElementById('orderBulkActions');
    const cnt=document.getElementById('orderBulkCount');
    if (!bar||!cnt) return;
    if (checks.length>0) { bar.style.display='flex'; cnt.textContent=`${checks.length} selected`; }
    else bar.style.display='none';
}
function bulkUpdateOrders() {
    if (currentUser?.role==='Staff') { showToast('Permission denied.','error'); return; }
    const ids=[...document.querySelectorAll('.ord-check:checked')].map(cb=>parseInt(cb.value));
    const newStatus=document.getElementById('orderBulkStatus')?.value;
    if (!ids.length||!newStatus) { showToast('Select orders and a status first.','warning'); return; }
    if (!confirm(`Set ${ids.length} order${ids.length>1?'s':''} to "${newStatus}"?`)) return;
    ids.forEach(id=>{
        const order=orders.find(o=>o.id===id);
        if (!order) return;
        const old=order.status;
        if (newStatus==='Cancelled'&&old!=='Cancelled') {
            const prod=inventory.find(p=>p.id===order.productId);
            if(prod) { prod.qty+=order.qty; }
        }
        order.status=newStatus;
        order.lastChangedBy=currentUser.name;
        order.lastChangedAt=new Date().toLocaleString();
        addActivity('Order',`Bulk: Order #${id} → ${newStatus}`);
    });
    showToast(`${ids.length} order${ids.length>1?'s':''} updated to ${newStatus}.`,'success');
    renderOrders(); renderInventory(); updateDashboard(); renderShipping(); updateWarnings(); saveToStorage();
}

function exportOrdersCSV() {
    const h=['Order ID','Customer','Product','Qty','Total','Status','Address','Created By','Created At'];
    const r=orders.map(o=>['#'+o.id,o.customer,o.product,o.qty,'$'+Number(o.total).toFixed(2),o.status,o.address||'',o.createdBy||'',o.createdAt||'']);
    downloadCSV([h,...r],`orders-${today()}.csv`);
    showToast('Orders exported.','success');
}

// ══════════════════════════════════════════════════════════
// SHIPPING
// ══════════════════════════════════════════════════════════
function renderShipping() {
    const tbody=document.getElementById('shippingTableBody');
    if (!tbody) return;
    const active=orders.filter(o=>o.status!=='Delivered'&&o.status!=='Cancelled');
    if (!active.length) { tbody.innerHTML=`<tr><td colspan="6" class="empty-cell">No active shipments.</td></tr>`; return; }
    tbody.innerHTML=active.map(order=>{
        const d=new Date();
        d.setDate(d.getDate()+(order.status==='Pending'?5:order.status==='Processing'?4:2));
        const bc=getStatusBadgeClass(order.status);
        return `<tr>
            <td style="color:var(--text-2);font-size:0.8rem;">#${esc(order.id)}</td>
            <td><strong>${esc(order.customer)}</strong></td>
            <td>${esc(order.address)}</td>
            <td>${esc(order.product)} ×${esc(order.qty)}</td>
            <td><span class="badge ${bc}">${esc(order.status)}</span></td>
            <td>${d.toLocaleDateString()}</td>
        </tr>`;
    }).join('');
}

function markAsShipped(id) {
    const order=orders.find(o=>o.id===id);
    if (!order) return;
    order.status='Shipped';
    order.lastChangedBy=currentUser.name;
    order.lastChangedAt=new Date().toLocaleString();
    addActivity('Shipping',`Order #${id} shipped to ${order.customer}`);
    showToast(`Order #${id} marked Shipped.`,'success');
    renderShipping(); renderOrders(); updateDashboard(); updateWarnings(); saveToStorage();
}

// ══════════════════════════════════════════════════════════
// ACTIVITY LOG (separate section)
// ══════════════════════════════════════════════════════════
function getActivityBadgeClass(type) {
    return {'Auth':'activity-badge-auth','Order':'activity-badge-order','Inventory':'activity-badge-inventory',
        'Shipping':'activity-badge-shipping','User Mgmt':'activity-badge-usermgmt'}[type]||'';
}

function renderActivityLog() {
    const tbody=document.getElementById('activityLogFull');
    if (!tbody) return;
    const isManager=currentUser?.role==='Manager';
    const typeFilter=document.getElementById('activityTypeFilter')?.value||'';

    // Managers see only activity performed by Staff users
    const staffNames=new Set(users.filter(u=>u.role==='Staff').map(u=>u.name));
    let list=activityLog.slice();
    if (isManager) list=list.filter(l=>staffNames.has(l.by));
    if (typeFilter) list=list.filter(l=>l.type===typeFilter);

    // Show/hide info banner for managers
    const managerNote=document.getElementById('activityManagerNote');
    if (managerNote) managerNote.style.display=isManager?'':'none';

    if (!list.length) { tbody.innerHTML=`<tr><td colspan="4" class="empty-cell">${isManager?'No staff activity yet.':'No activity yet.'}</td></tr>`; return; }
    tbody.innerHTML=list.map(log=>`<tr>
        <td><span class="badge ${getActivityBadgeClass(log.type)}">${esc(log.type)}</span></td>
        <td>${esc(log.description)}</td>
        <td>${esc(log.by||'')}</td>
        <td style="color:var(--text-2);font-size:0.8rem;white-space:nowrap;">${esc(log.time)}</td>
    </tr>`).join('');
}

function exportActivityCSV() {
    const h=['Type','Description','By','Time','Date'];
    const r=activityLog.map(l=>[l.type,l.description,l.by||'',l.time,l.date||'']);
    downloadCSV([h,...r],`activity-${today()}.csv`);
    showToast('Activity log exported.','success');
}

// ══════════════════════════════════════════════════════════
// USER MANAGEMENT
// ══════════════════════════════════════════════════════════
function renderUserManagement() {
    const pTbl=document.getElementById('pendingUsersTable');
    const isStaff=currentUser?.role==='Staff';
    if (pTbl) {
        pTbl.innerHTML=pendingRequests.length===0
            ?`<tr><td colspan="6" class="empty-cell">No pending requests.</td></tr>`
            :pendingRequests.map(u=>`<tr>
                <td>${esc(u.name)}</td><td>${esc(u.username)}</td><td>${esc(u.email)}</td>
                <td style="color:var(--text-2);font-size:0.8rem;">${esc(u.requestedOn)}</td>
                <td><select id="role-select-${u.id}" class="toolbar-select" style="width:90px;font-size:0.78rem;">
                    <option value="Manager">Manager</option><option value="Staff">Staff</option>
                </select></td>
                <td><div class="users-actions-cell">
                    ${isStaff ? `<span style="color:var(--text-3);font-size:0.8rem;">View only</span>` : `
                    <button class="btn-sm approve" onclick="approveUser(${u.id})">Approve</button>
                    <button class="btn-sm reject"  onclick="rejectUser(${u.id})">Reject</button>
                    `}
                </div></td>
            </tr>`).join('');
    }

    const aTbl=document.getElementById('allUsersTable');
    if (aTbl) {
        aTbl.innerHTML=users.map(u=>{
            const rc={Admin:'role-admin',Manager:'role-manager',Staff:'role-staff'}[u.role]||'';
            const sc=u.status==='Active'?'status-active':u.status==='Inactive'?'status-inactive':'status-pending';
            const isAdmin=u.role==='Admin';
            return `<tr>
                <td><strong>${esc(u.name)}</strong></td>
                <td>${esc(u.username)}</td>
                <td>${esc(u.email)}</td>
                <td style="color:var(--text-3);letter-spacing:0.05em;">••••••••</td>
                <td><span class="badge ${rc}">${esc(u.role)}</span></td>
                <td><span class="badge ${sc}">${esc(u.status)}</span></td>
                <td><div class="users-actions-cell" style="flex-direction:row;flex-wrap:wrap;justify-content:flex-start;align-items:center;gap:6px;">
                    ${isStaff ? `<span style="color:var(--text-3);font-size:0.8rem;">View only</span>` : (
                        isAdmin
                        ? `<span style="color:var(--text-3);font-size:0.8rem;">Protected</span>`
                        : `<button class="btn-sm ${u.status==='Active'?'deactivate':'activate'}" onclick="toggleUserStatus(${u.id})">${u.status==='Active'?'Deactivate':'Activate'}</button>
                           <button class="btn-sm delete" onclick="showDeleteModal('user',${u.id},${JSON.stringify(u.name)})">Delete</button>
                           <select onchange="updateUserRole(${u.id},this.value)" class="role-dropdown-select" title="Change role">
                            <option value="Manager" ${u.role==='Manager'?'selected':''}>Mgr</option>
                            <option value="Staff"   ${u.role==='Staff'  ?'selected':''}>Staff</option>
                           </select>`
                    )}
                </div></td>
            </tr>`;
        }).join('');
    }
}

function approveUser(id) {
    const req=pendingRequests.find(r=>r.id===id); if (!req) return;
    const role=document.getElementById(`role-select-${id}`)?.value||'Staff';
    users.push({id:Date.now(),name:req.name,username:req.username,email:req.email,
        password:req.password,role,status:'Active',requestedOn:req.requestedOn});
    pendingRequests=pendingRequests.filter(r=>r.id!==id);
    saveToStorage();
    addActivity('User Mgmt',`Approved ${req.name} as ${role}`);
    showToast(`${req.name} approved as ${role}.`,'success');
    renderUserManagement();
}
function rejectUser(id) {
    const req=pendingRequests.find(r=>r.id===id); if (!req) return;
    if (!confirm(`Reject request from "${req.name}"?`)) return;
    pendingRequests=pendingRequests.filter(r=>r.id!==id);
    saveToStorage();
    addActivity('User Mgmt',`Rejected request from ${req.name}`);
    showToast(`Request from ${req.name} rejected.`,'info');
    renderUserManagement();
}
function updateUserRole(id, newRole) {
    const user=users.find(u=>u.id===id); if (!user||user.role==='Admin') return;
    const old=user.role; user.role=newRole;
    saveToStorage(); addActivity('User Mgmt',`${user.name}: ${old} → ${newRole}`);
    showToast(`${user.name} is now ${newRole}.`,'info'); renderUserManagement();
}
function toggleUserStatus(id) {
    const user=users.find(u=>u.id===id); if (!user||user.role==='Admin') return;
    user.status=user.status==='Active'?'Inactive':'Active';
    saveToStorage(); addActivity('User Mgmt',`${user.name} set to ${user.status}`);
    showToast(`${user.name} is now ${user.status}.`,'info'); renderUserManagement();
}
function deleteUser(id) {
    const user=users.find(u=>u.id===id); if (!user||user.role==='Admin') return;
    showDeleteModal('user', id, user.name);
}

// ══════════════════════════════════════════════════════════
// SIDEBAR & LAYOUT
// ══════════════════════════════════════════════════════════
function toggleSidebar() {
    const sidebar=document.getElementById('sidebar');
    if (!sidebar) return;
    if (window.innerWidth<=1024) {
        const show=!sidebar.classList.contains('showing');
        sidebar.classList.toggle('showing',show);
        let ov=document.getElementById('sidebarOverlay');
        if (!ov) {
            ov=document.createElement('div');
            ov.id='sidebarOverlay'; ov.className='sidebar-overlay';
            ov.onclick=()=>{ sidebar.classList.remove('showing'); ov.classList.remove('show'); };
            document.body.appendChild(ov);
        }
        ov.classList.toggle('show',show);
    } else {
        sidebar.classList.toggle('collapsed');
        const col=sidebar.classList.contains('collapsed');
        document.body.classList.toggle('sidebar-collapsed',col);
        const mc=document.getElementById('mainContent');
        if (mc) mc.style.marginLeft=col?'0':'var(--sidebar-w)';
    }
}
function adjustLayout() {
    const sidebar=document.getElementById('sidebar'); if (!sidebar) return;
    if (window.innerWidth<=1024) {
        sidebar.classList.remove('collapsed');
        document.body.classList.remove('sidebar-collapsed');
        const mc=document.getElementById('mainContent'); if(mc) mc.style.marginLeft='0';
    } else {
        sidebar.classList.remove('showing');
        const ov=document.getElementById('sidebarOverlay'); if(ov) ov.classList.remove('show');
        const mc=document.getElementById('mainContent');
        if (mc) mc.style.marginLeft=sidebar.classList.contains('collapsed')?'0':'var(--sidebar-w)';
    }
}

// ══════════════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════════════
function today() { return new Date().toISOString().slice(0,10); }
function downloadCSV(data, filename) {
    const csv=data.map(r=>r.map(f=>`"${String(f).replace(/"/g,'""')}"`).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const a=Object.assign(document.createElement('a'),{href:url,download:filename});
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
}

// ══════════════════════════════════════════════════════════
// STAFF DASHBOARD
// ══════════════════════════════════════════════════════════
function updateStaffDashboard() {
    const myOrders = orders.filter(o => o.createdBy === currentUser.name || true); // show all relevant orders
    const pending    = myOrders.filter(o=>o.status==='Pending');
    const processing = myOrders.filter(o=>o.status==='Processing');
    const shipped    = myOrders.filter(o=>o.status==='Shipped');
    const lowStock   = inventory.filter(i=>(i.qty||0)<=lowStockThreshold);

    const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
    set('staffStatPending',    pending.length);
    set('staffStatProcessing', processing.length);
    set('staffStatShipped',    shipped.length);
    set('staffStatLowStock',   lowStock.length);

    // Orders to action (pending + processing)
    const actionOrders=[...pending,...processing];
    const ot=document.getElementById('staffOrdersTable');
    if (ot) {
        ot.innerHTML = actionOrders.length===0
            ? `<tr><td colspan="6" class="empty-cell">No pending or processing orders.</td></tr>`
            : actionOrders.map(o=>{
                const bc=getStatusBadgeClass(o.status);
                return `<tr>
                    <td style="color:var(--text-2);font-size:0.8rem;">#${esc(o.id)}</td>
                    <td><strong>${esc(o.customer)}</strong></td>
                    <td>${esc(o.product)}</td>
                    <td>${esc(o.qty)}</td>
                    <td>$${Number(o.total).toFixed(2)}</td>
                    <td><span class="badge ${bc}">${esc(o.status)}</span></td>
                </tr>`;
            }).join('');
    }

    // Low stock table
    const lt=document.getElementById('staffLowStockTable');
    if (lt) {
        lt.innerHTML = lowStock.length===0
            ? `<tr><td colspan="4" class="empty-cell">All items are sufficiently stocked.</td></tr>`
            : lowStock.map(i=>`<tr>
                <td><strong>${esc(i.name)}</strong></td>
                <td>${esc(i.category||'—')}</td>
                <td><span class="qty-badge">${i.qty}</span></td>
                <td>${lowStockThreshold}</td>
            </tr>`).join('');
    }

    // Alert banner
    renderSectionAlert('staffDashAlerts',
        lowStock.length ? { title:`⚠ ${lowStock.length} item${lowStock.length>1?'s':''} low on stock`, items:lowStock.map(i=>`${i.name} (${i.qty} left)`), warn:true } : null
    );
}

// ══════════════════════════════════════════════════════════
// SUPPLIERS
// ══════════════════════════════════════════════════════════
let editingSupplierId = null;

function showAddSupplierModal() {
    editingSupplierId=null;
    ['supName','supContact','supEmail','supLeadTime','supProducts','supNotes'].forEach(id=>{ const el=document.getElementById(id); if(el) el.value=''; });
    document.getElementById('supplierModalTitle').textContent='Add Supplier';
    document.getElementById('saveSupplierBtn').textContent='Add Supplier';
    document.getElementById('addSupplierModal').style.display='flex';
    setTimeout(()=>document.getElementById('supName').focus(),80);
}

function hideAddSupplierModal() {
    document.getElementById('addSupplierModal').style.display='none';
    editingSupplierId=null;
}

function supplierModalBackdrop(e) { if(e.target===e.currentTarget) hideAddSupplierModal(); }

function editSupplier(id) {
    const s=suppliers.find(s=>s.id===id); if(!s) return;
    editingSupplierId=id;
    document.getElementById('supName').value      =s.name;
    document.getElementById('supContact').value   =s.contact||'';
    document.getElementById('supEmail').value     =s.email||'';
    document.getElementById('supLeadTime').value  =s.leadTime||'';
    document.getElementById('supProducts').value  =s.products||'';
    document.getElementById('supNotes').value     =s.notes||'';
    document.getElementById('supplierModalTitle').textContent='Edit Supplier';
    document.getElementById('saveSupplierBtn').textContent='Save Changes';
    document.getElementById('addSupplierModal').style.display='flex';
    setTimeout(()=>document.getElementById('supName').focus(),80);
}

function saveSupplier() {
    const name     =document.getElementById('supName').value.trim();
    const contact  =document.getElementById('supContact').value.trim();
    const email    =document.getElementById('supEmail').value.trim();
    const leadTime =parseInt(document.getElementById('supLeadTime').value);
    const products =document.getElementById('supProducts').value.trim();
    const notes    =document.getElementById('supNotes').value.trim();

    if (!name||isNaN(leadTime)||leadTime<1) { showToast('Name and Lead Time are required.','warning'); return; }

    if (editingSupplierId!==null) {
        const s=suppliers.find(s=>s.id===editingSupplierId);
        if (s) { Object.assign(s,{name,contact,email,leadTime,products,notes}); }
        addActivity('Inventory',`Updated supplier: ${name}`);
        showToast(`"${name}" updated.`,'success');
    } else {
        const newId=suppliers.length>0?Math.max(...suppliers.map(s=>s.id))+1:1;
        suppliers.push({id:newId,name,contact,email,leadTime,products,notes});
        addActivity('Inventory',`Added supplier: ${name}`);
        showToast(`"${name}" added.`,'success');
    }
    saveToStorage(); renderSuppliers(); hideAddSupplierModal();
}

function deleteSupplier(id) {
    const s=suppliers.find(s=>s.id===id); if(!s) return;
    showDeleteModal('supplier', id, s.name);
}

function renderSuppliers() {
    const tbody=document.getElementById('suppliersTableBody');
    if (!tbody) return;
    const isStaff=currentUser?.role==='Staff';
    const search=document.getElementById('supplierSearch')?.value.trim().toLowerCase()||'';
    let list=suppliers.slice();
    if (search) list=list.filter(s=>
        s.name?.toLowerCase().includes(search)||
        s.contact?.toLowerCase().includes(search)||
        s.products?.toLowerCase().includes(search));
    if (!list.length) { tbody.innerHTML=`<tr><td colspan="5" class="empty-cell">No suppliers found.</td></tr>`; return; }
    tbody.innerHTML=list.map(s=>`<tr>
        <td><div class="users-actions-cell" style="flex-direction:row;gap:6px;">${isStaff
            ? `<span style="color:var(--text-3);font-size:0.8rem;">View only</span>`
            : `<button class="btn-sm edit" onclick="editSupplier(${s.id})">Edit</button>
               <button class="btn-sm delete" onclick="showDeleteModal('supplier',${s.id},${JSON.stringify(s.name)})">Delete</button>`
        }</div></td>
        <td><strong>${esc(s.name)}</strong></td>
        <td>${esc(s.contact||'—')}</td>
        <td>${s.email?`<a href="mailto:${esc(s.email)}" style="color:var(--brand);">${esc(s.email)}</a>`:'—'}</td>
        <td style="max-width:200px;white-space:normal;">${esc(s.products||'—')}</td>
    </tr>`).join('');
}

function exportSuppliersCSV() {
    const h=['Name','Contact','Email','Products','Lead Time (days)','Notes'];
    const r=suppliers.map(s=>[s.name,s.contact||'',s.email||'',s.products||'',s.leadTime,s.notes||'']);
    downloadCSV([h,...r],`suppliers-${today()}.csv`);
    showToast('Suppliers exported.','success');
}

// ══════════════════════════════════════════════════════════
// INVOICE / PACKING SLIP
// ══════════════════════════════════════════════════════════
function printInvoice(orderId) {
    const order=orders.find(o=>o.id===orderId);
    if (!order) return;
    const product=inventory.find(p=>p.id===order.productId);
    const unitPrice=product?product.price:(order.total/order.qty);
    const dateStr=order.createdAt?new Date(order.createdAt).toLocaleDateString():'—';
    const statusClass=getStatusBadgeClass(order.status);

    document.getElementById('invoiceContent').innerHTML=`
        <div class="invoice-wrap">
            <div class="invoice-header">
                <div>
                    <div class="invoice-logo">📦 ManageHub</div>
                    <div class="invoice-meta">Invoice #INV-${String(order.id).padStart(5,'0')}</div>
                    <div class="invoice-meta">Date: ${dateStr}</div>
                </div>
                <span class="badge ${statusClass}" style="align-self:flex-start;">${esc(order.status)}</span>
            </div>
            <div class="invoice-parties">
                <div class="invoice-party">
                    <div class="invoice-party-label">Bill To / Ship To</div>
                    <strong>${esc(order.customer)}</strong>
                    <div>${esc(order.address||'—')}</div>
                </div>
                <div class="invoice-party">
                    <div class="invoice-party-label">Order Info</div>
                    <div>Order #: <strong>#${esc(order.id)}</strong></div>
                    <div>Created by: ${esc(order.createdBy||'—')}</div>
                    ${order.lastChangedAt?`<div>Last updated: ${esc(order.lastChangedAt)}</div>`:''}
                </div>
            </div>
            <table class="invoice-table">
                <thead><tr><th>Product</th><th>Unit Price</th><th>Qty</th><th>Total</th></tr></thead>
                <tbody>
                    <tr>
                        <td>${esc(order.product)}</td>
                        <td>$${Number(unitPrice).toFixed(2)}</td>
                        <td>${esc(order.qty)}</td>
                        <td><strong>$${Number(order.total).toFixed(2)}</strong></td>
                    </tr>
                </tbody>
                <tfoot>
                    <tr><td colspan="3" style="text-align:right;font-weight:600;">Grand Total</td><td><strong>$${Number(order.total).toFixed(2)}</strong></td></tr>
                </tfoot>
            </table>
            <div class="invoice-footer">Thank you for your business! — ManageHub System</div>
        </div>`;
    document.getElementById('invoiceModal').style.display='flex';
}

function hideInvoiceModal() { document.getElementById('invoiceModal').style.display='none'; }
function invoiceModalBackdrop(e) { if(e.target===e.currentTarget) hideInvoiceModal(); }
function printSelectedInvoice() { /* toolbar button — no single order selected, handled per-row */ }

function doPrint() {
    const content=document.getElementById('invoiceContent').innerHTML;
    const w=window.open('','_blank','width=700,height=900');
    w.document.write(`<!DOCTYPE html><html><head><title>Invoice</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
    <style>
        body{font-family:'Inter',sans-serif;font-size:14px;color:#0f172a;padding:40px;background:#fff;}
        .invoice-wrap{max-width:600px;margin:0 auto;}
        .invoice-header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:28px;padding-bottom:20px;border-bottom:2px solid #e2e8f0;}
        .invoice-logo{font-size:1.3rem;font-weight:700;margin-bottom:4px;}
        .invoice-meta{font-size:0.85rem;color:#475569;}
        .invoice-parties{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:24px;}
        .invoice-party-label{font-size:0.7rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#94a3b8;margin-bottom:6px;}
        .invoice-party div{font-size:0.875rem;color:#475569;margin-bottom:2px;}
        .invoice-table{width:100%;border-collapse:collapse;margin-bottom:24px;}
        .invoice-table th{background:#f1f5f9;padding:10px 12px;text-align:left;font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#475569;}
        .invoice-table td{padding:10px 12px;border-bottom:1px solid #e2e8f0;font-size:0.875rem;}
        .invoice-table tfoot td{border-top:2px solid #e2e8f0;border-bottom:none;padding-top:12px;}
        .invoice-footer{text-align:center;font-size:0.8rem;color:#94a3b8;margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;}
        .badge{display:inline-flex;align-items:center;padding:4px 10px;border-radius:99px;font-size:0.72rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;}
        .bg-pending{background:rgba(245,158,11,.12);color:#d97706;border:1px solid rgba(245,158,11,.25);}
        .bg-processing{background:rgba(14,165,233,.12);color:#0284c7;border:1px solid rgba(14,165,233,.25);}
        .bg-shipped{background:rgba(139,92,246,.12);color:#7c3aed;border:1px solid rgba(139,92,246,.25);}
        .bg-delivered{background:rgba(16,185,129,.12);color:#059669;border:1px solid rgba(16,185,129,.25);}
        .bg-cancelled{background:rgba(239,68,68,.12);color:#dc2626;border:1px solid rgba(239,68,68,.25);}
        @media print{body{padding:20px;}}
    </style></head><body>${content}<script>window.onload=()=>window.print();<\/script></body></html>`);
    w.document.close();
}


function init() {
    // Note: loadFromStorage() is called once on page load (window 'load' event).
    // We do NOT call it again here to avoid overwriting in-memory state.
    updateDashboard();
    renderInventory();
    renderOrders();
    renderShipping();
    renderSuppliers();
    updateProductDropdown();
    updateWarnings();
}

window.addEventListener('load', () => {
    initTheme();
    loadFromStorage();
    adjustLayout();
});
window.addEventListener('resize', adjustLayout);
document.addEventListener('keydown', e=>{ if(e.key==='Escape') hideAddProductModal(); });

// ══════════════════════════════════════════════════════════
// NOTIFICATION SYSTEM
// ══════════════════════════════════════════════════════════
let notifications = [];

function addNotification(msg, type = 'info') {
    const id = Date.now() + Math.random();
    const time = new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
    notifications.unshift({ id, msg, type, time, read: false });
    if (notifications.length > 50) notifications = notifications.slice(0, 50);
    renderNotifPanel();
    updateNotifDot();
}

function renderNotifPanel() {
    const list = document.getElementById('notifList');
    if (!list) return;
    if (!notifications.length) {
        list.innerHTML = '<div class="notif-empty">No notifications yet.</div>';
        return;
    }
    const icons = { success:'✅', error:'❌', warning:'⚠️', info:'ℹ️' };
    list.innerHTML = notifications.map(n => `
        <div class="notif-item ${n.read ? 'read' : 'unread'}" onclick="markRead(${n.id})">
            <span class="notif-icon">${icons[n.type] || 'ℹ️'}</span>
            <div class="notif-text">
                <div class="notif-msg">${esc(n.msg)}</div>
                <div class="notif-time">${n.time}</div>
            </div>
        </div>`).join('');
}

function markRead(id) {
    const n = notifications.find(n => n.id === id);
    if (n) { n.read = true; }
    updateNotifDot();
    renderNotifPanel();
}

function updateNotifDot() {
    const dot = document.getElementById('notifDot');
    if (!dot) return;
    const unread = notifications.filter(n => !n.read).length;
    dot.style.display = unread > 0 ? '' : 'none';
    dot.textContent = unread > 9 ? '9+' : (unread || '');
}

function toggleNotifPanel() {
    const panel = document.getElementById('notifPanel');
    if (!panel) return;
    const isOpen = panel.style.display !== 'none';
    panel.style.display = isOpen ? 'none' : '';
    if (!isOpen) {
        // mark all read when opening
        notifications.forEach(n => n.read = true);
        updateNotifDot();
        renderNotifPanel();
    }
}

function clearNotifications() {
    notifications = [];
    renderNotifPanel();
    updateNotifDot();
}

// Close notif panel when clicking outside
document.addEventListener('click', function(e) {
    const wrapper = document.getElementById('notifWrapper');
    if (wrapper && !wrapper.contains(e.target)) {
        const panel = document.getElementById('notifPanel');
        if (panel) panel.style.display = 'none';
    }
});

// Patch showToast to also push a notification
const _origShowToast = showToast;
window.showToast = function(msg, type) {
    _origShowToast(msg, type);
    addNotification(msg, type);
};

// ══════════════════════════════════════════════════════════
// DELETE CONFIRMATION MODAL
// ══════════════════════════════════════════════════════════
let _pendingDelete = null;

function showDeleteModal(type, id, name) {
    _pendingDelete = { type, id };
    const modal = document.getElementById('deleteConfirmModal');
    const msg   = document.getElementById('deleteModalMsg');
    if (!modal || !msg) return;
    const labels = { product: 'product', user: 'user', supplier: 'supplier' };
    msg.textContent = `Are you sure you want to delete the ${labels[type] || 'item'} "${name}"?`;
    modal.style.display = '';
}

function hideDeleteModal() {
    _pendingDelete = null;
    const modal = document.getElementById('deleteConfirmModal');
    if (modal) modal.style.display = 'none';
}

function deleteModalBackdrop(e) {
    if (e.target === document.getElementById('deleteConfirmModal')) hideDeleteModal();
}

function confirmDeleteAction() {
    if (!_pendingDelete) return;
    const { type, id } = _pendingDelete;
    hideDeleteModal();
    if (type === 'product') _doDeleteProduct(id);
    else if (type === 'user') _doDeleteUser(id);
    else if (type === 'supplier') _doDeleteSupplier(id);
}

// Internal delete executors (called after confirmation)
function _doDeleteProduct(id) {
    if (currentUser?.role === 'Staff') { showToast('Permission denied.', 'error'); return; }
    const prod = inventory.find(p => p.id === id);
    if (!prod) return;
    inventory = inventory.filter(i => i.id !== id);
    if (editingProductId === id) editingProductId = null;
    addActivity('Inventory', `Deleted product: ${prod.name}`);
    showToast(`"${prod.name}" deleted.`, 'info');
    renderInventory(); updateDashboard(); updateProductDropdown(); updateWarnings(); saveToStorage();
}

function _doDeleteUser(id) {
    const user = users.find(u => u.id === id);
    if (!user) return;
    if (user.role === 'Admin') { showToast('Cannot delete an Admin account.', 'error'); return; }
    users = users.filter(u => u.id !== id);
    addActivity('User Mgmt', `Deleted user: ${user.name}`);
    showToast(`User "${user.name}" deleted.`, 'info');
    renderUserManagement(); saveToStorage();
}

function _doDeleteSupplier(id) {
    const s = suppliers.find(s => s.id === id);
    if (!s) return;
    suppliers = suppliers.filter(x => x.id !== id);
    addActivity('Inventory', `Deleted supplier: ${s.name}`);
    showToast(`Supplier "${s.name}" deleted.`, 'info');
    renderSuppliers(); saveToStorage();
}